import {randomBytes} from 'node:crypto';
import {validateActivityIds,activityTopic} from '../src/activities.mjs';
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
const string=(v,max)=>{if(typeof v!=='string'||v.length>max)fail('Invalid lesson text.');return v;};
const token=()=>randomBytes(24).toString('hex');
const code=()=>randomBytes(5).toString('hex').toUpperCase();
const stage=(kind,title,content,tools=[])=>({kind,title,content,tools});
export function buildLiveStages(contract){
 if(contract?.schemaVersion!==2||!Array.isArray(contract.topicIds)||contract.topicIds.length<1||contract.topicIds.length>8||new Set(contract.topicIds).size!==contract.topicIds.length||!Array.isArray(contract.lessonItems)||contract.lessonItems.length!==contract.topicIds.length)fail('An approved topic-level lesson package is required.');
 const ids=contract.topicIds.map(v=>string(v,150));
 const activities=validateActivityIds(contract.activityIds,ids);
 const stages=[], exitStages=[];
 if(!Array.isArray(contract.materials)||contract.materials.length>100)fail('Invalid lesson resources.');
 const resources=contract.materials.map(v=>string(v,1000)).join('\n');
 ids.forEach((id,i)=>{
  const item=contract.lessonItems[i];if(item?.topicId!==id)fail('Lesson topic order does not match approved scope.');
  const title=string(item.title,200);
  const objective=string(item.objective,4000),slides=string(item.slides,4000),example=string(item.example,4000),activity=string(item.activity,4000),assignment=string(item.assignment,4000),exitTicket=string(item.exitTicket,4000);
  stages.push(stage('explain',title,[['Objective',objective],['Concept notes',slides],['Example',example],...(i===0&&resources?[['Faculty resources',resources]]:[])]));
  stages.push(stage('practice',title,[...(resources?[['Resources',resources]]:[]),['Activity',activity],['Practice',assignment]],activities.filter(a=>activityTopic(a,ids)===id)));
  // The exit ticket is not released until its independent stage.
  exitStages.push(stage('independent',title,[['Independent check',exitTicket]]));
 });
 return [...stages,...exitStages];
}
const statuses=['working','help','finished'];
export function createLiveRooms({now=Date.now,maxRooms=16,ttlMs=4*60*60*1000,maxStudents=120}={}){
 const rooms=new Map(),credentials=new Map();
 function sweep(){for(const [id,r] of rooms)if(now()-r.created>=ttlMs){rooms.delete(id);credentials.delete(r.host);for(const t of r.students.keys())credentials.delete(t);}}
 function auth(key,role){sweep();const c=credentials.get(key);if(!c||role&&c.role!==role)fail('Session access expired or unavailable.',401);return {r:rooms.get(c.id),c};}
 function create(contract,actor){
  if(actor&&(actor.role!=='faculty'||contract?.courseId!=='cse-2004'||!['A','B','C'].includes(contract.sectionId)))fail('Faculty DSA access required.',403);
  sweep();if(rooms.size>=maxRooms)fail('Local room limit reached; restart the demo or wait for expiration.',429);
  const stages=buildLiveStages(contract),course=string(contract.courseId,150),section=string(contract.sectionId,30),date=string(contract.date,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!course||!section)fail('Invalid course context.');
  let id=code();while(rooms.has(id))id=code();const host=token();
  const r={id,host,course,section,date,stages,index:-1,status:'waiting',revision:0,created:now(),students:new Map()};
  rooms.set(id,r);credentials.set(host,{id,role:'faculty',name:actor?.name});return {token:host,code:id};
 }
 function join(joinCode,actor){
  sweep();if(typeof joinCode!=='string'||!/^[0-9A-F]{10}$/.test(joinCode))fail('Enter a valid room code.',404);
  const r=rooms.get(joinCode);if(!r||r.status==='ended')fail('Room is unavailable.',404);
  if(actor){
   if(actor.role!=='student'||actor.section!==r.section)fail('This room is outside your enrolment.',403);
   for(const [key,s] of r.students)if(s.name===actor.name)return {token:key,label:s.label};
  }
  if(r.students.size>=maxStudents)fail('This room is full.',429);
  const key=token(),label=actor?.name??'Learner '+String(r.students.size+1).padStart(2,'0');
  r.students.set(key,{label,name:actor?.name,progress:new Map()});credentials.set(key,{id:r.id,role:'student',name:actor?.name});return {token:key,label};
 }
 function snapshot(key){
  const {r,c}=auth(key);const current=r.index>=0?r.stages[r.index]:null;
  const common={role:c.role,course:r.course,section:r.section,date:r.date,status:r.status,revision:r.revision,index:r.index,total:r.stages.length};
  if(c.role==='faculty'){
   const students=[...r.students.values()].map(s=>({label:s.label,status:s.progress.get(r.index)??'not-reported'}));
   const reports=r.stages.map((s,i)=>({kind:s.kind,title:s.title,finished:[...r.students.values()].filter(v=>v.progress.get(i)==='finished').length}));
   return {...common,code:r.id,current,next:r.stages[r.index+1]?{kind:r.stages[r.index+1].kind,title:r.stages[r.index+1].title}:null,students,reports};
  }
  const s=r.students.get(key);
  return {...common,label:s.label,current:['active','paused'].includes(r.status)?current:null,progress:s.progress.get(r.index)??'not-reported'};
 }
 function control(key,action,revision){
  const {r}=auth(key,'faculty');if(revision!==r.revision)fail('Room changed. Refresh and try again.',409);
  if(action==='start'&&r.status==='waiting'){r.status='active';r.index=0;}
  else if(action==='pause'&&r.status==='active')r.status='paused';
  else if(action==='resume'&&r.status==='paused')r.status='active';
  else if(action==='advance'&&r.status==='active'&&r.index<r.stages.length-1)r.index++;
  else if(action==='end'&&['waiting','active','paused'].includes(r.status))r.status='ended';
  else fail('That classroom action is not available.',409);
  r.revision++;return snapshot(key);
 }
 function progress(key,status,revision,index,save){
  const {r}=auth(key,'student');
  if(r.status!=='active'||revision!==r.revision||index!==r.index||!['practice','independent'].includes(r.stages[r.index]?.kind))fail('This activity is not accepting reports. Refresh and try again.',409);
  if(!statuses.includes(status))fail('Choose a supported progress report.');
  const student=r.students.get(key);
  if(student.saving)fail('Previous report still saving. Please retry.',409);
  const saved=save?.(r.id,{date:r.date,section:r.section,index,current:r.stages[index],label:student.label,progress:status});
  const commit=()=>{student.progress.set(index,status);return snapshot(key);};
  if(!saved?.then)return commit();
  student.saving=true;
  return saved.then(commit,()=>fail('Report could not be saved. Retry.',503))
   .finally(()=>{student.saving=false;});
 }
 function authorize(key,actor){
  const {r,c}=auth(key);
  if(c.name!==actor.name||c.role!==actor.role||(c.role==='student'&&actor.section!==r.section))fail('Room access unavailable.',401);
  return r.id;
 }
 return {create,join,snapshot,control,progress,authorize};
}
