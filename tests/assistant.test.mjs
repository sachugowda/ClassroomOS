import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {randomBytes,createHash} from 'node:crypto';
import {pilot} from '../scripts/pilot.mjs';
import {accounts} from '../scripts/accounts.mjs';
import {buildPackage} from '../src/faculty-studio.mjs';
import {topics} from '../src/curriculum.mjs';

const settings={ids:['adt','stacks'],format:'paper',section:'B',date:'2027-01-20',language:'Python',
 duration:60,pedagogy:'hands-on',autonomy:'guided'};
async function fixture(t){
 const db=accounts(':memory:');
 const teacher=await db.create('teacher','faculty');
 const learner=await db.create('learner','student','B');
 const handler=pilot(db,undefined,{enabled:false});
 const server=createServer(async(req,res)=>{
  if(!await handler(req,res,new URL(req.url,'http://localhost').pathname))res.writeHead(404).end();
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');
 t.after(()=>{server.close();db.close();});
 const origin='http://127.0.0.1:'+server.address().port;
 async function request(path,data,cookie='',status=200,headers={}){
  const form=data instanceof URLSearchParams;
  const response=await fetch(origin+path,{redirect:'manual',method:data?'POST':'GET',
   headers:{origin,cookie,'content-type':form?'application/x-www-form-urlencoded':'application/json',...headers},
   body:form?data:JSON.stringify(data)});
  assert.equal(response.status,status,path);
  if(path==='/api/login')return response.headers.get('set-cookie').split(';')[0];
  return status===202?null:response.json();
 }
 const login=()=>request('/api/login',teacher);
 const faculty=await login(),student=await request('/api/login',learner);
 const share=()=>request('/api/assistant',{action:'share',...settings,materials:['PRIVATE'],notes:'PRIVATE'},faculty);
 async function authorize(link){
  const verifier=randomBytes(32).toString('base64url');
  const redirect_uri='https://claude.ai/api/mcp/auth_callback';
  const {client_id}=await request('/oauth/register',{redirect_uris:[redirect_uri],token_endpoint_auth_method:'none'},'',201);
  const consent={linkId:link.linkId,client_id,redirect_uri,state:'test',response_type:'code',
   resource:origin+'/mcp',code_challenge_method:'S256',code_challenge:createHash('sha256').update(verifier).digest('base64url')};
  const path='/api/assistant/authorize';
  await request(path,{...consent,redirect_uri:redirect_uri+'.invalid'},faculty,400);
  await request(path,{...consent,resource:origin+'/'},faculty,400);
  await request(path,consent,student,403);
  const {redirect}=await request(path,consent,faculty);
  const url=new URL(redirect);
  assert.equal(url.origin+url.pathname,redirect_uri);
  assert.equal(url.searchParams.get('iss'),origin);
  assert.equal(url.searchParams.get('state'),consent.state);
  const data={grant_type:'authorization_code',client_id,redirect_uri,code_verifier:verifier,code:url.searchParams.get('code')};
  const token=overrides=>new URLSearchParams({...data,...overrides});
  await request('/oauth/token',token({code_verifier:'invalid'}),'',400);
  const result=await request('/oauth/token',token());
  await request('/oauth/token',token(),'',400);
  return (method,params,status=200)=>request('/mcp',{jsonrpc:'2.0',method,id:1,params},'',status,{authorization:'Bearer '+result.access_token});
 }
 return {request,faculty,student,login,share,authorize};
}

test('only an authenticated faculty session can share one constrained brief',async t=>{
 const {request,faculty,student,login,share}=await fixture(t);
 for(const cookie of ['',student]){
  await request('/api/assistant',undefined,cookie,cookie?403:401);
  await request('/api/assistant',{...settings,action:'share'},cookie,cookie?403:401);
 }
 await request('/mcp',{},faculty,401);
 await request('/mcp',{},student,401);
 await request('/api/assistant',{action:'share',...settings,ids:['adt','adt']},faculty,400);
 await request('/api/assistant',{action:'share',...settings},faculty,403,{origin:'https://example.org'});
 const link=await share();
 assert.deepEqual(link.settings,settings);
 assert.deepEqual(await request('/api/assistant',undefined,await login()),{active:false});
 await request('/oauth/register',{redirect_uris:['https://example.org/']},'',400);
});

test('scoped assistant can propose once without writing plans, reading a roster or publishing',async t=>{
 const {request,faculty,share,authorize}=await fixture(t);
 const rpc=await authorize(await share());
 const call=(name,args={})=>rpc('tools/call',{name,arguments:args}).then(x=>x.result);
 assert.deepEqual((await rpc('tools/list')).result.tools.map(x=>x.name),['get_lesson_brief','propose_lesson']);
 const brief=(await call('get_lesson_brief')).content[0].text;
 assert.match(brief,/Stacks/);assert.doesNotMatch(brief,/PRIVATE|2027-01-20|learner/);
 for(const name of ['roster','publish','approve'])assert.equal((await call(name)).isError,true);
 const {items}=buildPackage(settings.ids,topics,{domain:'programming',pedagogy:'hands-on'});
 const propose=items=>call('propose_lesson',{schemaVersion:1,items});
 assert.equal((await propose(items.slice().reverse())).isError,true);
 assert.equal((await propose(items)).isError,false);
 assert.equal((await propose(items)).isError,true);
 assert.deepEqual((await request('/api/assistant',undefined,faculty)).proposal.items,items);
 assert.deepEqual(await request('/api/workspace',undefined,faculty),{revision:0,document:null});
 await request('/api/assistant',{action:'stop'},faculty);
 await rpc('tools/list',{},401);
});

test('replacement and sign-out revoke existing assistant grants',async t=>{
 const {request,faculty,share,authorize}=await fixture(t);
 const first=await authorize(await share());
 const second=await authorize(await share());
 await first('ping',{},401);
 await second('ping',{});
 await request('/api/logout',{},faculty);
 await second('ping',{},401);
});

import {makeSection,setDates} from '../src/planner.mjs';
import {configure,activeKeys} from '../src/sections.mjs';
import {defaultProfile,DSA_ID} from '../src/course-profile.mjs';

const sample={A:makeSection(),B:setDates(makeSection(),['2027-01-20','2027-01-21']),C:makeSection(),dsaProfile:{...defaultProfile,notes:'OPTIONAL_PREFERENCE'}};
const planning={action:'plan',section:'B',date:'2027-01-20',today:'2027-01-19',format:'paper'};
const lesson={date:planning.date,schemaVersion:1,items:buildPackage(settings.ids,topics,defaultProfile).items};

test('semester setup adds independent planning sections and never hides an existing calendar',()=>{
 const params={count:5,names:'CSE, IT',term:'Spring',strength:90,first:'',section:'A'};
 const {updated}=configure(sample,DSA_ID,params);
 assert.deepEqual(activeKeys(updated),['A','B','C','D','E']);
 assert.notEqual(updated.D,updated.E);
 assert.equal(sample.D,undefined);
 assert.throws(()=>configure(sample,DSA_ID,{...params,count:1,names:''}),/scheduled/);
 assert.throws(()=>configure(sample,DSA_ID,{...params,count:27}));
 assert.throws(()=>configure(sample,DSA_ID,{...params,count:0}));
 const next=configure(updated,DSA_ID,{...params,section:'E',first:'2027-02-10'}).updated;
 assert.deepEqual(next.E.dates,['2027-02-10']);
 assert.deepEqual(next.B.dates,sample.B.dates);
 assert.deepEqual(updated.E.dates,[]);
});

test('section planning can save one persistent private draft without access to unrelated data',async t=>{
 const {faculty,request,authorize,student}=await fixture(t);
 const document=structuredClone(sample);
 document.A.dates=['2027-03-01'];document.B.materials=['SECRET_MATERIAL'];
 await request('/api/workspace',{revision:0,document},faculty);
 await request('/api/assistant',planning,student,403);
 await request('/api/assistant',{...planning,date:'2027-03-01'},faculty,400);
 const rpc=await authorize(await request('/api/assistant',planning,faculty));
 const call=(name,args={})=>rpc('tools/call',{name,arguments:args}).then(r=>r.result);
 assert.deepEqual((await rpc('tools/list')).result.tools.map(t=>t.name),['get_next_class','get_lesson_brief','save_lesson_draft']);
 const summary=(await call('get_next_class')).content[0].text;
 assert.equal(JSON.parse(summary).nextClass.date,planning.date);
 assert.doesNotMatch(summary,/learner|2027-03-01|SECRET_MATERIAL|OPTIONAL_PREFERENCE/);
 const brief=(await call('get_lesson_brief',{topicIds:settings.ids})).content[0].text;
 assert.match(brief,/Stacks/);assert.doesNotMatch(brief,/SECRET_MATERIAL|OPTIONAL_PREFERENCE/);
 for(const [name,input] of [['approve',lesson],['save_lesson_draft',{...lesson,date:'2027-01-21'}],['save_lesson_draft',{...lesson,section:'A'}],['save_lesson_draft',{...lesson,items:[]}]]){
  assert.equal((await call(name,input)).isError,true);
 }
 const results=await Promise.all([call('save_lesson_draft',lesson),call('save_lesson_draft',lesson)]);
 assert.equal(results.filter(r=>!r.isError).length,1);
 assert.equal((await request('/api/assistant',undefined,faculty)).saved,true);
 await request('/api/assistant',{action:'stop'},faculty);
 await rpc('tools/list',{},401);
 const saved=await request('/api/workspace',undefined,faculty);
 assert.equal(saved.revision,2);
 const plan=saved.document.B.plans[planning.date];
 assert.equal(plan.state,'draft');assert.equal(plan.resourceFormat,'paper');
 assert.deepEqual(plan.lessonPackage.items,lesson.items);
 assert.deepEqual(saved.document.A,document.A);
 await request('/api/assistant',planning,faculty,400);
});
test('planning only shares opted-in preferences and fails closed on concurrent faculty edits',async t=>{
 const {faculty,request,authorize}=await fixture(t);
 await request('/api/workspace',{revision:0,document:sample},faculty);
 const rpc=await authorize(await request('/api/assistant',{...planning,preferences:true},faculty));
 const result=await rpc('tools/call',{name:'get_next_class'});
 assert.match(result.result.content[0].text,/OPTIONAL_PREFERENCE/);
 await request('/api/workspace',{revision:1,document:sample},faculty);
 const save=await rpc('tools/call',{name:'save_lesson_draft',arguments:lesson});
 assert.equal(save.result.isError,true);
 assert.deepEqual((await request('/api/workspace',undefined,faculty)).document.B.plans,{});
});

test('MCP follows approved sharing of the edited syllabus and can draft a supplementary lesson',async t=>{
 const {faculty,request,authorize}=await fixture(t);
 const {course}=await import('../src/curriculum.mjs');
 const id='extra-'+crypto.randomUUID(),title='Simulate campus traffic';
 const document=structuredClone(sample);
 document.outline={modules:structuredClone(course.modules),frozen:true};
 document.outline.modules[0].topics.push([id,title,25,true]);
 await request('/api/workspace',{revision:0,document},faculty);
 const brief=await request('/api/assistant',{action:'share',...settings,ids:[id]},faculty);
 assert.deepEqual(brief.settings.titles,[title]);
 const one=await authorize(brief);
 assert.match((await one('tools/call',{name:'get_lesson_brief'})).result.content[0].text,/Simulate campus traffic/);
 const rpc=await authorize(await request('/api/assistant',planning,faculty));
 const call=(name,args={})=>rpc('tools/call',{name,arguments:args}).then(r=>r.result);
 const summary=JSON.parse((await call('get_next_class')).content[0].text);
 assert.equal(summary.syllabus.find(t=>t.id===id).optional,true);
 const items=buildPackage([id],[{id,title}],defaultProfile).items;
 assert.equal((await call('save_lesson_draft',{date:planning.date,schemaVersion:1,items})).isError,false);
 const saved=(await request('/api/workspace',undefined,faculty)).document;
 assert.deepEqual(saved.B.plans[planning.date].topicIds,[id]);
 assert.equal(saved.outline.frozen,true);
});
