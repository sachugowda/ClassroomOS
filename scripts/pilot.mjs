import {serveSyllabus} from './syllabus-url.mjs';
import {assistant} from './assistant.mjs';
import {facultyAI} from './faculty-ai.mjs';
import {accounts} from './accounts.mjs';
import {json,body} from './live-api.mjs';
const cookie='classroomos_pilot';
export function pilot(db=accounts(),origin,ai=facultyAI(db)){
 const bridge=assistant(db);
 return async function handle(req,res,path){
  const id=req.headers.cookie?.split(/;\s*/).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1)??'';

  const setCookie=value=>res.setHeader('Set-Cookie',cookie+'='+value+'; Path=/; HttpOnly; SameSite=Strict; '+(origin?'Secure; ':'')+'Max-Age='+(value?28800:0));
  const api=path.startsWith('/api/');
  const redirect=destination=>{res.writeHead(303,{Location:destination,'Cache-Control':'no-store'});res.end();return true;};
  try{
   const site=origin??'http://'+req.headers.host;
   if(path==='/authorize'&&req.method==='GET')return false;
   if(['/mcp','/oauth/token','/oauth/register','/.well-known/oauth-authorization-server','/.well-known/oauth-protected-resource/mcp','/.well-known/oauth-protected-resource'].includes(path)){
    await bridge.external(req,res,path,site);return true;
   }
   if(req.method==='POST'&&req.headers.origin!==(origin??'http://'+req.headers.host)){
    json(res,403,{error:'Use the pilot sign-in page.'});return true;
   }
   if(path==='/api/login'&&req.method==='POST'){
    const input=await body(req);
    const result=await db.login(input.name,input.password);
    bridge.revoke(id);await db.logout(id);setCookie(result.id);json(res,200,{role:result.role});return true;
   }
   if(path==='/login'||path.startsWith('/src/'))return false;
   const user=await db.identify(id);
   if(!user){
    if(!api)return redirect('/login');
    json(res,401,{error:'Sign in to the pilot.'});return true;
   }
   if(path==='/api/logout'&&req.method==='POST'){
    bridge.revoke(id);await db.logout(id);setCookie('');json(res,200,{});return true;
   }
   req.actor=user;
   req.pilot=db;
   if(path==='/live'&&user.role==='student'&&new URL(req.url,'http://localhost').searchParams.get('role')==='faculty')return redirect('/live');
   if(path==='/live'||path.startsWith('/api/live/'))return false;
   if(user.role!=='faculty'){
    if(!api)return redirect('/live');
    json(res,403,{error:'Faculty access required.'});return true;
   }
   if(path==='/api/assistant'||path==='/api/assistant/authorize'){
    await bridge.faculty(req,res,path,id,site);return true;
   }
   if(path==='/api/faculty/syllabus'){
    if(req.method!=='POST'){json(res,405,{error:'Method unavailable.'});return true;}
    const input=await body(req,4096);
    await serveSyllabus(res,input.url);return true;
   }
   req.aiEnabled=ai.enabled;
   if(path==='/api/faculty/draft'){
    if(req.method!=='POST'){json(res,405,{error:'Method unavailable.'});return true;}
    const input=await body(req,4096);
    const actor=await db.identify(id);
    if(actor?.name!==user.name||actor.role!=='faculty'){json(res,401,{error:'Sign in again.'});return true;}
    json(res,200,await ai.generate(actor,input));return true;
   }
   if(path==='/api/workspace'){
    if(req.method==='GET')json(res,200,await db.loadWorkspace(user.name));
    else if(req.method==='POST'){
     const input=await body(req,4*1024*1024);
     const current=await db.identify(id);
     if(current?.role!=='faculty'||current.name!==user.name)json(res,401,{error:'Sign in again.'});
     else json(res,200,await db.saveWorkspace(user.name,input));
    }else json(res,405,{error:'Method unavailable.'});
    return true;
   }
   if(path==='/api/recap'){
    if(req.method!=='GET'){json(res,405,{error:'Use GET.'});return true;}
    const params=new URL(req.url,site).searchParams,section=params.get('section');
    if(!['A','B','C'].includes(section)){json(res,400,{error:'Choose a DSA section.'});return true;}
    const rooms=await db.recapRooms(section);
    const room=params.get('room')??rooms[0]?.room;
    if(room!==undefined&&!rooms.some(r=>r.room===room)){json(res,404,{error:'No reports for this room in this section.'});return true;}
    const students=(await db.roster()).filter(s=>s.section===section).map(s=>s.name);
    const reports=room?await db.recapRows(section,room):[];
    json(res,200,{section,rooms,room:room??null,students,reports});return true;
   }
   if(path==='/api/roster'&&req.method==='GET'){
    json(res,200,{students:await db.roster(),reports:await db.history()});return true;
   }
   if(path==='/api/roster'&&req.method==='POST'){
    const input=await body(req);
    if(!await db.identify(id)){json(res,401,{error:'Sign in again.'});return true;}
    json(res,201,await db.create(input.name,'student',input.section));return true;
   }
   return false;
  }catch(e){json(res,e.status??500,{error:e.status?e.message:'Account operation failed.'});return true;}
 };
}
