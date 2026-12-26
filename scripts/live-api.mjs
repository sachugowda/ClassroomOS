import {createLiveRooms} from './live-room.mjs';
const rooms=createLiveRooms();
export function json(res,status,body){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(body));}
export async function body(req,limit=256*1024){
 if(req.headers['content-type']?.split(';')[0]!=='application/json')throw Object.assign(new Error('Use JSON.'),{status:415});
 let size=0;const chunks=[];
 for await(const chunk of req){size+=chunk.length;if(size>limit)throw Object.assign(new Error('Request too large.'),{status:413});chunks.push(chunk);}
 try{const b=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!b||typeof b!=='object'||Array.isArray(b))throw Error();return b;}catch{throw Object.assign(new Error('Invalid JSON.'),{status:400});}
}
export async function liveApi(req,res,path){
 try{
  const key=req.headers.authorization?.startsWith('Bearer ')?req.headers.authorization.slice(7):'';
  if(path==='/api/live/state'&&req.method==='GET'){
   if(req.actor)rooms.authorize(key,req.actor);
   return json(res,200,rooms.snapshot(key));
  }
  if(req.method!=='POST')return json(res,405,{error:'Method unavailable.'});
  if(!['/api/live/create','/api/live/join','/api/live/control','/api/live/progress'].includes(path))return json(res,404,{error:'Unknown endpoint.'});
  const b=await body(req);
  if(path==='/api/live/create')return json(res,201,rooms.create(b.contract,req.actor));
  if(path==='/api/live/join')return json(res,201,rooms.join(b.code,req.actor));
  if(req.actor)rooms.authorize(key,req.actor);
  if(path==='/api/live/control')return json(res,200,rooms.control(key,b.action,b.revision));
  if(path==='/api/live/progress'){
   const result=await rooms.progress(key,b.status,b.revision,b.index,req.pilot?.record);
   return json(res,200,result);
  }
 }catch(err){if(!res.headersSent)json(res,err.status??400,{error:err.status?err.message:'Invalid classroom request.'});}
}
