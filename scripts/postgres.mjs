import {workspaceStore} from './workspace.mjs';
import {identity,digest,deny} from './identity.mjs';

export function connection(env=process.env,cloud=false){
 const url=new URL(env.CLASSROOM_DATABASE_URL);
 if(!['postgres:','postgresql:'].includes(url.protocol)||url.search||url.hash||!url.hostname)
  throw Error('Use a plain PostgreSQL URL without parameters.');
 const local=['localhost','127.0.0.1'].includes(url.hostname);
 if(cloud&&local)throw Error('Cloud mode needs a remote database.');
 return {host:url.hostname,port:Number(url.port||5432),database:decodeURIComponent(url.pathname.slice(1)),
  user:decodeURIComponent(url.username),password:decodeURIComponent(url.password),
  ssl:local?false:{rejectUnauthorized:true,...(env.CLASSROOM_CA?{ca:env.CLASSROOM_CA.replaceAll('\\n','\n')}:{})},
  connectionTimeoutMillis:5000,statement_timeout:5000,max:8};
}

export async function postgres(options){
 const {default:pg}=await import('pg');
 const pool=new pg.Pool(options);
 pool.on('error',()=>console.error('Idle database connection lost.'));
 const query=(sql,args)=>pool.query(sql,args);
 try{await query('SELECT name FROM classroom_private.users LIMIT 0');}
 catch{await pool.end();throw Error('Database unavailable. Check the connection and pilot migration.');}
 const auth=identity({
  async insert(name,role,section,salt,hash){
   try{await query('INSERT INTO classroom_private.users(name,role,section,salt,verifier) VALUES($1,$2,$3,$4,$5)',[name,role,section,salt,hash]);}
   catch(e){if(e.code==='23505')deny('Account already exists.',409);throw e;}
  },
  find:async name=>(await query('SELECT role,salt,verifier FROM classroom_private.users WHERE name=$1',[name])).rows[0],
  async session(id,name,time){
   await query('DELETE FROM classroom_private.sessions WHERE expires<=$1',[time]);
   await query('INSERT INTO classroom_private.sessions VALUES($1,$2,$3)',[id,name,time+28800000]);
  }
 });
 const workspaces=workspaceStore(
  async owner=>(await query('SELECT revision,document FROM classroom_private.workspaces WHERE owner=$1',[owner])).rows[0],
  async(owner,revision,document)=>(await (revision===0
    ?query('INSERT INTO classroom_private.workspaces VALUES($1,1,$2) ON CONFLICT DO NOTHING RETURNING revision',[owner,document])
    :query('UPDATE classroom_private.workspaces SET document=$2,revision=revision+1 WHERE owner=$1 AND revision=$3 RETURNING revision',[owner,document,revision]))).rows[0]);
 return {...auth,...workspaces,
  reserveAI:async(name,limit)=>Boolean((await query(`INSERT INTO classroom_private.ai_quota AS q VALUES($1,1)
   ON CONFLICT(owner) DO UPDATE SET used=q.used+1 WHERE q.used<$2 RETURNING used`,[name,limit])).rowCount),
  identify:async id=>id?(await query('SELECT u.name,u.role,u.section FROM classroom_private.sessions s JOIN classroom_private.users u USING(name) WHERE s.id=$1 AND s.expires>$2',[digest(id),Date.now()])).rows[0]:undefined,
  logout:id=>query('DELETE FROM classroom_private.sessions WHERE id=$1',[digest(id)]),
  roster:async()=>(await query("SELECT name,section FROM classroom_private.users WHERE role='student' ORDER BY section,name")).rows,
  recapRooms:async section=>(await query('SELECT room,day FROM classroom_private.reports WHERE section=$1 GROUP BY room,day ORDER BY MAX(updated) DESC,room',[section])).rows,
  recapRows:async(section,room)=>(await query('SELECT step,topic,name,status FROM classroom_private.reports WHERE section=$1 AND room=$2 ORDER BY step,name',[section,room])).rows,
  history:async()=>(await query('SELECT day,section,step,topic,name,status,updated::float8 AS updated FROM classroom_private.reports ORDER BY updated DESC LIMIT 100')).rows,
  record:(room,s)=>query(`INSERT INTO classroom_private.reports VALUES($1,$2,$3,$4,$5,$6,$7,$8)
    ON CONFLICT(room,step,name) DO UPDATE SET status=excluded.status,updated=excluded.updated`,
    [room,s.date,s.section,s.index,s.current.title,s.label,s.progress,Date.now()]),
  close:()=>pool.end()
 };
}

export function cloudOrigin(value){
 const url=new URL(value);
 if(url.protocol!=='https:'||url.origin!==value)throw Error('Expected an exact HTTPS origin.');
 return url;
}
