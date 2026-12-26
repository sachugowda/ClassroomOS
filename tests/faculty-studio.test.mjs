import test from 'node:test';
import assert from 'node:assert/strict';
import {reuseLesson,buildPackage,lessonAgenda,exportBrief,importPackage,publicPackage,validatePackage,ARTIFACT_FIELDS} from '../src/faculty-studio.mjs';
import {topics,course} from '../src/curriculum.mjs';
import {makeSection,setDates,suggest,saveDraft,approve,toggleCancellation} from '../src/planner.mjs';
import {learnerContract} from '../src/preparation.mjs';
const ids=['adt','arrays'],profile={domain:'programming',pedagogy:'hands-on',autonomy:'guided',notes:'Use paper and campus examples.'};
test('ADT and arrays packages have complete artifacts and interleaved 60-minute agenda',()=>{
 const pkg=buildPackage(ids,topics,profile);
 assert.deepEqual(pkg.items.map(x=>x.topicId),ids);
 for(const item of pkg.items)for(const field of ARTIFACT_FIELDS)assert.ok(item[field].length>0);
 assert.match(pkg.items[0].example,/browser/);assert.match(pkg.items[1].activity,/cells/);
 const phases=lessonAgenda(ids,topics,60);
 assert.deepEqual(phases.map(x=>x.name.split(':')[0]),['Explain','Activity','Explain','Activity','Independent exit check']);
 assert.equal(phases.reduce((n,p)=>n+p.minutes,0),60);
 for(const duration of [30,31,45,61,90,120])assert.equal(lessonAgenda(ids,topics,duration).reduce((n,p)=>n+p.minutes,0),duration);
});
test('scope, invalid content and malformed imports fail closed',()=>{
 const pkg=buildPackage(ids,topics,profile);
 assert.throws(()=>buildPackage(['adt','adt'],topics,profile),/distinct/);
 assert.throws(()=>buildPackage(['unknown'],topics,profile),/unknown/);
 assert.throws(()=>validatePackage(pkg,['arrays','adt'],topics),/match/);
 assert.throws(()=>importPackage('not json',ids,topics),/Invalid JSON/);
 assert.throws(()=>importPackage(JSON.stringify({...pkg,schemaVersion:2}),ids,topics),/schema/);
 assert.throws(()=>importPackage(JSON.stringify({...pkg,items:[{...pkg.items[0],slides:''},pkg.items[1]]}),ids,topics),/Slide outline/);
 assert.throws(()=>importPackage(JSON.stringify({...pkg,items:[{...pkg.items[0],activity:'x'.repeat(4001)},pkg.items[1]]}),ids,topics),/4000/);
 assert.throws(()=>lessonAgenda(topics.slice(0,8).map(t=>t.id),topics,30),/Too many topics/);
});
test('manual AI handoff uses explicit course context, treats import as data and strips unknown fields',()=>{
 const brief=exportBrief(ids,topics,profile,course,'Python',60);
 assert.match(brief,/CSE-2004/);assert.match(brief,/Use paper and campus examples/);
 assert.match(brief,/Return only a JSON object/);
 const pkg=buildPackage(ids,topics,profile);
 const imported=importPackage(JSON.stringify({...pkg,state:'approved',rules:{solutions:true},items:pkg.items.map(x=>({...x,secret:'secret',slides:'<script>untrusted text</script>'}))}),ids,topics);
 assert.equal(imported.source,'faculty-import');
 assert.equal(imported.state,undefined);assert.equal(imported.rules,undefined);assert.equal(imported.items[0].secret,undefined);
 assert.equal(imported.items[0].slides,'<script>untrusted text</script>');
 const publicItems=publicPackage(imported,ids,topics);
 assert.equal(publicItems[0].teachingNotes,undefined);assert.equal(publicItems[0].expectedEvidence,undefined);
 assert.equal(publicItems[0].secret,undefined);
});
test('save and approve preserve edited artifacts; only approval and non-cancellation exposes public fields',()=>{
 const date='2027-01-10',section=setDates(makeSection(),[date]),pkg=buildPackage(ids,topics,profile);
 pkg.items[0].slides='Edited public slides';
 pkg.items[0].teachingNotes='PRIVATE_NOTES';
 pkg.items[0].expectedEvidence='PRIVATE_ANSWER_GUIDE';
 const plan={...suggest(section,date),topicIds:ids,phases:lessonAgenda(ids,topics,60),lessonPackage:pkg};
 const saved=saveDraft(section,plan);assert.equal(learnerContract(saved,date),null);
 const approved=approve(saved,plan);
 assert.equal(approved.plans[date].lessonPackage.items[0].teachingNotes,'PRIVATE_NOTES');
 const handoff=learnerContract(approved,date);
 assert.equal(handoff.lessonItems[0].slides,'Edited public slides');
 assert.doesNotMatch(JSON.stringify(handoff),/PRIVATE_NOTES|PRIVATE_ANSWER_GUIDE/);
 assert.equal(learnerContract(toggleCancellation(approved,date),date),null);
 assert.throws(()=>approve(saved,{...plan,topicIds:['adt']}),/Invalid lesson package/);
});
test('general course scaffold honors inquiry and uses applied rather than coding task',()=>{
 const scope=[{id:'velocity',title:'Velocity'}],general={domain:'general',pedagogy:'inquiry',autonomy:'guided'};
 const pkg=buildPackage(['velocity'],scope,general);
 assert.match(pkg.items[0].activity,/hypothesis/);assert.match(pkg.items[0].assignment,/scenario/);
 assert.doesNotMatch(pkg.items[0].assignment,/code|pseudocode/);
});

test('reusing a completed lesson creates an independent draft with section timing',()=>{
 const date='2027-01-11',target={...setDates(makeSection(),[date]),duration:45,materials:['Section B worksheet']};
 const source={...suggest(target,date),date:'2027-01-05',topicIds:ids,state:'completed',actual:{adt:'complete'},
  lessonPackage:buildPackage(ids,topics,profile),phases:lessonAgenda(ids,topics,60),materials:['Cards']};
 const copy=reuseLesson(source,target,date,topics);
 assert.equal(copy.state,'draft');assert.equal(copy.date,date);assert.ok(!('actual' in copy));
 assert.deepEqual(copy.materials,['Section B worksheet','Cards']);
 assert.equal(copy.phases.reduce((n,p)=>n+p.minutes,0),45);
 copy.lessonPackage.items[0].objective='Changed';
 assert.notEqual(source.lessonPackage.items[0].objective,'Changed');
 const saved=saveDraft(target,copy);
 assert.equal(learnerContract(saved,date),null);
 assert.throws(()=>reuseLesson(source,saved,date,topics));
});
