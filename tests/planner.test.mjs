import test from 'node:test';
import assert from 'node:assert/strict';
import {makeSection,setDates,suggest,approve,complete,toggleCancellation,capacity,coverageStats,backlog,validDate} from '../src/planner.mjs';
import {topics} from '../src/curriculum.mjs';
const date='2027-02-01',future='2027-02-03';
const setup=()=>setDates(makeSection(),[future,date,date]);
test('calendar accepts real dates, deduplicates and sorts',()=>{
 assert.deepEqual(setup().dates,[date,future]);
 assert.equal(validDate('2027-02-30'),false);
 assert.throws(()=>setDates(makeSection(),['2027-02-30']));
});
test('cancellations reduce capacity without deleting syllabus scope',()=>{
 const s=setup(),n=toggleCancellation(s,date);
 assert.equal(capacity(s,date).available,2);
 assert.equal(capacity(n,date).available,1);
 assert.equal(backlog(n).length,topics.length);
 assert.throws(()=>suggest(n,date));
 assert.equal(capacity(toggleCancellation(n,date),date).available,2);
});
test('suggestion fits phase durations and requires approval',()=>{
 const s=setup(),p=suggest(s,date);
 assert.equal(p.state,'draft');
 assert.equal(p.phases.reduce((sum,x)=>sum+x.minutes,0),s.duration);
 assert.equal(p.rules.solutions,false);
 assert.throws(()=>complete(s,date,{}));
 assert.equal(approve(s,p).plans[date].state,'approved');
});
test('approval rejects empty topics and wrong timing',()=>{
 const s=setup(),p=suggest(s,date);
 assert.throws(()=>approve(s,{...p,topicIds:[]}));
 assert.throws(()=>approve(s,{...p,phases:[{name:'Only',minutes:1}]}));
});
test('actual coverage drives next suggestion; partial topics remain',()=>{
 let s=setup(),p=suggest(s,date);
 s=approve(s,p);
 assert.throws(()=>complete(s,date,{}));
 s=complete(s,date,Object.fromEntries(p.topicIds.map(id=>[id,'partial'])));
 assert.equal(coverageStats(s).completed,0);
 assert.ok(backlog(s).some(t=>t.id===p.topicIds[0]));
 assert.equal(capacity(s,date).available,1);
 const p2=suggest(s,future);
 s=complete(approve(s,p2),future,Object.fromEntries(p2.topicIds.map(id=>[id,'complete'])));
 assert.ok(coverageStats(s).completed>0);
 assert.equal(capacity(s,date).available,0);
});
test('section coverage and plans are independently owned',()=>{
 const a=setup(),b=setup(),p=suggest(a,date);
 const changed=complete(approve(a,p),date,Object.fromEntries(p.topicIds.map(id=>[id,'complete'])));
 assert.ok(coverageStats(changed).completed>0);
 assert.equal(coverageStats(b).completed,0);
 assert.deepEqual(b.plans,{});
});
test('existing planned dates cannot be deleted or completed twice',()=>{
 const s=setup(),p=suggest(s,date),a=approve(s,p);
 assert.throws(()=>setDates(a,[future]));
 const done=complete(a,date,Object.fromEntries(p.topicIds.map(id=>[id,'complete'])));
 assert.throws(()=>complete(done,date,{}));
 assert.throws(()=>toggleCancellation(done,date));
});
