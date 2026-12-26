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
