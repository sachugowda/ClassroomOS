import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {makeSection,setDates,suggest,saveDraft} from '../src/planner.mjs';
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
  child=spawn(process.execPath,['scripts/serve.mjs','--pilot'],{env:{...process.env,PORT:'0',CLASSROOM_DB:file,CLASSROOM_OPENAI_KEY:''}});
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
 const importPath='/api/faculty/syllabus',sourceBody={url:'https://example.org/course'};
 await call(importPath,{body:sourceBody,status:401});
 await call(importPath,{body:sourceBody,cookie:student,status:403});
 await call(importPath,{body:sourceBody,cookie:faculty,source:'https://other.invalid',status:403});
 await call(importPath,{cookie:faculty,status:405});
 await call(importPath,{body:{url:'file:///invalid'},cookie:faculty,status:400});
 const landing=await call('/login');
 assert.match(landing,/id="login-form" method="post"/);
 assert.match(await call('/src/login.css'),/password/);
 const sharedLink=await fetch(origin+'/live?role=faculty',{headers:{cookie:student},redirect:'manual'});
 assert.equal(sharedLink.status,303);
 assert.equal(sharedLink.headers.get('location'),'/live');
 await call('/live?role=faculty',{cookie:faculty});
 await call('/api/roster',{cookie:student,status:403});
 await call('/recap',{cookie:student,status:303});
 await call('/api/recap?section=A',{status:401});
 await call('/api/recap?section=A',{cookie:student,status:403});
 await call('/api/recap?section=D',{cookie:faculty,status:400});
 await call('/api/recap?section=A',{cookie:faculty,body:{},status:405});
 await call('/api/roster',{cookie:student,body:{name:'fake',section:'A'},status:403});
 await call('/api/faculty/draft',{body:{},status:401});
 await call('/api/faculty/draft',{cookie:student,body:{},status:403});
 await call('/api/faculty/draft',{cookie:faculty,body:{},status:503});
 const endpoint='/api/workspace';
 await call(endpoint,{cookie:student,status:403});
 await call(endpoint,{cookie:student,body:{},status:403});
 await call(endpoint,{status:401});
 assert.deepEqual(await call(endpoint,{cookie:faculty}),{revision:0,document:null});
 const d='2027-01-04',sec=setDates(makeSection(),[d]);
 const document={A:saveDraft(sec,{...suggest(sec,d),objectives:'Private draft'}),B:makeSection(),C:makeSection()};
 const write=(revision,status=200)=>call(endpoint,{cookie:faculty,body:{document,revision},status});
 await call(endpoint,{cookie:faculty,body:{revision:0,document:{}},status:422});
 assert.deepEqual(await write(0),{revision:1});
 await write(0,409);
 const otherDevice=await login(teacher);
 assert.deepEqual(await call(endpoint,{cookie:otherDevice}),{revision:1,document});
 document.B=setDates(makeSection(),[d]);
 await write(1);
 await call(endpoint,{cookie:otherDevice,body:{revision:1,document},status:409});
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
 assert.deepEqual(await call(endpoint,{cookie:otherDevice}),{revision:2,document});
 const roster=await call('/api/roster',{cookie:await login(teacher)});
 assert.equal(roster.students.length,3);assert.equal(roster.reports.length,1);
 assert.equal(roster.reports[0].name,a.name);assert.equal(roster.reports[0].status,'finished');
 assert.ok(!JSON.stringify(roster).includes(a.password));
 const recap=await call('/api/recap?section=A',{cookie:otherDevice});
 assert.deepEqual(recap,{section:'A',room:host.code,rooms:[{room:host.code,day:contract.date}],
  students:[a.name,c.name],reports:[{step:1,topic:'ADT',name:a.name,status:'finished'}]});
 await call('/api/recap?section=B&room='+host.code,{cookie:otherDevice,status:404});
 assert.deepEqual(await call('/api/recap?section=B',{cookie:otherDevice}),
  {section:'B',rooms:[],room:null,students:[b.name],reports:[]});
});

test('sign-in burst guard limits one name without locking out other learners',async t=>{
 let time=0;
 const db=accounts(':memory:',()=>time);t.after(()=>db.close());
 const a=await db.create('learner_a','student','A'),b=await db.create('learner_b','student','A');
 for(let i=0;i<6;i++)await assert.rejects(db.login(a.name,'invalid'),{status:401});
 await assert.rejects(db.login(a.name,a.password),{status:429});
 assert.equal((await db.login(b.name,b.password)).role,'student');
 time=60001;
 assert.equal((await db.login(a.name,a.password)).role,'student');
});

test('hosted mode requires an exact HTTPS origin and authenticated database TLS',async()=>{
 const {connection,cloudOrigin}=await import('../scripts/postgres.mjs');
 assert.throws(()=>cloudOrigin('http://example.org'));
 assert.throws(()=>cloudOrigin('https://example.org/path'));
 assert.equal(cloudOrigin('https://example.org').host,'example.org');
 const options=url=>connection({CLASSROOM_DATABASE_URL:url},true);
 assert.throws(()=>options('postgres://localhost/test'));
 assert.throws(()=>options('postgres://example.org/test?sslmode=disable'));
 assert.equal(options('postgres://example.org/test').ssl.rejectUnauthorized,true);
});

test('hosted sign-in rejects other origins and marks cookies secure',async()=>{
 const {pilot}=await import('../scripts/pilot.mjs');
 const {Readable}=await import('node:stream');
 const handler=pilot({login:async()=>({id:'fake',role:'student'}),logout(){}},'https://school.example');
 async function login(origin){
  const req=Readable.from([Buffer.from('{}')]);
  req.headers={origin,'content-type':'application/json'};req.method='POST';
  const res={setHeader(k,v){this[k]=v;},writeHead(status){this.status=status;},end(){}};
  await handler(req,res,'/api/login');return res;
 }
 assert.equal((await login('https://other.example')).status,403);
 const res=await login('https://school.example');
 assert.equal(res.status,200);assert.match(res['Set-Cookie'],/HttpOnly; SameSite=Strict; Secure;/);
});
