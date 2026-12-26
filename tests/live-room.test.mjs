import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createLiveRooms,buildLiveStages} from '../scripts/live-room.mjs';
import {liveApi} from '../scripts/live-api.mjs';
import {makeSection,setDates,suggest,approve} from '../src/planner.mjs';
import {learnerContract} from '../src/preparation.mjs';
import {buildPackage,lessonAgenda} from '../src/faculty-studio.mjs';
import {topics} from '../src/curriculum.mjs';
const date='2027-01-04',ids=['adt','arrays'];
function fixture(){
 const sec=setDates(makeSection(),[date]),plan={...suggest(sec,date),topicIds:ids,lessonPackage:buildPackage(ids,topics,{pedagogy:'hands-on',domain:'programming',autonomy:'guided'}),phases:lessonAgenda(ids,topics,sec.duration),activityIds:['adt-stack','array-sum-code']};
 const approved=approve(sec,plan,topics);
 const c=learnerContract(approved,date,topics,{courseId:'cse-2004',sectionId:'A'});
 return {...c,lessonItems:c.lessonItems.map(x=>({...x,title:x.topicId}))};
}
test('only approved topic tool scope and public fields are in release stages',()=>{
 const c=fixture();c.lessonItems[0].teachingNotes='SECRET';c.lessonItems[0].expectedEvidence='PRIVATE';
 const stages=buildLiveStages(c);assert.deepEqual(stages.map(s=>s.kind),['explain','practice','explain','practice','independent','independent']);assert.deepEqual(stages[1].tools,['adt-stack']);assert.deepEqual(stages[3].tools,['array-sum-code']);assert.ok(!JSON.stringify(stages).includes('SECRET'));assert.ok(!JSON.stringify(stages).includes('PRIVATE'));assert.throws(()=>buildLiveStages({...c,activityIds:['complexity-growth']}));assert.throws(()=>buildLiveStages({...c,lessonItems:[]}));assert.throws(()=>buildLiveStages(null));
});
test('host controls release; student cannot advance or report stale/paused steps',()=>{
 const rooms=createLiveRooms(),h=rooms.create(fixture()),s=rooms.join(h.code);
 assert.equal(rooms.snapshot(s.token).current,null);assert.throws(()=>rooms.control(s.token,'start',0),/access/);assert.throws(()=>rooms.progress(s.token,'working',0,-1));
 rooms.control(h.token,'start',0);assert.equal(rooms.snapshot(s.token).current.kind,'explain');assert.ok(!JSON.stringify(rooms.snapshot(s.token)).includes('array-sum-code'));assert.throws(()=>rooms.progress(s.token,'finished',1,0));
 rooms.control(h.token,'advance',1);rooms.progress(s.token,'help',2,1);assert.equal(rooms.snapshot(h.token).students[0].status,'help');
 rooms.control(h.token,'pause',2);assert.throws(()=>rooms.progress(s.token,'finished',2,1));assert.throws(()=>rooms.progress(s.token,'finished',3,1));
 rooms.control(h.token,'resume',3);rooms.progress(s.token,'finished',4,1);assert.equal(rooms.snapshot(h.token).reports[1].finished,1);
 assert.throws(()=>rooms.control(h.token,'advance',3));rooms.control(h.token,'advance',4);assert.equal(rooms.snapshot(s.token).progress,'not-reported');assert.throws(()=>rooms.progress(s.token,'help',4,1));
 rooms.control(h.token,'end',5);assert.equal(rooms.snapshot(s.token).current,null);assert.throws(()=>rooms.join(h.code));assert.throws(()=>rooms.control(h.token,'start',6));
});
test('rooms isolate host and learner records, expire and enforce caps',()=>{
 let now=0;const rooms=createLiveRooms({now:()=>now,ttlMs:100,maxRooms:2,maxStudents:1}),a=rooms.create(fixture()),b=rooms.create({...fixture(),sectionId:'B'}),sa=rooms.join(a.code),sb=rooms.join(b.code);
 assert.throws(()=>rooms.create(fixture()));assert.throws(()=>rooms.join(a.code));rooms.control(a.token,'start',0);assert.equal(rooms.snapshot(sa.token).status,'active');assert.equal(rooms.snapshot(sb.token).status,'waiting');assert.ok(!('students' in rooms.snapshot(sa.token)));now=100;assert.throws(()=>rooms.snapshot(sa.token));assert.throws(()=>rooms.snapshot(b.token));assert.ok(rooms.create(fixture()).token);
});
test('30 concurrent synthetic HTTP learners: join, release, reports, pause, reconnect, next and end',async t=>{
 const server=createServer((req,res)=>liveApi(req,res,new URL(req.url,'http://localhost').pathname));
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
 const base='http://127.0.0.1:'+server.address().port+'/api/live/';
 async function call(path,body,token,expected=200){
  const res=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});const result=await res.json();assert.equal(res.status,expected,JSON.stringify(result));return result;
 }
 const h=await call('create',{contract:fixture()},null,201);
 const students=await Promise.all(Array.from({length:30},()=>call('join',{code:h.code},null,201)));
 assert.equal(new Set(students.map(x=>x.token)).size,30);assert.equal(new Set(students.map(x=>x.label)).size,30);
 const get=x=>call('state',undefined,x.token),control=(action,revision)=>call('control',{action,revision},h.token);
 assert.ok((await Promise.all(students.map(get))).every(s=>s.current===null));
 await call('control',{action:'start',revision:0},students[0].token,401);
 await control('start',0);await control('advance',1);
 const reports=await Promise.all(students.map((s,i)=>call('progress',{status:i<10?'help':i<20?'working':'finished',revision:2,index:1},s.token)));
 assert.equal(reports.filter(x=>x.progress==='help').length,10);
 let faculty=await get(h);assert.equal(faculty.students.length,30);for(const k of ['help','working','finished'])assert.equal(faculty.students.filter(x=>x.status===k).length,10);
 await control('pause',2);await Promise.all(students.map(s=>call('progress',{status:'finished',revision:3,index:1},s.token,409)));
 await control('resume',3);assert.ok((await Promise.all(students.map(get))).every(s=>s.status==='active'&&s.index===1));
 await control('advance',4);assert.ok((await Promise.all(students.map(get))).every(s=>s.current.kind==='explain'&&s.progress==='not-reported'));
 await control('end',5);assert.ok((await Promise.all(students.map(get))).every(s=>s.current===null));await call('join',{code:h.code},null,404);
});

