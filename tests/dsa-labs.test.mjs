import test from 'node:test';
import assert from 'node:assert/strict';
import {ARRAY_CODE_ID,COMPLEXITY_ID,STARTER_CODE,parseArrayProgram,runArrayProgram,runArrayChallenge,operationCounts,compareGrowth,startLab,GROWTH_MODELS,SIZE_OPTIONS} from '../src/dsa-labs.mjs';
import {startActivity,validateActivityIds} from '../src/activities.mjs';
import {activityPanel} from '../src/teaching-ui.mjs';
import {presentationSlides} from '../src/projector.mjs';
import {topics} from '../src/curriculum.mjs';
import {makeSection,setDates,suggest,approve,saveDraft,toggleCancellation} from '../src/planner.mjs';
import {learnerContract} from '../src/preparation.mjs';
import {buildPackage,lessonAgenda} from '../src/faculty-studio.mjs';

const correct=STARTER_CODE.replace('+= 1','+= value');
const guesses={constant:'Same',linear:'Twice',quadratic:'Four times',halving:'One more'};
test('bounded teaching interpreter executes only the documented operations with correct trace',()=>{
 assert.deepEqual(parseArrayProgram(correct),{initial:0,sign:1,operand:'value'});
 assert.deepEqual(runArrayProgram(correct,[3,1,4]),{output:8,visits:3,trace:[{index:0,value:3,before:0,after:3},{index:1,value:1,before:3,after:4},{index:2,value:4,before:4,after:8}]});
 assert.equal(runArrayProgram(STARTER_CODE,[3,1,4]).output,3);
 assert.equal(runArrayProgram(correct,[]).output,0);
 assert.equal(runArrayProgram(correct,[-2,5,-2]).output,1);
 assert.equal(runArrayProgram(correct,[7]).output,7);
 assert.equal(runArrayProgram(correct.replace('+=','-='),[2,3]).output,-5);
 assert.equal(runArrayProgram(correct.replace('total = 0','total = -5'),[7]).output,2);
});
test('rejects unrestricted source, malformed grammar, unsafe numbers and excess inputs',()=>{
 for(const source of ['', 'x'.repeat(501),correct+'\nprint(1)',correct.replace('for value in values:','while True:'),correct.replace('total += value','total += __import__("os")'),correct.replace('print(total)','print(fetch("https://example.com"))'),correct.replace('total = 0','total = 101'),correct.replace('    total','\ttotal'),correct.replace('total += value','total += 2'),'<script>alert(1)</script>'])assert.throws(()=>parseArrayProgram(source));
 for(const a of [null,new Array(33).fill(1),Array(1),[NaN],[Infinity],[0.5],[1001],['2']])assert.throws(()=>runArrayProgram(correct,a));
});
test('prediction is required; test-case feedback separates predicting current behavior from correctness',()=>{
 assert.throws(()=>runArrayChallenge(correct,''),/Predict/);
 assert.throws(()=>runArrayChallenge(correct,'1.2'),/Predict/);
 const buggy=runArrayChallenge(STARTER_CODE,'3');assert.equal(buggy.predictionMatches,true);assert.equal(buggy.results.filter(r=>r.matches).length,1);
 const fixed=runArrayChallenge(correct,'3');assert.equal(fixed.predictionMatches,false);assert.ok(fixed.results.every(r=>r.matches));
 assert.equal(runArrayChallenge(correct,'8').predictionMatches,true);
});
test('complexity models have exact counts, bounded sizes, complete predictions and no fabricated time',()=>{
 assert.deepEqual(operationCounts(8),{constant:1,linear:8,quadratic:64,halving:4});
 assert.deepEqual(operationCounts(16),{constant:1,linear:16,quadratic:256,halving:5});
 assert.deepEqual(operationCounts(1),{constant:1,linear:1,quadratic:1,halving:1});
 for(const n of SIZE_OPTIONS)assert.ok(compareGrowth(n,guesses).every(x=>x.matches));
 assert.equal(compareGrowth(8,{...guesses,quadratic:'Twice'}).find(x=>x.id==='quadratic').matches,false);
 for(const n of [0,65,NaN,1.5])assert.throws(()=>operationCounts(n));
 assert.throws(()=>compareGrowth(3,guesses));assert.throws(()=>compareGrowth(8,{}));assert.throws(()=>compareGrowth(8,{...guesses,halving:'unknown'}));
});
test('new tools are explicit opt-ins scoped to the correct topics and public approved projector',()=>{
 const ids=['analysis','arrays'],tools=[ARRAY_CODE_ID,COMPLEXITY_ID],profile={domain:'programming',pedagogy:'hands-on',autonomy:'guided'};
 assert.deepEqual(validateActivityIds(tools,ids),tools);
 assert.throws(()=>validateActivityIds([ARRAY_CODE_ID],['adt']));
 assert.throws(()=>validateActivityIds([COMPLEXITY_ID],['arrays']));
 const date='2027-01-15',section=setDates(makeSection(),[date]),plan={...suggest(section,date),topicIds:ids,phases:lessonAgenda(ids,topics,60),lessonPackage:buildPackage(ids,topics,profile),activityIds:tools};
 const draft=saveDraft(section,plan);assert.equal(learnerContract(draft,date),null);
 const approved=approve(draft,plan);const c=learnerContract(approved,date,topics,{courseId:'cse-2004',sectionId:'A'});
 assert.deepEqual(c.activityIds,tools);
 assert.deepEqual(presentationSlides(c,topics).filter(x=>x.kind==='activity').map(x=>x.activityId),[COMPLEXITY_ID,ARRAY_CODE_ID]);
 assert.equal(learnerContract(toggleCancellation(approved,date),date),null);
 assert.deepEqual(learnerContract(approve(section,{...plan,activityIds:[]}),date).activityIds,[]);
 assert.match(plan.lessonPackage.items[0].slides,/upper bound/);
});
test('lab UI shows predictions first, escapes untrusted source, renders result only after run',()=>{
 const a=startActivity(ARRAY_CODE_ID);assert.equal(a.source,STARTER_CODE);assert.match(activityPanel(a),/Predicted output/);assert.doesNotMatch(activityPanel(a),/Four public checks/);
 const html=activityPanel({...a,source:'</textarea><script>alert(1)</script>',error:'<img src=x>'});
 assert.doesNotMatch(html,/<script>|<img src/);assert.match(html,/&lt;script&gt;/);
 assert.match(activityPanel({...a,result:runArrayChallenge(correct,'8')}),/Four public checks/);
 const g=startLab(COMPLEXITY_ID);assert.doesNotMatch(activityPanel(g),/Last comparison/);
 const filled=activityPanel({...g,result:{size:8,rows:compareGrowth(8,guesses)}});
 assert.match(filled,/Last comparison/);assert.match(filled,/2n: 256/);
 assert.deepEqual(Object.values(g.predictions),GROWTH_MODELS.map(()=>''));
});
