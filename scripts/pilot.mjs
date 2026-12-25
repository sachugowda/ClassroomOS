import {accounts} from './accounts.mjs';
import {json,body} from './live-api.mjs';
const cookie='classroomos_pilot';
export function pilot(){
 const db=accounts();
 return async function handle(req,res,path){
  const id=req.headers.cookie?.split(/;\s*/).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1)??'';
  const user=db.identify(id);
  const setCookie=value=>res.setHeader('Set-Cookie',cookie+'='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+(value?28800:0));
  const api=path.startsWith('/api/');
  const redirect=destination=>{res.writeHead(303,{Location:destination,'Cache-Control':'no-store'});res.end();return true;};
  try{
   if(req.method==='POST'&&req.headers.origin!=='http://'+req.headers.host){
    json(res,403,{error:'Use the local pilot page.'});return true;
   }
   if(path==='/api/login'&&req.method==='POST'){
    const input=await body(req);
    const result=await db.login(input.name,input.password);
    db.logout(id);setCookie(result.id);json(res,200,{role:result.role});return true;
   }
   if(path==='/login'||path.startsWith('/src/'))return false;
   if(!user){
    if(!api)return redirect('/login');
    json(res,401,{error:'Sign in to the pilot.'});return true;
   }
   if(path==='/api/logout'&&req.method==='POST'){
    db.logout(id);setCookie('');json(res,200,{});return true;
   }
   req.actor=user;
   req.pilot=db;
   if(path==='/live'||path.startsWith('/api/live/'))return false;
   if(user.role!=='faculty'){
    if(!api)return redirect('/live');
    json(res,403,{error:'Faculty access required.'});return true;
   }
   if(path==='/api/roster'&&req.method==='GET'){
    json(res,200,{students:db.roster(),reports:db.history()});return true;
   }
   if(path==='/api/roster'&&req.method==='POST'){
    const input=await body(req);
    if(!db.identify(id)){json(res,401,{error:'Sign in again.'});return true;}
    json(res,201,await db.create(input.name,'student',input.section));return true;
   }
   return false;
  }catch(e){json(res,e.status??500,{error:e.status?e.message:'Account operation failed.'});return true;}
 };
}
