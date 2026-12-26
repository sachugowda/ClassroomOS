// Synthetic local HTTP rehearsal. Run: node scripts/cohort.mjs [unsigned integer seed]
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {accounts} from './accounts.mjs';
import {startActivity,activityPrompt,predict,advanceActivity} from '../src/activities.mjs';

const seed=Number(process.argv[2]??20261226);
assert.ok(Number.isInteger(seed)&&seed>=0&&seed<=0xffffffff,'Expected an unsigned 32-bit seed');
let random=seed;
const pick=n=>Math.floor(((random=(Math.imul(1664525,random)+1013904223)>>>0)/2**32)*n);
const students=Array.from({length:90},(_,id)=>({
  name:'learner_'+id, rejoin:pick(4)===0,
  status:['working','help','finished','finished','finished'][pick(5)]
}));
const contract={schemaVersion:2,courseId:'cse-2004',sectionId:'A',date:'2027-01-04',
  materials:[],topicIds:['adt'],activityIds:['adt-stack'],
  lessonItems:[{topicId:'adt',title:'Stack ADT',objective:'Explain LIFO',slides:'Stack operations',
    example:'push(A)',activity:'Predict each step',assignment:'Trace the stack',exitTicket:'Explain peek'}]};

async function rehearse(origin,teacher){
  async function call(path,actor,body,status=200){
    const response=await fetch(origin+'/api/'+path,{
      method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(30000),
      headers:{origin,'Content-Type':'application/json',cookie:actor?.cookie??'',
        ...(actor?.token?{authorization:'Bearer '+actor.token}:{})},
      body:body?JSON.stringify(body):undefined
    });
    const data=await response.json();
    if(path==='login'&&response.status===429)return null;
    assert.equal(response.status,status,path+' HTTP '+response.status);
    return path==='login'?response.headers.get('set-cookie').split(';')[0]:data;
  }
  const host={cookie:await call('login',null,teacher)};
  assert.ok(host.cookie);
  const enrol=(name,section)=>call('roster',host,{name,section},201);
  const outsider={cookie:await call('login',null,await enrol('other_section','B'))};
  assert.ok(outsider.cookie);
  const credentials=await Promise.all(students.map(s=>enrol(s.name,'A')));
  const login=async (s,i)=>{s.cookie=await call('login',null,credentials[i]);};
  await Promise.all(students.map(login));
  const throttled=students.filter(s=>!s.cookie).length;
  assert.equal(throttled,0,'First-wave student sign-ins were throttled');
  const {code,token}=await call('live/create',host,{contract},201);
  host.token=token;
  await call('live/join',outsider,{code},403);
  const enter=s=>call('live/join',s,{code},201);
  const state=s=>call('live/state',s);
  await Promise.all(students.map(async s=>{
    const member=await enter(s);
    assert.equal(member.label,s.name);
    s.token=member.token;
  }));
  assert.equal(new Set(students.map(s=>s.token)).size,students.length);
  const control=(action,revision)=>call('live/control',host,{action,revision});
  const teaching=await control('start',0);
  assert.equal(teaching.students.length,students.length);
  const practice=await control('advance',teaching.revision);
  const report=(s,status,expected)=>call('live/progress',s,
    {status,index:practice.index,revision:practice.revision},expected);
  const views=await Promise.all(students.map(state));
  for(const [i,view] of views.entries()){
    const s=students[i];
    assert.equal(view.label,s.name);
    assert.ok(!('students' in view)&&!('next' in view));
    assert.deepEqual(view.current.tools,['adt-stack']);
    let trace=startActivity(view.current.tools[0]);
    const steps=s.status==='finished'?5:1+pick(3);
    for(let j=0;j<steps;j++){
      const {choices}=activityPrompt(trace);
      trace=advanceActivity(predict(trace,choices[pick(choices.length)]));
    }
    assert.equal(trace.done,s.status==='finished');
  }
  await Promise.all(students.map(async s=>{
    await report(s,'working');
    if(s.status!=='working')await report(s,s.status);
    if(s.rejoin){
      const rejoined=await enter(s);
      assert.equal(rejoined.label,s.name);
      assert.ok(rejoined.token===s.token,'Rejoining duplicated a participant');
    }
    assert.equal((await state(s)).progress,s.status);
  }));
  const faculty=await state(host);
  const expected=new Map(students.map(s=>[s.name,s.status]));
  assert.equal(faculty.students.length,students.length);
  assert.deepEqual(new Map(faculty.students.map(s=>[s.label,s.status])),expected);
  const {reports}=await call('roster',host);
  assert.equal(reports.length,students.length);
  assert.deepEqual(new Map(reports.map(r=>[r.name,r.status])),expected);
  const counts=Object.fromEntries(['help','working','finished'].map(status=>
    [status,students.filter(s=>s.status===status).length]));
  assert.equal(faculty.reports[practice.index].finished,counts.finished);
  const exit=await control('advance',practice.revision);
  await report(students[0],'finished',409);
  await Promise.all(students.map(async s=>{
    const view=await state(s);
    assert.equal(view.current.kind,'independent');
    assert.deepEqual(view.current.tools,[]);
    assert.equal(view.progress,'not-reported');
  }));
  await control('end',exit.revision);
  await Promise.all(students.map(async s=>assert.equal((await state(s)).status,'ended')));
  console.log({seed,students:students.length,throttled,rejoins:students.filter(s=>s.rejoin).length,
    selfReports:counts,wrongSectionDenied:true,staleReportRejected:true});
}

const dir=await mkdtemp(join(tmpdir(),'classroomos-cohort-'));
let server;
try{
  const file=join(dir,'pilot.sqlite');
  // Only use a disposable, local PostgreSQL database for this rehearsal.
  const url=process.env.COHORT_DATABASE_URL;
  let db;
  if(url){
    const {connection,postgres}=await import('./postgres.mjs');
    const options=connection({CLASSROOM_DATABASE_URL:url});
    assert.equal(options.host,'127.0.0.1');
    assert.match(options.database,/^cohort_[a-z0-9_]+$/);
    db=await postgres(options);
  }else db=accounts(file);
  let teacher;
  try{teacher=await db.create('teacher','faculty');}finally{await db.close();}
  server=spawn(process.execPath,[fileURLToPath(new URL('./serve.mjs',import.meta.url)),url?'--postgres':'--pilot'],{
    env:{PORT:'0',CLASSROOM_DB:file,CLASSROOM_DATABASE_URL:url},stdio:['ignore','pipe','inherit']
  });
  const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(10000)});
  const port=String(line).match(/localhost:(\d+)/)?.[1];
  assert.ok(port,'Pilot did not announce a local port');
  await rehearse('http://127.0.0.1:'+port,teacher);
}finally{
  if(server?.pid&&server.exitCode===null&&server.signalCode===null){
    const done=once(server,'exit');
    server.kill();
    await done;
  }
  await rm(dir,{recursive:true,force:true});
}
