import test from 'node:test';
import assert from 'node:assert/strict';
import {topics} from '../src/curriculum.mjs';
import {approve,makeSection,saveDraft,setDates,suggest} from '../src/planner.mjs';
import {buildPackage,lessonAgenda,importPackage} from '../src/faculty-studio.mjs';
import {learnerContract} from '../src/preparation.mjs';
import {presentationSlides} from '../src/projector.mjs';
import {slideFile} from '../src/lesson-resources.mjs';
import {buildLiveStages} from '../scripts/live-room.mjs';

const date='2027-01-18',section=setDates(makeSection(),[date]);
const profile={domain:'programming',pedagogy:'hands-on',autonomy:'guided'};
function prepare(topicIds,format='mixed',activityIds=[]){
 const lessonPackage=buildPackage(topicIds,topics,profile,format);
 return {...suggest(section,date),topicIds,lessonPackage,activityIds,materials:['Pair worksheet'],phases:lessonAgenda(topicIds,topics,60)};
}
function publish(plan){
 const c=learnerContract(approve(section,plan),date);
 const slides=presentationSlides(c,topics),file=slideFile(c,topics);
 const stages=buildLiveStages({...c,lessonItems:c.lessonItems.map(x=>({...x,title:x.topicId}))});
 for(const i of plan.lessonPackage.items){
  for(const key of ['teachingNotes','expectedEvidence']){
   assert.ok(!file.includes(i[key]));
   assert.ok(!JSON.stringify({slides,stages}).includes(i[key]));
  }
 }
 assert.equal(slides.at(-1).label,'Independent exit check');
 return {c,slides,file,stages};
}

test('Python instructor: indentation survives projection and offline download',()=>{
 const {slides,file}=publish(prepare(['stacks'],'python',['adt-stack']));
 const code='for _ in range(2):\n    if letters:\n        letters.pop()';
 assert.ok(slides.some(s=>s.body?.includes(code)));
 assert.ok(file.includes(code));assert.ok(file.includes('Stack ADT'));
});
test('paper instructor: queue practice includes supplies and pseudocode',()=>{
 const {stages}=publish(prepare(['queues'],'paper'));
 const practice=JSON.stringify(stages[1]);
 assert.match(practice,/Pair worksheet/);assert.match(practice,/pseudocode/);
 assert.match(practice,/slips A, B, C/);assert.doesNotMatch(practice,/empty-queue signal/);
});
test('graph instructor: a cyclic graph and isolated vertex have a reproducible traversal',()=>{
 const plan=prepare(['graph-search']);
 const graph={A:'BC',B:'AD',C:'ADE',D:'BC',E:'C',F:''};
 const dfs=new Set(),bfs=new Set(['A']);
 function visit(v){if(dfs.has(v))return;dfs.add(v);for(const u of graph[v])visit(u);}
 visit('A');for(const v of bfs)for(const u of graph[v])bfs.add(u);
 const key=plan.lessonPackage.items[0].expectedEvidence;
 for(const order of [dfs,bfs])assert.ok(key.includes([...order].join(' ')));
 assert.match(publish(plan).file,/AB, AC, BD, CD, CE/);
});
test('search instructor: worked and missing-key traces agree with binary search',()=>{
 const plan=prepare(['search']);
 const trace=x=>{let l=0,h=6,seen=[];const values=[3,7,11,14,18,23,29];
  while(l<=h){const m=Math.floor((l+h)/2);seen.push(m);if(values[m]===x)break;if(values[m]<x)l=m+1;else h=m-1;}
  return seen;};
 assert.deepEqual(trace(23),[3,5]);
 assert.ok(plan.lessonPackage.items[0].expectedEvidence.includes(trace(16).join(', ')));
 assert.match(publish(plan).file,/duplicates/);
});
test('two-topic lab: resources and correct tools follow both topics without answers',()=>{
 const {slides,stages}=publish(prepare(['analysis','arrays'],'mixed',['complexity-growth','array-sum-code']));
 assert.equal(slides.filter(s=>s.label==='Resources').length,2);
 const practice=stages.filter(x=>x.kind==='practice');
 assert.deepEqual(practice.map(p=>p.tools),[['complexity-growth'],['array-sum-code']]);
 for(const p of practice)assert.match(JSON.stringify(p),/Pair worksheet/);
});
test('external assistant: copied answer prevents approval, reviewable draft stays private and markup is inert',()=>{
 const p=prepare(['adt','arrays']);
 p.lessonPackage=importPackage(JSON.stringify(p.lessonPackage),p.topicIds,topics);
 const guide='PRIVATE ANSWER CHECK 9876';
 p.lessonPackage.items[0].expectedEvidence=guide;
 p.lessonPackage.items[1].slides='Example: private   answer CHECK 9876';
 assert.throws(()=>approve(section,p),/Private/);
 assert.equal(learnerContract(saveDraft(section,p),date),null);
 p.lessonPackage.items[1].slides='<script>alert(1)</script>';
 const {file}=publish(p);assert.match(file,/&lt;script&gt;/);assert.doesNotMatch(file,/<script>|PRIVATE ANSWER/);
});

test('ADT and Stacks diagrams follow approved notes and disappear individually when rewritten',()=>{
 const plan=prepare(['adt','stacks'],'python',['adt-stack']);
 const {slides,file,stages}=publish(plan);
 assert.deepEqual(slides.filter(s=>s.cards).map(s=>s.topicId),['adt','stacks']);
 assert.match(file,/Array or linked nodes/);
 assert.match(file,/Type M/);
 assert.notEqual(stages[1].content[1][1],stages[3].content[1][1]);
 assert.match(stages[3].content[1][1],/H, I, Undo, P/);
 plan.lessonPackage.items[0].slides='Explain the Map interface.';
 const edited=publish(plan);
 assert.deepEqual(edited.slides.filter(s=>s.cards).map(s=>s.topicId),['stacks']);
 assert.doesNotMatch(edited.file,/Array or linked nodes/);
});

test('PowerPoint requires a public package and emits editable diagram labels without the private guide',async()=>{
 const {makeDeck}=await import('../src/powerpoint.mjs');
 const labels=[];
 class Slides{
  ShapeType={};
  addSlide(){return {addText:t=>labels.push(t),addShape(){}};}
 }
 assert.throws(()=>makeDeck(Slides,null,topics),/Approve/);
 const {c}=publish(prepare(['adt','stacks'],'python'));
 c.lessonItems[0].expectedEvidence='Never export this';
 makeDeck(Slides,c,topics);
 assert.ok(labels.includes('Stack contract')&&labels.includes('[ M, N ]'));
 assert.ok(!labels.join('').includes('Never export this'));
 assert.ok(labels.some(t=>t.includes('    if letters:')));
});
