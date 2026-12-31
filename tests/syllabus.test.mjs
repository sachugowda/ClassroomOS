import test from 'node:test';
import assert from 'node:assert/strict';
import {course,topics} from '../src/curriculum.mjs';
import {allTopics,courseFor,withOutline,addCourse,createCourse,defaultGeneralProfile,DSA_ID} from '../src/course-profile.mjs';
import {makeSection,capacity,coverageStats,suggest,setDates} from '../src/planner.mjs';
import {validateOutline,protectOutline} from '../src/syllabus.mjs';
import {validateWorkspace,workspaceStore} from '../scripts/workspace.mjs';

const original=()=>({modules:structuredClone(course.modules),frozen:true});
const extra=()=>['extra-'+crypto.randomUUID(),'Route challenge',30,true];
const empty=()=>({A:makeSection(),B:makeSection(),C:makeSection()});
test('frozen DSA accepts optional work without increasing workload or changing automatic suggestions',()=>{
 const before=original(),after=original(),row=extra();
 after.modules[0].topics.unshift(row);
 protectOutline(before,validateOutline(after),empty());
 const scope=allTopics(courseFor(withOutline(empty(),DSA_ID,after),DSA_ID));
 const day='2027-02-01',s=setDates(makeSection(),[day]);
 assert.equal(scope[0].optional,true);
 assert.deepEqual(capacity(s,day,scope),capacity(s,day,topics));
 assert.deepEqual(suggest(s,day,scope),suggest(s,day,topics));
 s.coverage[row[0]]='complete';
 assert.deepEqual(coverageStats(s,scope),{completed:0,total:28,pending:28});
 assert.equal(course.modules[0].topics[0][0],'adt');
});
test('server refuses unfreezing, changing required titles, minutes, order or status',async()=>{
 const d={...empty(),outline:original()};
 const db=workspaceStore(async()=>({revision:1,document:d}),()=>assert.fail('should not write'));
 for(const change of [o=>o.frozen=false,o=>o.modules.reverse(),o=>o.modules[0].topics.reverse(),
  o=>o.modules[0].topics[0][1]='New title',o=>o.modules[0].topics[0][2]=42,o=>o.modules[0].topics[0][3]=true]){
  const document=structuredClone(d);
  change(document.outline);
  await assert.rejects(db.saveWorkspace('teacher',{revision:1,document}),/frozen/);
 }
});
test('used topics are protected across sections, including cancelled drafts and coverage',()=>{
 const before=original(),row=extra();
 before.modules[0].topics.push(row);
 const groups=empty();
 groups.C.plans['2027-01-01']={topicIds:[row[0]],state:'draft'};
 groups.C.cancelled=['2027-01-01'];
 assert.throws(()=>protectOutline(before,original(),groups),/lesson or coverage/);
 groups.C=makeSection();groups.B.coverage[row[0]]='partial';
 assert.throws(()=>protectOutline(before,original(),groups),/lesson or coverage/);
});
test('course-specific outlines support custom modules and prevent forged IDs or duplicate topics',()=>{
 const r=createCourse({code:'Eng',title:'English',syllabus:'Grammar | Verbs | 15',verified:true,profile:defaultGeneralProfile});
 const o={modules:structuredClone(r.course.modules),frozen:false};
 o.modules.push({id:'module-'+crypto.randomUUID(),name:'Practice',topics:[extra()]});
 const d=withOutline(addCourse(empty(),r),r.id,o);
 validateWorkspace({revision:0,document:d});
 assert.equal(allTopics(courseFor(d,r.id)).length,2);
 assert.equal(allTopics(courseFor(d,DSA_ID)).length,28);
 const bad=structuredClone(d);bad.customCourses.eng.sections.outline.modules[1].topics[0][0]='adt';
 assert.throws(()=>validateWorkspace({revision:0,document:bad}));
 o.modules[1].topics.push(extra());
 assert.throws(()=>validateOutline(o,r.course.modules),/distinct title/);
});

test('selecting a supplementary topic makes a working live lesson while required progress stays unchanged',async()=>{
 const {approve,complete}=await import('../src/planner.mjs');
 const {learnerContract}=await import('../src/preparation.mjs');
 const {buildPackage}=await import('../src/faculty-studio.mjs');
 const {buildLiveStages}=await import('../scripts/live-room.mjs');
 const {defaultProfile}=await import('../src/course-profile.mjs');
 const o=original(),row=extra(),day='2027-02-22';
 o.modules[0].topics.push(row);
 const d=withOutline(empty(),DSA_ID,o);
 d.B=setDates(d.B,[day]);
 const scope=allTopics(courseFor(d,DSA_ID)),ids=[row[0]];
 d.B=approve(d.B,{...suggest(d.B,day,scope),topicIds:ids,lessonPackage:buildPackage(ids,scope,defaultProfile)},scope);
 const contract=learnerContract(d.B,day,scope,{courseId:DSA_ID,sectionId:'B'});
 const stages=buildLiveStages({...contract,lessonItems:contract.lessonItems.map(item=>({...item,title:row[1]}))});
 assert.equal(stages[0].title,row[1]);
 d.B=complete(d.B,day,{[row[0]]:'complete'});
 validateWorkspace({revision:0,document:d});
 assert.equal(d.B.coverage[row[0]],'complete');
 assert.deepEqual(coverageStats(d.B,scope),{completed:0,total:28,pending:28});
 assert.deepEqual(d.A.coverage,{});
});
