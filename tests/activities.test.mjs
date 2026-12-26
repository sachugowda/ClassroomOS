import test from 'node:test';
import assert from 'node:assert/strict';
import {startActivity,activityPrompt,predict,advanceActivity,validateActivityIds} from '../src/activities.mjs';
import {activityPanel} from '../src/teaching-ui.mjs';
import {presentationSlides} from '../src/projector.mjs';
import {topics} from '../src/curriculum.mjs';
import {makeSection,setDates,suggest,approve,saveDraft,toggleCancellation} from '../src/planner.mjs';
import {learnerContract} from '../src/preparation.mjs';
import {buildPackage,lessonAgenda} from '../src/faculty-studio.mjs';

const ids=['adt','arrays'],profile={domain:'programming',pedagogy:'hands-on',autonomy:'independent'};
test('stack prediction is required; LIFO and peek correct in both representations',()=>{
 let s=startActivity('adt-stack');
 assert.deepEqual(s.values,[]);assert.throws(()=>advanceActivity(s));
 assert.equal(activityPrompt(s).expected,undefined);
 for(const [choice,after] of [['A',['A']],['B',['A','B']],['A',['A']],['C',['A','C']],['C',['A','C']]]){
   const before=s;s=predict(s,choice);
   assert.deepEqual(s.values,after);assert.notEqual(s,before);
   assert.throws(()=>predict(s,choice));
   if(choice==='A'&&s.index===2){assert.equal(s.feedback.correct,false);assert.equal(s.feedback.expected,'B');}
   s=advanceActivity(s);
 }
 assert.equal(s.done,true);assert.deepEqual(s.values,['A','C']);
 assert.deepEqual(startActivity('adt-stack').values,[]);
});
test('array insertion demonstrates right-to-left copies and three shifts, not insertion write',()=>{
 let s=startActivity('array-insert');
 assert.deepEqual(s.values,[21,35,48,52,null]);
 for(const [choice,expected,shifts] of [['Index 1 → 2',[21,35,48,52,52],1],['48',[21,35,48,48,52],2],['35',[21,35,35,48,52],3],['1',[21,30,35,48,52],3]]){
   s=predict(s,choice);assert.deepEqual(s.values,expected);assert.equal(s.shifts,shifts);s=advanceActivity(s);
 }
 assert.equal(s.done,true);assert.deepEqual(s.values,[21,30,35,48,52]);
});
test('tool approval requires explicit, distinct, in-scope selection; no automatic release',()=>{
 assert.deepEqual(validateActivityIds([],ids),[]);
 assert.throws(()=>validateActivityIds(['adt-stack'],['arrays']));
 assert.throws(()=>validateActivityIds(['adt-stack','adt-stack'],ids));
 assert.throws(()=>validateActivityIds(['unknown'],ids));
 const date='2027-01-12',section=setDates(makeSection(),[date]);
 const plan={...suggest(section,date),topicIds:ids,phases:lessonAgenda(ids,topics,60),lessonPackage:buildPackage(ids,topics,profile)};
 const saved=saveDraft(section,{...plan,activityIds:['adt-stack','array-insert']});
 assert.equal(learnerContract(saved,date),null);
 const approved=approve(saved,saved.plans[date]);
 assert.deepEqual(learnerContract(approved,date).activityIds,['adt-stack','array-insert']);
 assert.deepEqual(learnerContract(approve(section,plan),date).activityIds,[]);
 assert.equal(learnerContract(toggleCancellation(approved,date),date),null);
});
test('public contract contains explicit context and no stale summary or private data; projector uses only it',()=>{
 const date='2027-01-12',section=setDates(makeSection(),[date]);
 const pkg=buildPackage(ids,topics,profile);
 pkg.items[0].teachingNotes='PRIVATE_TEACHER_NOTE';
 pkg.items[0].expectedEvidence='PRIVATE_EXPECTATION';
 pkg.items[0].slides='PUBLIC '+('word '.repeat(100));
 const plan={...suggest(section,date),topicIds:ids,objectives:'STALE_FALLBACK',phases:lessonAgenda(ids,topics,60),lessonPackage:pkg,activityIds:['adt-stack','array-insert']};
 const c=learnerContract(approve(section,plan),date,topics,{courseId:'cse-2004',sectionId:'B'});
 assert.equal(c.schemaVersion,2);assert.equal(c.courseId,'cse-2004');assert.equal(c.sectionId,'B');
 assert.doesNotMatch(JSON.stringify(c),/PRIVATE_|STALE_FALLBACK/);
 const slides=presentationSlides(c,topics);
 assert.deepEqual(slides.filter(s=>s.kind==='activity').map(s=>s.activityId),['adt-stack','array-insert']);
 assert.ok(slides.filter(s=>s.kind==='text').every(s=>s.body.length<=340));
 assert.equal(slides.at(-1).label,'Independent exit check');
 assert.doesNotMatch(JSON.stringify(slides),/PRIVATE_|STALE_FALLBACK/);
 assert.deepEqual(presentationSlides(null,topics),[]);
 assert.deepEqual(presentationSlides({...c,lessonItems:undefined},topics),[]);
});
test('local package applies profile guidance; activity prompt does not render answer before prediction',()=>{
 assert.match(buildPackage(ids,topics,profile).items[0].teachingNotes,/independently before feedback/);
 const state=startActivity('adt-stack'),html=activityPanel(state);
 assert.match(html,/Which value will be at the top/);
 assert.doesNotMatch(html,/Push adds A to the top/);
 assert.match(activityPanel(predict(state,'A')),/Push adds A to the top/);
});

test('the stacks lesson can use the stack simulator once and keeps its answer private',()=>{
 const date='2027-01-07',section=setDates(makeSection(),[date]),topicIds=['stacks'];
 const p={...suggest(section,date),topicIds,lessonPackage:buildPackage(topicIds,topics,profile),activityIds:['adt-stack']};
 const contract=learnerContract(approve(section,p),date);
 assert.match(contract.lessonItems[0].assignment,/Undo/);
 assert.ok(!JSON.stringify(contract).includes('ends with DB'));
 assert.equal(presentationSlides(contract,topics).filter(s=>s.kind==='activity').length,1);
});
