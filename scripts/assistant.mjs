import {DSA_ID,courseFor,allTopics} from '../src/course-profile.mjs';
// A separate faculty opt-in permits one create-only private draft.
import {planningTools,planningSettings,planCall} from './planning.mjs';
import {randomBytes,createHash} from 'node:crypto';
import {body,json} from './live-api.mjs';
import {deny,digest} from './identity.mjs';
import {topics,course} from '../src/curriculum.mjs';
import {validDate} from '../src/planner.mjs';
import {pedagogies,autonomyOptions} from '../src/course-profile.mjs';
import {exportBrief,importPackage,ARTIFACT_FIELDS} from '../src/faculty-studio.mjs';

const clients=new Map([
 ['classroomos-claude','https://claude.ai/api/mcp/auth_callback'],
 ['classroomos-chatgpt','https://chatgpt.com/connector_platform_oauth_redirect']
]);
const scope='lesson.draft';
const random=()=>randomBytes(32).toString('base64url');
const formats=new Map([['mixed','Phones and laptops'],['paper','Paper or phone notes'],['python','Python lab']]);
function briefSettings({ids,section,date,duration,language,format,pedagogy,autonomy},scopeTopics){
 if(!Array.isArray(ids)||ids.length<1||ids.length>2||new Set(ids).size!==ids.length||
    ids.some(id=>!scopeTopics.some(t=>t.id===id))||!['A','B','C'].includes(section)||!validDate(date)||
    !Number.isInteger(duration)||duration<30||duration>120||!formats.has(format)||
    !['Python','C','C++','Java','JavaScript'].includes(language)||
    !pedagogies.some(([id])=>id===pedagogy)||!autonomyOptions.some(([id])=>id===autonomy))
    deny('Select one or two DSA topics and valid class settings.');
 const titles=ids.map(id=>scopeTopics.find(t=>t.id===id).title);
 const edited=ids.some((id,i)=>topics.find(t=>t.id===id)?.title!==titles[i]);
 return {ids,section,date,duration,language,format,pedagogy,autonomy,...(edited?{titles}:{})};
}
const itemKeys=['topicId',...ARTIFACT_FIELDS];
const tools=[
 {name:'get_lesson_brief',description:'Read the one DSA lesson shared by faculty. Use its schema to propose a lesson.',
  inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true,openWorldHint:false}},
 {name:'propose_lesson',description:'Submit one complete lesson for faculty review. Does not publish or modify a saved plan.',
  annotations:{readOnlyHint:false,destructiveHint:false,openWorldHint:false},
  inputSchema:{type:'object',additionalProperties:false,required:['schemaVersion','items'],properties:{
   schemaVersion:{type:'integer',enum:[1]},items:{type:'array',minItems:1,maxItems:2,items:{
    type:'object',additionalProperties:false,required:itemKeys,properties:Object.fromEntries(itemKeys.map(k=>[k,{type:'string',minLength:1,maxLength:4000}]))
   }}
  }}}
];
function invoke(link,params){
 const result=(text,isError=false)=>({content:[{type:'text',text}],isError});
 const args=params?.arguments??{};
 if(params?.name==='get_lesson_brief'&&typeof args==='object'&&!Array.isArray(args)&&!Object.keys(args).length){
  const s=link.settings;
  return result(exportBrief(s.ids,link.selected,{pedagogy:s.pedagogy,autonomy:s.autonomy,notes:''},course,s.language,s.duration,formats.get(s.format)));
 }
 if(params?.name!=='propose_lesson')return result('Unknown tool or invalid input.',true);
 if(link.proposal)return result('A proposal is already waiting for faculty review.',true);
 try{
  if(Object.keys(args).some(k=>!['items','schemaVersion'].includes(k))||
     !Array.isArray(args.items)||args.items.some(item=>Object.keys(item).some(k=>!itemKeys.includes(k))))
   throw Error('Unexpected fields.');
  link.proposal=importPackage(JSON.stringify(args),link.settings.ids,link.selected);
  return result('Proposal received. The faculty member must review and approve it in Session Studio.');
 }catch{return result('Invalid package. Use the exact brief schema, topic order and non-empty fields up to 4000 characters.',true);}
}
const versions=['2025-11-25','2025-06-18','2025-03-26'];
async function rpc(res,msg,link,db,actor,active){
 const planning=link.settings.mode==='planning';
 const {method,params,id}=msg;
 const fail=(code,message)=>json(res,200,{jsonrpc:'2.0',id:id??null,error:{code,message}});
 if(msg.jsonrpc!=='2.0'||typeof method!=='string'||(id!==undefined&&!['string','number'].includes(typeof id)))return fail(-32600,'Invalid Request');
 if(id===undefined){res.writeHead(202);res.end();return;}
 let result;
 switch(method){
  case 'initialize':
   result={protocolVersion:versions.includes(params?.protocolVersion)?params.protocolVersion:versions[0],
    capabilities:{tools:{}},serverInfo:{name:'classroomos-faculty',version:'0.1.0'}};break;
  case 'ping':result={};break;
  case 'tools/list':result={tools:planning?planningTools(tools[1].inputSchema):tools};break;
  case 'tools/call':result=planning?await planCall(db,actor,link,params?.name,params?.arguments??{},active,formats):invoke(link,params);break;
  default:return fail(-32601,'Method not found');
 }
 json(res,200,{jsonrpc:'2.0',id,result});
}

