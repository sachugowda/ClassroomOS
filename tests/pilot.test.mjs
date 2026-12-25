import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {accounts} from '../scripts/accounts.mjs';

test('local account store enforces role, unique names, session expiry and logout',async t=>{
 let time=0;
 const db=accounts(':memory:',()=>time);t.after(()=>db.close());
 const teacher=await db.create('teacher','faculty');
 await assert.rejects(db.create('another','faculty'));
 await assert.rejects(db.create('teacher','student','A'));
 await assert.rejects(db.create('learner','student','D'));
 await assert.rejects(db.login('teacher','incorrect'));
 const session=await db.login(teacher.name,teacher.password);
 assert.equal(db.identify(session.id).role,'faculty');
 time=28800000;assert.equal(db.identify(session.id),undefined);
 const renewed=await db.login(teacher.name,teacher.password);
 db.logout(renewed.id);assert.equal(db.identify(renewed.id),undefined);
});

test('pilot HTTP enforces enrolment, room ownership and durable self-reports',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'classroomos-')),file=join(dir,'test.sqlite');
 let child,origin;
 async function start(){
  child=spawn(process.execPath,['scripts/serve.mjs','--pilot'],{env:{...process.env,PORT:'0',CLASSROOM_DB:file}});
  const [line]=await once(child.stdout,'data');
  origin='http://127.0.0.1:'+String(line).trim().split(':').at(-1);
 }
 async function stop(){if(child&&child.exitCode===null&&child.signalCode===null){child.kill();await once(child,'exit');}}
 t.after(async()=>{await stop();await rm(dir,{recursive:true,force:true});});
 const db=accounts(file),teacher=await db.create('teacher','faculty');db.close();
 await start();
 async function call(path,{body,cookie='',key='',status=200,source=origin}={}){
  const response=await fetch(origin+path,{method:body?'POST':'GET',redirect:'manual',
   headers:{cookie,origin:source,'Content-Type':'application/json',authorization:'Bearer '+key},
   body:body?JSON.stringify(body):undefined});
  assert.equal(response.status,status,path);
  if(path==='/api/login'&&status===200){
   assert.match(response.headers.get('set-cookie'),/HttpOnly; SameSite=Strict/);
   return response.headers.get('set-cookie').split(';')[0];
  }
  return response.headers.get('content-type')?.includes('json')?response.json():response.text();
 }
 const login=body=>call('/api/login',{body});
 await call('/',{status:303});await call('/api/live/create',{body:{},status:401});
 await call('/api/login',{body:teacher,source:'http://other.invalid',status:403});
 const faculty=await login(teacher);
 const enrol=(name,section)=>call('/api/roster',{cookie:faculty,body:{name,section,role:'faculty'},status:201});
 const a=await enrol('student_a','A'),b=await enrol('student_b','B'),c=await enrol('student_c','A');
 const student=await login(a),wrong=await login(b),peer=await login(c);
 await call('/api/roster',{cookie:student,status:403});
 await call('/api/roster',{cookie:student,body:{name:'fake',section:'A'},status:403});
 const contract={schemaVersion:2,courseId:'cse-2004',sectionId:'A',date:'2027-01-04',materials:[],topicIds:['adt'],activityIds:['adt-stack'],
 lessonItems:[{topicId:'adt',title:'ADT',objective:'Goal',slides:'Notes',example:'Example',activity:'Activity',assignment:'Task',exitTicket:'Check'}]};
 await call('/api/live/create',{cookie:student,body:{contract},status:403});
 const host=await call('/api/live/create',{cookie:faculty,body:{contract},status:201});
 const enter=(cookie,status=201)=>call('/api/live/join',{cookie,body:{code:host.code},status});
 await enter(wrong,403);
 const learner=await enter(student);assert.equal(learner.label,a.name);
 assert.equal((await enter(student)).token,learner.token);
 await call('/api/live/state',{cookie:peer,key:learner.token,status:401});
 await call('/api/live/state',{cookie:student,key:host.token,status:401});
 const control=(action,revision)=>call('/api/live/control',{cookie:faculty,key:host.token,body:{action,revision}});
 await control('start',0);const view=await control('advance',1);assert.equal(view.students.length,1);
 for(const status of ['help','finished'])await call('/api/live/progress',{cookie:student,key:learner.token,body:{index:1,revision:2,status}});
 await call('/api/logout',{cookie:student,body:{}});
 await call('/api/live/state',{cookie:student,key:learner.token,status:401});
 await stop();await start();
 const roster=await call('/api/roster',{cookie:await login(teacher)});
 assert.equal(roster.students.length,3);assert.equal(roster.reports.length,1);
 assert.equal(roster.reports[0].name,a.name);assert.equal(roster.reports[0].status,'finished');
 assert.ok(!JSON.stringify(roster).includes(a.password));
});
