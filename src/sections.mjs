import {makeSection,setDates,validDate} from './planner.mjs';
import {sectionsFor,updateSection} from './course-profile.mjs';

export const codes=Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
export const activeKeys=s=>codes.slice(0,Number.isInteger(s.sectionCount)&&s.sectionCount>0&&s.sectionCount<=26?s.sectionCount:3);
export const pilotSection=key=>['A','B','C'].includes(key);

export function configure(store,id,{count,names,term,strength,first,section}){
 if(!Number.isInteger(count)||count<1||count>codes.length)throw Error('Choose 1–26 sections.');
 const labels=names.split(',').map(s=>s.trim());
 if(!names.trim())labels.length=0;
 if(labels.length>count||labels.some(s=>s.length>35)||term.length>60)throw Error('Check the semester and section labels. Use up to 35 characters per label.');
 if(strength!==null&&(!Number.isInteger(strength)||strength<1||strength>9999))throw Error('Enter a positive class size.');
 const original=sectionsFor(store,id);
 const keys=codes.slice(0,count);
 if(codes.slice(count).some(k=>original[k]?.dates.length))throw Error('Keep sections with scheduled classes. No data was removed.');
 const target=keys.includes(section)?section:'A';
 if(first&&!validDate(first))throw Error('Choose a valid teaching date.');
 const updated=updateSection(store,id,target,original[target]??makeSection());
 const s=sectionsFor(updated,id);
 for(const key of keys)if(!s[key])s[key]={...makeSection(),language:s.A.language,duration:s.A.duration};
 Object.assign(s,{sectionCount:count,sectionLabels:labels,semester:term.trim(),expectedSize:strength,lastSection:target});
 if(first){
  if(s[target].cancelled.includes(first))throw Error('This date was cancelled. Restore it in the calendar first.');
  s[target]=setDates(s[target],[...s[target].dates,first]);
 }
 return {updated,target};
}
