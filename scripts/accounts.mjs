import {DatabaseSync} from 'node:sqlite';
import {workspaceStore} from './workspace.mjs';
import {identity,digest,deny} from './identity.mjs';
import {mkdirSync} from 'node:fs';
import {dirname,resolve} from 'node:path';

export const dbPath=()=>process.env.CLASSROOM_DB||resolve('data/private/pilot.sqlite');
export function accounts(path=dbPath(),now=Date.now){
 if(path!==':memory:')mkdirSync(dirname(path),{recursive:true,mode:0o700});
 const db=new DatabaseSync(path);
 db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE IF NOT EXISTS users(
   name TEXT PRIMARY KEY, role TEXT NOT NULL CHECK(role IN ('faculty','student')),
   salt TEXT NOT NULL, verifier BLOB NOT NULL);
 CREATE UNIQUE INDEX IF NOT EXISTS single_faculty ON users(role) WHERE role='faculty';
 CREATE TABLE IF NOT EXISTS ai_quota(
   owner TEXT PRIMARY KEY REFERENCES users(name), used INTEGER NOT NULL CHECK(used>0));
 CREATE TABLE IF NOT EXISTS workspaces(
   owner TEXT PRIMARY KEY REFERENCES users(name), revision INTEGER NOT NULL, document TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS roster(
   name TEXT PRIMARY KEY REFERENCES users(name), section TEXT NOT NULL CHECK(section IN ('A','B','C')));
 CREATE TABLE IF NOT EXISTS sessions(
   id TEXT PRIMARY KEY, name TEXT NOT NULL REFERENCES users(name), expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS reports(
   room TEXT, day TEXT, section TEXT, step INTEGER, topic TEXT, name TEXT REFERENCES users(name),
   status TEXT, updated INTEGER, PRIMARY KEY(room,step,name));`);
 const sql=query=>db.prepare(query);
 function insert(name,role,section,salt,hash){
  db.exec('BEGIN IMMEDIATE');
  try{
   if(sql('SELECT 1 FROM users WHERE name=? OR (role=? AND role=?)').get(name,role,'faculty'))deny('Account already exists.',409);
   sql('INSERT INTO users VALUES(?,?,?,?)').run(name,role,salt,hash);
   if(role==='student')sql('INSERT INTO roster VALUES(?,?)').run(name,section);
   db.exec('COMMIT');

  }catch(e){db.exec('ROLLBACK');throw e;}
 }
 const {create,login}=identity({
  insert,
  find:name=>sql('SELECT * FROM users WHERE name=?').get(name),
  session(id,name,time){
   sql('DELETE FROM sessions WHERE expires<=?').run(time);
   sql('INSERT INTO sessions VALUES(?,?,?)').run(id,name,time+28800000);
  }
 },now);
 function identify(id){
  return sql('SELECT u.name,u.role,r.section FROM sessions s JOIN users u USING(name) LEFT JOIN roster r USING(name) WHERE s.id=? AND s.expires>?').get(digest(id),now());
 }
 function record(room,s){
  sql(`INSERT INTO reports VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(room,step,name)
       DO UPDATE SET status=excluded.status,updated=excluded.updated`).run(room,s.date,s.section,s.index,s.current.title,s.label,s.progress,now());
 }
 const workspaces=workspaceStore(owner=>{
  const row=sql('SELECT revision,document FROM workspaces WHERE owner=?').get(owner);
  return row&&{revision:row.revision,document:JSON.parse(row.document)};
 },(owner,revision,document)=>revision===0
  ?sql('INSERT INTO workspaces VALUES(?,1,?) ON CONFLICT DO NOTHING RETURNING revision').get(owner,document)
  :sql('UPDATE workspaces SET document=?,revision=revision+1 WHERE owner=? AND revision=? RETURNING revision').get(document,owner,revision));
 const reserveAI=(name,limit)=>Boolean(sql(`INSERT INTO ai_quota VALUES(?,1)
  ON CONFLICT(owner) DO UPDATE SET used=used+1 WHERE used<? RETURNING used`).get(name,limit));
 return {reserveAI,...workspaces,create,login,identify,record,logout:id=>sql('DELETE FROM sessions WHERE id=?').run(digest(id)),
  roster:()=>sql('SELECT name,section FROM roster ORDER BY section,name').all(),
  recapRooms:section=>sql('SELECT room,day FROM reports WHERE section=? GROUP BY room,day ORDER BY MAX(updated) DESC,room').all(section),
  recapRows:(section,room)=>sql('SELECT step,topic,name,status FROM reports WHERE section=? AND room=? ORDER BY step,name').all(section,room),
  history:()=>sql('SELECT day,section,step,topic,name,status,updated FROM reports ORDER BY updated DESC LIMIT 100').all(),
  close:()=>db.close()};
}
