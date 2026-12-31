import {course} from './curriculum.mjs';

// The fourth element in a topic tuple is true only for supplementary topics.
export const requiredModules=modules=>modules.map(({id,name,topics})=>({
 id,name,topics:topics.filter(t=>!t[3]).map(t=>t.slice(0,3))
})).filter(m=>m.topics.length);

export function validateOutline(outline,base=course.modules){
 const fail=msg=>{throw Error(msg);};
 if(!outline||!Array.isArray(outline.modules)||typeof outline.frozen!=='boolean')fail('Invalid syllabus.');
 const ids=new Set(),names=new Set(),allowed=new Set(base.flatMap(m=>m.topics.map(t=>t[0])));
 let count=0,required=0;
 const text=(s,n)=>typeof s==='string'&&s.trim()===s&&s.length>0&&s.length<=n;
 for(const m of outline.modules){
  if(!m||!text(m.name,100)||names.has(m.name.toLowerCase()))fail('Give every module a unique name.');
  if(typeof m.id!=='string'||!/^m[0-9]+$|^module-[a-f0-9-]{36}$/.test(m.id)||ids.has(m.id))fail('Invalid module identifier.');
  ids.add(m.id);names.add(m.name.toLowerCase());
  if(!Array.isArray(m.topics)||!m.topics.length)fail('Add a topic to '+m.name+' or remove the empty module.');
  const titles=new Set();
  for(const row of m.topics){
   if(!Array.isArray(row)||![3,4].includes(row.length)||row.length===4&&typeof row[3]!=='boolean')fail('Invalid topic.');
   const [id,title,minutes,optional]=row;
   if(typeof id!=='string'||ids.has(id)||(!allowed.has(id)&&!/^extra-[a-f0-9-]{36}$/.test(id)))fail('Invalid topic identifier.');
   if(!text(title,200)||titles.has(title.toLowerCase()))fail('Give each topic in '+m.name+' a distinct title.');
   if(!Number.isInteger(minutes)||minutes<5||minutes>240)fail('Use 5–240 minutes per topic.');
   titles.add(title.toLowerCase());ids.add(id);count++;if(!optional)required++;
  }
 }
 if(!required||count>200)fail('Keep at least one required topic and at most 200 topics.');
 return outline;
}

export function usedTopics(groups){
 const ids=new Set();
 for(const [key,s] of Object.entries(groups)){
  if(!/^[A-Z]$/.test(key))continue;
  for(const p of Object.values(s.plans))for(const id of p.topicIds)ids.add(id);
  for(const id of Object.keys(s.coverage))ids.add(id);
 }
 return ids;
}

export function protectOutline(before,after,groups){
 if(before.frozen&&(!after.frozen||JSON.stringify(requiredModules(before.modules))!==JSON.stringify(requiredModules(after.modules))))
  throw Error('The required syllabus is frozen. Add optional topics instead.');
 const titles=new Map(after.modules.flatMap(m=>m.topics.map(t=>[t[0],t[1]])));
 const used=usedTopics(groups);
 for(const m of before.modules)for(const [id,title] of m.topics){
  if(used.has(id)&&titles.get(id)!==title)throw Error('Keep “'+title+'”. A lesson or coverage record uses this topic.');
 }
}
