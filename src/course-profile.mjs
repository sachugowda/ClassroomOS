import {course as dsa,topics as dsaTopics} from './curriculum.mjs';
import {makeSection} from './planner.mjs';
export const DSA_ID='cse-2004';
export const pedagogies=[
 ['hands-on','Hands-on and building','Explore, explain, build, debug and apply.'],
 ['problem','Problem-based','Begin with a meaningful problem; compare approaches.'],
 ['inquiry','Inquiry and discovery','Predict, investigate, interpret and explain evidence.'],
 ['discussion','Discussion and case-based','Analyze a case, consider alternatives, defend a conclusion.'],
 ['structured','Structured instruction and practice','Model a concept, guide practice, then test independently.'],
 ['hybrid','Flexible hybrid','Select a mixture appropriate to the learning goals.'],
 ['custom','Custom teaching approach','Faculty describes their own strategy.']
];
export const autonomyOptions=[['guided','Guided exploration'],['structured','Structured guidance'],['independent','Independent exploration']];
export const defaultProfile={pedagogy:'hands-on',autonomy:'guided',notes:'Use familiar campus examples. Predict, experiment, explain, build, debug and apply. Provide hints before complete answers.',domain:'programming'};
export const defaultGeneralProfile={pedagogy:'hybrid',autonomy:'guided',notes:'',domain:'general'};
export function validateProfile(input){
 const notes=String(input.notes??'').trim();
 if(!pedagogies.some(([id])=>id===input.pedagogy)||!autonomyOptions.some(([id])=>id===input.autonomy)||!['programming','general'].includes(input.domain))throw new Error('Select a valid teaching approach, guidance level and course type.');
 if(notes.length>4000)throw new Error('Keep teaching preferences under 4,000 characters.');
 if(input.pedagogy==='custom'&&!notes)throw new Error('Describe your custom teaching approach.');
 return {pedagogy:input.pedagogy,autonomy:input.autonomy,notes,domain:input.domain};
}
export function parseSyllabus(text){
 if(typeof text!=='string'||text.length>50000)throw new Error('Syllabus text must be under 50 KB.');
 const lines=text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 if(!lines.length||lines.length>200)throw new Error('Enter 1–200 syllabus topics.');
 const modules=[],map=new Map(),seen=new Set();
 for(const [i,line] of lines.entries()){
  const parts=line.split('|').map(x=>x.trim());
  if(parts.length!==3||!parts[0]||!parts[1]||parts[0].length>100||parts[1].length>200||!/^\d+$/.test(parts[2])||Number(parts[2])<5||Number(parts[2])>240)throw new Error('Line '+(i+1)+': use Module | Topic | minutes (5–240).');
  const [name,title,mins]=parts, key=name.toLowerCase()+'\0'+title.toLowerCase();
  if(seen.has(key))throw new Error('Line '+(i+1)+': duplicate topic in module.');
  seen.add(key);
  if(!map.has(name.toLowerCase())){
   const m={id:'m'+(modules.length+1),name,topics:[]};modules.push(m);map.set(name.toLowerCase(),m);
  }
  map.get(name.toLowerCase()).topics.push(['custom-topic-'+(i+1),title,Number(mins)]);
 }
 return modules;
}
export function allTopics(course){return course===dsa?dsaTopics:course.modules.flatMap(m=>m.topics.map(([id,title,minutes,optional])=>({id,title,minutes,module:m.id,...(optional?{optional:true}:{}),...(dsaTopics.some(t=>t.id===id&&t.title!==title)?{renamed:true}:{})})));}
export function createCourse({code,title,source,syllabus,verified,profile}){
 code=String(code??'').trim();title=String(title??'').trim();source=String(source??'').trim();
 if(!/^[A-Za-z0-9][A-Za-z0-9 -]{0,29}$/.test(code)||!title||title.length>150)throw new Error('Enter a course code (up to 30 characters) and title.');
 if(!verified)throw new Error('Review and confirm the syllabus before creating the course.');
 if(source){let u;try{u=new URL(source)}catch{}if(u?.protocol!=='https:'||u.username||u.password||source.length>500)throw new Error('Use an HTTPS syllabus reference URL or leave it blank.');}
 const id=code.toLowerCase().replace(/ +/g,'-');
 const p=validateProfile(profile),modules=parseSyllabus(syllabus);
 return {id,course:{code,title,source,modules},profile:p,sections:Object.fromEntries(['A','B','C'].map(s=>[s,{...makeSection(),language:p.domain==='general'?'Not applicable':'Python'}]))};
}
export function baseCourse(store,id){return id===DSA_ID?dsa:store.customCourses?.[id]?.course??dsa;}
export function courseFor(store,id){
 const base=baseCourse(store,id),outline=sectionsFor(store,id).outline;
 return outline?{...base,modules:outline.modules}:base;
}
export function withOutline(store,id,outline){
 if(id===DSA_ID)return {...store,outline};
 const group=store.customCourses[id];
 return {...store,customCourses:{...store.customCourses,[id]:{...group,sections:{...group.sections,outline}}}};
}
export function profileFor(store,id){return id===DSA_ID?store.dsaProfile??defaultProfile:store.customCourses?.[id]?.profile??defaultGeneralProfile;}
export function sectionsFor(store,id){return id===DSA_ID?store:store.customCourses?.[id]?.sections??store;}
export function updateSection(store,id,section,next){
 if(id===DSA_ID)return {...store,[section]:next};
 const record=store.customCourses[id];
 return {...store,customCourses:{...store.customCourses,[id]:{...record,sections:{...record.sections,[section]:next}}}};
}
export function addCourse(store,record){
 if(record.id===DSA_ID||Object.hasOwn(store.customCourses??{},record.id))throw new Error('A course with this code already exists. Choose a distinct code.');
 return {...store,customCourses:{...store.customCourses,[record.id]:record},activeCourse:record.id};
}
export function setProfile(store,id,profile){
 const checked=validateProfile(profile);
 if(id===DSA_ID)return {...store,dsaProfile:{...checked,domain:'programming'}};
 return {...store,customCourses:{...store.customCourses,[id]:{...store.customCourses[id],profile:{...checked,domain:store.customCourses[id].profile.domain}}}};
}
