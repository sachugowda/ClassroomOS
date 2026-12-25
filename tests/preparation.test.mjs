import test from 'node:test';
import assert from 'node:assert/strict';
import {generateDates,importDates,prepareLesson,learnerContract} from '../src/preparation.mjs';
import {makeSection,setDates,suggest,approve,toggleCancellation,complete} from '../src/planner.mjs';
import {topics} from '../src/curriculum.mjs';

test('term pattern includes teaching weekdays, excludes holidays and works across months',()=>{
 const dates=generateDates({start:'2027-01-25',end:'2027-02-05',weekdays:[1,3,5],excluded:['2027-01-27']});
 assert.deepEqual(dates,['2027-01-25','2027-01-29','2027-02-01','2027-02-03','2027-02-05']);
});
test('reject invalid calendar ranges, weekdays, holidays and oversized terms',()=>{
 const good={start:'2027-01-01',end:'2027-02-01',weekdays:[1]};
 for(const patch of [{start:'2027-02-30'},{end:'2026-01-01'},{weekdays:[]},{weekdays:[7]},{excluded:['holiday']},{end:'2029-01-01'}]){
  assert.throws(()=>generateDates({...good,...patch}));
 }
});
test('imports strict single-column dates with header, BOM and duplicates',()=>{
 assert.deepEqual(importDates('\uFEFFdate\r\n2027-02-03\r\n2027-02-01\r\n2027-02-03'),['2027-02-01','2027-02-03']);
 for(const value of ['', 'date', '2027-02-30','date,section\n2027-02-01,A','x'.repeat(50001)]) assert.throws(()=>importDates(value));
});
test('every mapped topic yields a nonempty editable lesson without a provider',()=>{
 for(const t of topics){
   const lesson=prepareLesson([t.id],'Python');
   for(const k of ['objectives','activity','problem','coding','assessment'])assert.ok(lesson[k].trim());
   assert.ok(lesson.objectives.includes(t.title));
   assert.equal(lesson.preparationSource,'local-template');
 }
 assert.throws(()=>prepareLesson([],'Python'));
 assert.throws(()=>prepareLesson(['unknown'],'Python'));
 assert.throws(()=>prepareLesson(['adt','adt'],'Python'));
});
test('lesson handoff is approved-only, excludes cancelled and completed sessions',()=>{
 const d='2027-02-01',s=setDates(makeSection(),[d]),p=suggest(s,d);
 assert.equal(learnerContract(s,d),null);
 const a=approve(s,{...p,...prepareLesson(p.topicIds,p.language),materials:['Faculty slides'],problem:'Faculty-edited problem'});
 const contract=learnerContract(a,d);
 assert.equal(contract.problem,'Faculty-edited problem');
 assert.deepEqual(contract.materials,['Faculty slides']);
 assert.equal(contract.policy.independentAssessment.tutor,false);
 assert.equal(contract.policy.practice.solutions,false);
 contract.topicIds.pop();
 assert.notDeepEqual(contract.topicIds,a.plans[d].topicIds);
 assert.equal(learnerContract(toggleCancellation(a,d),d),null);
 assert.equal(learnerContract(complete(a,d,Object.fromEntries(p.topicIds.map(id=>[id,'complete']))),d),null);
});
test('reusable resources are copied into new drafts and remain section specific',()=>{
 const d='2027-02-01',a={...setDates(makeSection(),[d]),materials:['Slides A']},b=setDates(makeSection(),[d]);
 const p=suggest(a,d);
 assert.deepEqual(p.materials,['Slides A']);
 p.materials.push('Practice worksheet');
 assert.deepEqual(a.materials,['Slides A']);
 assert.deepEqual(suggest(b,d).materials,[]);
});

test('saved faculty draft is private until explicit approval',async()=>{
 const {saveDraft}=await import('../src/planner.mjs');
 const d='2027-02-01',s=setDates(makeSection(),[d]),p=suggest(s,d);
 const draft=saveDraft(s,{...p,...prepareLesson(p.topicIds,p.language)});
 assert.equal(draft.plans[d].state,'draft');
 assert.equal(learnerContract(draft,d),null);
 const approved=approve(draft,draft.plans[d]);
 assert.ok(learnerContract(approved,d));
 assert.throws(()=>saveDraft(approved,p));
});

test('discarding a draft preserves teaching date and never removes an approved session',async()=>{
 const {saveDraft,discardDraft}=await import('../src/planner.mjs');
 const d='2027-02-01',s=setDates(makeSection(),[d]),p=suggest(s,d);
 const a=saveDraft(s,p),discarded=discardDraft(a,d);
 assert.deepEqual(discarded.dates,[d]);
 assert.equal(discarded.plans[d],undefined);
 assert.ok(a.plans[d]);
 assert.throws(()=>discardDraft(approve(s,p),d));
 assert.throws(()=>discardDraft(s,d));
 assert.deepEqual(setDates(discarded,[]).dates,[]);
});
