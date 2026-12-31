const clock=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
export function timeRange(start,end,label='Class'){
 if(!start&&!end)return null;
 if(typeof start!=='string'||typeof end!=='string'||!clock.test(start)||!clock.test(end))throw Error(label+' needs both a start and end time.');
 const length=minutes(end)-minutes(start);
 if(length<30||length>120)throw Error(label+' must end 30–120 minutes after it starts.');
 return {start,end};
}
export function slotFor(s,date){
 return s.exceptions?.[date]??s.timetable?.slots?.[new Date(date+'T00:00:00Z').getUTCDay()];
}
export function durationFor(s,date){
 const slot=slotFor(s,date);
 return slot?minutes(slot.end)-minutes(slot.start):s.duration;
}
export function timeFor(s,date){
 const slot=slotFor(s,date);
 return slot?slot.start+'–'+slot.end:s.timetable?.time||'';
}
export function protectLengths(s){
 for(const [date,plan] of Object.entries(s.plans)){
  if(plan.phases&&plan.phases.reduce((total,p)=>total+p.minutes,0)!==durationFor(s,date))
   throw Error('Keep the existing duration for the saved lesson on '+date+'.');
 }
 return s;
}