function validRequest(data,resource){
 return clients.has(data.client_id)&&clients.get(data.client_id)===data.redirect_uri&&
  data.response_type==='code'&&data.code_challenge_method==='S256'&&
  typeof data.code_challenge==='string'&&/^[A-Za-z0-9_-]{43}$/.test(data.code_challenge)&&
  typeof data.state==='string'&&data.state.length>0&&data.state.length<=2048&&
  (data.scope===undefined||data.scope===scope)&&(data.resource===undefined||data.resource===resource);
}
async function form(req){
 if(req.headers['content-type']?.split(';')[0]!=='application/x-www-form-urlencoded')deny('Use form encoding.',415);
 const chunks=[];let size=0;
 for await(const c of req){size+=c.length;if(size>8192)deny('Form too large.',413);chunks.push(c);}
 return Object.fromEntries(new URLSearchParams(Buffer.concat(chunks).toString()));
}
export function assistant(db,now=Date.now){
 const links=new Map();
 const sweep=()=>{for(const [key,l] of links)if(l.expires<=now())links.delete(key);};
 const revoke=id=>{
  const key=digest(id);
  clearTimeout(links.get(key)?.timer);
  links.delete(key);
 };
 const current=id=>{sweep();return links.get(digest(id));};
 async function faculty(req,res,path,id,origin){
  const resource=origin+'/mcp';
  let link=current(id);
  if(req.method==='POST'){
   const input=await body(req,8192);
   const actor=await db.identify(id);
   if(actor?.role!=='faculty')deny('Sign in as faculty.',403);
   link=current(id);
   if(path==='/api/assistant/authorize'){
    if(!link||link.id!==input.linkId||!validRequest(input,resource)||link.token)deny('Check the shared lesson and connection request.',400);
    const code=random();
    link.grant={code:digest(code),challenge:input.code_challenge,client:input.client_id,expires:now()+60000};
    const url=new URL(input.redirect_uri);
    url.search=new URLSearchParams({code,state:input.state,iss:origin});
    return json(res,200,{redirect:url.href});
   }
   if(input.action==='stop'){revoke(id);return json(res,200,{active:false});}
   if(!['share','plan'].includes(input.action))deny('Unknown action.');
   let selected,settings;
   if(input.action==='plan')settings=await planningSettings(db,actor,input);
   else{
    const {document}=await db.loadWorkspace(actor.name);
    const all=allTopics(courseFor(document??{},DSA_ID));
    settings=briefSettings(input,all);
    selected=all.filter(t=>settings.ids.includes(t.id));
   }
   if(current(id)!==link)deny('Connection changed. Try again.',409);
   if(links.size>=16&&!link)deny('Too many active lesson connections.',429);
   link={settings,selected,id:random(),expires:now()+1800000,session:id};
   revoke(id);
   const key=digest(id);
   link.timer=setTimeout(()=>{if(links.get(key)===link)links.delete(key);},1800000);
   link.timer.unref();
   links.set(key,link);
  }else if(req.method!=='GET'||path!=='/api/assistant')return json(res,405,{error:'Method unavailable.'});
  json(res,200,link?{active:true,linkId:link.id,settings:link.settings,expires:link.expires,
   connected:Boolean(link.token),saved:link.saved,proposal:link.proposal}:{active:false});
 }
 async function external(req,res,path,origin){
  sweep();
  const resource=origin+'/mcp';
  if(req.headers.origin&&req.headers.origin!==origin)return json(res,403,{error:'invalid_origin'});
  if(path==='/.well-known/oauth-protected-resource/mcp'||path==='/.well-known/oauth-protected-resource')
   return json(res,200,{resource,authorization_servers:[origin],scopes_supported:[scope]});
  if(path==='/.well-known/oauth-authorization-server')
   return json(res,200,{issuer:origin,authorization_endpoint:origin+'/authorize',token_endpoint:origin+'/oauth/token',
    registration_endpoint:origin+'/oauth/register',authorization_response_iss_parameter_supported:true,
    token_endpoint_auth_methods_supported:['none'],code_challenge_methods_supported:['S256'],
    scopes_supported:[scope],response_types_supported:['code'],grant_types_supported:['authorization_code']});
  if(path==='/mcp'){
   const bearer=req.headers.authorization?.match(/^Bearer ([A-Za-z0-9_-]{43})$/i)?.[1];
   const link=bearer&&[...links.values()].find(l=>l.token===digest(bearer));
   const actor=link&&await db.identify(link.session);
   if(!link||current(link.session)!==link||actor?.role!=='faculty'){
    res.setHeader('WWW-Authenticate','Bearer resource_metadata="'+origin+'/.well-known/oauth-protected-resource/mcp", scope="'+scope+'"');
    return json(res,401,{error:'invalid_token'});
   }
   if(req.method!=='POST'){res.setHeader('Allow','POST');return json(res,405,{error:'Use POST.'});}
   if(req.headers['mcp-protocol-version']&&!versions.includes(req.headers['mcp-protocol-version']))return json(res,400,{error:'Unsupported MCP version.'});
   const msg=await body(req,300000);
   if(current(link.session)!==link)return json(res,401,{error:'invalid_token'});
   return await rpc(res,msg,link,db,actor,()=>current(link.session)===link);
  }
  if(req.method!=='POST')return json(res,405,{error:'Use POST.'});
  if(path==='/oauth/register'){
   const data=await body(req,8192);
   const client=[...clients].find(([,uri])=>Array.isArray(data.redirect_uris)&&data.redirect_uris.length===1&&data.redirect_uris[0]===uri);
   if(!client||!['none',undefined].includes(data.token_endpoint_auth_method))return json(res,400,{error:'invalid_client_metadata'});
   return json(res,201,{client_id:client[0],redirect_uris:[client[1]],token_endpoint_auth_method:'none',grant_types:['authorization_code'],response_types:['code'],scope});
  }
  const data=await form(req);
  const link=[...links.values()].find(l=>l.grant?.code===digest(data.code??''));
  const grant=link?.grant;
  if(!grant||grant.expires<=now()||data.grant_type!=='authorization_code'||grant.client!==data.client_id||
    clients.get(grant.client)!==data.redirect_uri||(data.resource!==undefined&&data.resource!==resource)||
    !/^[A-Za-z0-9._~-]{43,128}$/.test(data.code_verifier??'')||
    createHash('sha256').update(data.code_verifier).digest('base64url')!==grant.challenge)
   return json(res,400,{error:'invalid_grant'});
  delete link.grant;
  const token=random();
  link.token=digest(token);
  return json(res,200,{access_token:token,token_type:'Bearer',scope,expires_in:Math.floor((link.expires-now())/1000)});
 }
 return {faculty,external,revoke};
}
