import {DatabaseSync} from 'node:sqlite';
import {randomBytes,scrypt,timingSafeEqual,createHash} from 'node:crypto';
import {promisify} from 'node:util';
import {mkdirSync} from 'node:fs';
import {dirname,resolve} from 'node:path';

const derive=promisify(scrypt);
const secret=()=>randomBytes(24).toString('base64url');
const digest=value=>createHash('sha256').update(value).digest('hex');
const deny=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
export const dbPath=()=>process.env.CLASSROOM_DB||resolve('data/private/pilot.sqlite');
export function accounts(path=dbPath(),now=Date.now){
 if(path!==':memory:')mkdirSync(dirname(path),{recursive:true,mode:0o700});
 const db=new DatabaseSync(path);
 db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE IF NOT EXISTS users(
   name TEXT PRIMARY KEY, role TEXT NOT NULL CHECK(role IN ('faculty','student')),
   salt TEXT NOT NULL, verifier BLOB NOT NULL);
 CREATE UNIQUE INDEX IF NOT EXISTS single_faculty ON users(role) WHERE role='faculty';
 CREATE TABLE IF NOT EXISTS roster(
   name TEXT PRIMARY KEY REFERENCES users(name), section TEXT NOT NULL CHECK(section IN ('A','B','C')));
 CREATE TABLE IF NOT EXISTS sessions(
   id TEXT PRIMARY KEY, name TEXT NOT NULL REFERENCES users(name), expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS reports(
   room TEXT, day TEXT, section TEXT, step INTEGER, topic TEXT, name TEXT REFERENCES users(name),
   status TEXT, updated INTEGER, PRIMARY KEY(room,step,name));`);
 const sql=query=>db.prepare(query);
 async function create(name,role,section){
  if(typeof name!=='string'||!(/^[a-z][a-z0-9_-]{2,31}$/.test(name)))deny('Use 3–32 lowercase letters, digits, underscores or hyphens. Start with a letter.');
  if(role==='student'&&!['A','B','C'].includes(section))deny('Choose a section.');
  const password=secret(),salt=secret(),hash=await derive(password,salt,64);
  db.exec('BEGIN IMMEDIATE');
  try{
   if(sql('SELECT 1 FROM users WHERE name=? OR (role=? AND role=?)').get(name,role,'faculty'))deny('Account already exists.',409);
   sql('INSERT INTO users VALUES(?,?,?,?)').run(name,role,salt,hash);
   if(role==='student')sql('INSERT INTO roster VALUES(?,?)').run(name,section);
   db.exec('COMMIT');
   return {name,password,section};
  }catch(e){db.exec('ROLLBACK');throw e;}
 }
 let attempts=0,reset=0;
 async function login(name,password){
  if(now()>=reset){attempts=0;reset=now()+60000;}
  if(++attempts>60)deny('Too many sign-in attempts. Retry in a minute.',429);
  if(typeof name!=='string'||typeof password!=='string'||name.length>32||password.length>128)deny('Invalid sign-in.',401);
  const user=sql('SELECT * FROM users WHERE name=?').get(name);
  const hash=await derive(password,user?.salt??secret(),64);
  if(!user||!timingSafeEqual(hash,user.verifier))deny('Invalid sign-in.',401);
  const id=secret();
  sql('DELETE FROM sessions WHERE expires<=?').run(now());
  sql('INSERT INTO sessions VALUES(?,?,?)').run(digest(id),name,now()+28800000);
  return {id,role:user.role};
 }
 function identify(id){
  return sql('SELECT u.name,u.role,r.section FROM sessions s JOIN users u USING(name) LEFT JOIN roster r USING(name) WHERE s.id=? AND s.expires>?').get(digest(id),now());
 }
 function record(room,s){
  sql(`INSERT INTO reports VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(room,step,name)
       DO UPDATE SET status=excluded.status,updated=excluded.updated`).run(room,s.date,s.section,s.index,s.current.title,s.label,s.progress,now());
 }
 return {create,login,identify,record,logout:id=>sql('DELETE FROM sessions WHERE id=?').run(digest(id)),
  roster:()=>sql('SELECT name,section FROM roster ORDER BY section,name').all(),
  history:()=>sql('SELECT day,section,step,topic,name,status,updated FROM reports ORDER BY updated DESC LIMIT 100').all(),
  close:()=>db.close()};
}
