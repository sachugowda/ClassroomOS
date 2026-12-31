import {timeRange} from '../src/clock.mjs';
import {validateOutline,protectOutline} from '../src/syllabus.mjs';
import {baseCourse,sectionsFor} from '../src/course-profile.mjs';
import {codes,activeKeys} from '../src/sections.mjs';
import {validDate,saveDraft} from '../src/planner.mjs';
import {validateProfile,allTopics,DSA_ID,courseFor} from '../src/course-profile.mjs';
import {deny} from './identity.mjs';

const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const strings=v=>Array.isArray(v)&&v.every(x=>typeof x==='string');
function check(ok){if(!ok)throw Error('Invalid workspace');}
function checkSections(sections,scope){
 const active=activeKeys(sections);
 if(sections.sectionCount!==undefined)check(sections.sectionCount===active.length);
 if(sections.sectionLabels!==undefined)check(strings(sections.sectionLabels)&&sections.sectionLabels.length<=active.length&&sections.sectionLabels.every(x=>x.length<=35));
 if(sections.semester!==undefined)check(typeof sections.semester==='string'&&sections.semester.length<=60);
 if(sections.expectedSize!=null)check(Number.isInteger(sections.expectedSize)&&sections.expectedSize>0&&sections.expectedSize<=9999);
 for(const key of codes.filter((k,i)=>i<3||active.includes(k)||Object.hasOwn(sections,k))){
  const s=sections[key];
  if(!active.includes(key))check(!s.dates.length);
  check(strings(s.dates)&&s.dates.every(validDate)&&strings(s.cancelled)&&s.cancelled.every(d=>s.dates.includes(d)));
  check(object(s.coverage)&&object(s.plans)&&strings(s.materials)&&typeof s.language==='string');
  check(Object.values(s.coverage).every(v=>['pending','partial','complete'].includes(v)));
  check(Number.isInteger(s.duration)&&s.duration>=30&&s.duration<=120);
  if(s.timetable!==undefined){
   const t=s.timetable;
   if(t.slots!==undefined){
    check(object(t.slots));
    for(const [day,slot] of Object.entries(t.slots))check(/^[0-6]$/.test(day)&&t.days.includes(Number(day))&&object(slot)&&timeRange(slot.start,slot.end));
   }
   check(object(t)&&[t.start,t.end].every(day=>day===''||validDate(day)));
   check(strings(t.excluded)&&t.excluded.every(validDate)&&Array.isArray(t.days)&&t.days.every(i=>Number.isInteger(i)&&i>=0&&i<=6));
   check(typeof t.time==='string'&&(!t.time||/^([01]\d|2[0-3]):[0-5]\d$/.test(t.time)));
  }
  const dates=new Set(s.dates);
  if(s.exceptions!==undefined){
   check(object(s.exceptions));
   for(const [date,slot] of Object.entries(s.exceptions))check(dates.has(date)&&object(slot)&&timeRange(slot.start,slot.end));
  }
  for(const [date,p] of Object.entries(s.plans)){
   check(dates.has(date)&&date===p.date&&['approved','draft','completed'].includes(p.state));
   check(strings(p.materials)&&object(p.rules)&&p.phases.length>0&&p.phases.every(x=>typeof x.name==='string'));
   // Validate even historical plans without attempting an actual approval.
   saveDraft({...s,dates:[date],cancelled:[],plans:{}},p,scope);
  }
 }
}
export function validateWorkspace(input){
 try{
  const {revision,document:d}=input;
  check(Number.isSafeInteger(revision)&&revision>=0&&revision<2147483647&&object(d));
  if(d.onboarding!==undefined){
   const o=d.onboarding;
   check(object(o)&&Number.isInteger(o.step)&&o.step>=1&&o.step<=5);
   check(Object.entries(o).every(([k,v])=>k==='step'||typeof v==='boolean'||typeof v==='string'&&v.length<=50000));
  }
  if(d.dsaProfile)validateProfile(d.dsaProfile);
  if(d.outline!==undefined)validateOutline(d.outline);
  checkSections(d,allTopics(courseFor(d,DSA_ID)));
  const courses=d.customCourses??{};
  check(object(courses)&&(!d.activeCourse||d.activeCourse===DSA_ID||Object.hasOwn(courses,d.activeCourse)));
  for(const [id,record] of Object.entries(courses)){
   check(/^[a-z0-9-]{1,30}$/.test(id)&&id===record.id&&id!==DSA_ID);
   validateProfile(record.profile);
   const {source,code,title}=record.course;
   check(typeof title==='string'&&typeof code==='string'&&code.toLowerCase().replace(/ +/g,'-')===id);
   if(source){
    const link=new URL(source);
    check(link.protocol==='https:'&&!link.username&&!link.password);
   }
   const scope=allTopics(record.course);
   check(scope.length&&scope.every(t=>/^custom-topic-\d+$/.test(t.id)&&typeof t.title==='string'&&Number.isInteger(t.minutes)));
   if(record.sections.outline!==undefined)validateOutline(record.sections.outline,record.course.modules);
   checkSections(record.sections,allTopics(courseFor(d,id)));
  }
 }catch{deny('Invalid planning data. Your saved workspace was not replaced.',422);}
}

export function workspaceStore(read,write){
 return {
  async loadWorkspace(owner){
   const row=await read(owner);
   return row??{revision:0,document:null};
  },
  async saveWorkspace(owner,input){
   validateWorkspace(input);
   const prev=await read(owner);
   if(prev&&prev.revision===input.revision){
    const old=prev.document;
    for(const id of [DSA_ID,...Object.keys(old.customCourses??{})]){
     const prior=sectionsFor(old,id),after=sectionsFor(input.document,id);
     if(!prior.outline&&!after.outline)continue;
     try{
      protectOutline(prior.outline??{modules:baseCourse(old,id).modules,frozen:false},
       after.outline??{modules:baseCourse(input.document,id).modules,frozen:false},prior);
     }catch(e){deny(e.message,422);}
    }
   }
   const result=await write(owner,input.revision,JSON.stringify(input.document));
   if(!result)deny('Another tab or device saved a newer version. Copy your edits, then reload before saving again.',409);
   return {revision:result.revision};
  }
 };
}