test('asynchronous report persistence keeps prior status on failure and rejects overlapping writes',async()=>{
 const rooms=createLiveRooms(),host=rooms.create(fixture()),user=rooms.join(host.code);
 rooms.control(host.token,'start',0);
 rooms.control(host.token,'advance',1);
 const post=save=>rooms.progress(user.token,'help',2,1,save);
 const pending=post(()=>Promise.reject(Error('private DB detail')));
 assert.throws(()=>post(),{status:409});
 await assert.rejects(pending,{status:503,message:'Report could not be saved. Retry.'});
 assert.equal(rooms.snapshot(user.token).progress,'not-reported');
 await post(async()=>{});
 assert.equal(rooms.snapshot(user.token).progress,'help');
});

test('opening another section asks before returning to an existing room',async t=>{
 const {launchLive}=await import('../src/live-client.mjs');
 const previous={};
 for(const k of ['fetch','location','sessionStorage','confirm'])previous[k]=Object.getOwnPropertyDescriptor(globalThis,k);
 t.after(()=>{for(const [k,d] of Object.entries(previous)){
  if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];
 }});
 let visits=0,asked=0;
 Object.assign(globalThis,{
  sessionStorage:{getItem:()=>'room',setItem(){}},
  fetch:async()=>Response.json({section:'A',course:'cse-2004',date,role:'faculty',status:'active'}),
  location:{assign(){visits++;}},confirm:()=>{asked++;return false;}
 });
 await launchLive({...fixture(),sectionId:'B'});
 assert.equal(asked,1);assert.equal(visits,0);
 await launchLive(fixture());assert.equal(visits,1);assert.equal(asked,1);
});
