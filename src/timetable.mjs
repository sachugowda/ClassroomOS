import {timeRange,slotFor,protectLengths} from './clock.mjs';
import {validateOutline} from './syllabus.mjs';
import {generateDates} from './preparation.mjs';
import {validDate,setDates,makeSection} from './planner.mjs';
import {configure,codes} from './sections.mjs';
import {DSA_ID,createCourse,addCourse,setProfile,sectionsFor,defaultProfile} from './course-profile.mjs';

export const weekdays=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
export const lines=value=>(value||'').split(/[,\n]/).map(s=>s.trim()).filter(Boolean);
export function changeDate(s,target,from,start,end){
 if(!validDate(target))throw Error('Choose a valid teaching date.');
 if(s.dates.includes(target))throw Error('That date already exists. Restore it if cancelled.');
 const plans={...s.plans};
 if(from){
  if(!s.dates.includes(from)||s.cancelled.includes(from)||plans[from]?.state==='completed')throw Error('Only active, unfinished classes can move.');
  if(plans[from]){
   plans[target]={...plans[from],date:target};
   delete plans[from];
  }
 }
 const next=setDates({...s,plans},[...s.dates.filter(d=>d!==from),target]);
 const slot=timeRange(start,end)||(from&&slotFor(s,from));
 if(slot)next.exceptions={...next.exceptions,[target]:slot};
 return protectLengths(next);
}
export function weeklySlots(d,key){
 const slots={};
 weekdays.forEach((day,i)=>{
  if(!d[key+i])return;
  const slot=timeRange(d[key+i+'Start'],d[key+i+'End'],'Section '+key+' · '+day);
  if(slot)slots[i]=slot;
 });
 return slots;
}
export function scheduleFor(d,key){
 const days=weekdays.flatMap((_,i)=>d[key+i]?[i]:[]);
 const excluded=lines(d.holidays);
 if(!d.start&&!d.end&&!days.length&&!excluded.length)return [];
 if(!days.length)throw Error('Choose weekdays for Section '+key+' or leave all calendar fields blank.');
 const dates=generateDates({start:d.start,end:d.end,weekdays:days,excluded});
 if(!dates.length)throw Error('No teaching dates for Section '+key+'. Check its weekdays and holidays.');
 return dates;
}
export function buildSetup(store,d,through=5){
 if(!['template','custom'].includes(d.kind))throw Error('Choose a course to begin.');
 const custom=d.kind==='custom';
 const profile={...defaultProfile,domain:custom?d.domain:'programming'};
 if(through>=4)Object.assign(profile,{pedagogy:d.pedagogy,autonomy:d.guidance,notes:d.notes});
 let next={...store,activeCourse:DSA_ID};
 delete next.onboarding;
 if(custom)next=addCourse(next,createCourse({...d,profile}));
 else {
  next=setProfile(next,DSA_ID,profile);
  if(d.outline)next.outline=validateOutline(JSON.parse(d.outline));
 }
 if(through<2)return next;
 const count=Number(d.count);
 if(!d.term?.trim())throw Error('Enter a semester name.');
 if(lines(d.names).length && (lines(d.names).length!==count||new Set(lines(d.names)).size!==count))throw Error('Give each section a different name or leave all labels blank.');
 const id=next.activeCourse;
 next=configure(next,id,{count,names:d.names||'',term:d.term,strength:d.size?Number(d.size):null,section:'A'}).updated;
 if(through<3)return next;
 const duration=Number(d.duration);
 if(!Number.isInteger(duration)||duration<30||duration>120)throw Error('Choose 30–120 minutes per class.');
 const groups=sectionsFor(next,id);
 const language=profile.domain==='general'?'Not applicable':d.language||'Python';
 for(const key of codes.slice(0,count)){
  const dates=scheduleFor(d,key);
  groups[key]={...makeSection(),dates,duration,language,materials:(d.materials||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean),
   timetable:{start:d.start,end:d.end,excluded:lines(d.holidays),days:weekdays.flatMap((_,i)=>d[key+i]?[i]:[]),slots:weeklySlots(d,key),time:d[key+'Time']||''}};
 }
 if(!custom&&['Claude','ChatGPT'].includes(d.assistant))next.assistantChoice=d.assistant;
 return next;
}
