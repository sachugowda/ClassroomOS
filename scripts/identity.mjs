import {randomBytes,scrypt,timingSafeEqual,createHash} from 'node:crypto';
import {promisify} from 'node:util';

const derive=promisify(scrypt);
const secret=()=>randomBytes(24).toString('base64url');
export const digest=value=>createHash('sha256').update(value).digest('hex');
export const deny=(message,status=400)=>{throw Object.assign(new Error(message),{status});};

export function identity(store,now=Date.now){
 let attempts=0,reset=0;
 const byName=new Map();
 async function create(name,role,section){
  if(typeof name!=='string'||!(/^[a-z][a-z0-9_-]{2,31}$/.test(name)))deny('Use 3–32 lowercase letters, digits, underscores or hyphens. Start with a letter.');
  if(!['student','faculty'].includes(role))deny('Invalid role.');
  if(role==='student'&&!['A','B','C'].includes(section))deny('Choose a section.');
  const password=secret(),salt=secret(),hash=await derive(password,salt,64);
  await store.insert(name,role,section,salt,hash);
  return {name,password,section};
 }
 async function login(name,password){
  if(now()>=reset){attempts=0;reset=now()+60000;byName.clear();}
  if(++attempts>180)deny('Too many sign-in attempts. Retry in a minute.',429);
  if(typeof name!=='string'||typeof password!=='string'||name.length>32||password.length>128)deny('Invalid sign-in.',401);
  const count=(byName.get(name)??0)+1;
  byName.set(name,count);
  if(count>6)deny('Too many sign-in attempts. Retry in a minute.',429);
  const user=await store.find(name);
  const hash=await derive(password,user?.salt??secret(),64);
  if(!user||!timingSafeEqual(hash,user.verifier))deny('Invalid sign-in.',401);
  const id=secret();
  await store.session(digest(id),name,now());
  return {id,role:user.role};
 }
 return {create,login};
}
