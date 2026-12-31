import {durationFor} from './clock.mjs';
import { topics } from './curriculum.mjs';
import {validatePackage,duplicatedGuide} from './faculty-studio.mjs';
import {validateActivityIds} from './activities.mjs';

export const validDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && (() => {
  const d = new Date(s+'T00:00:00Z');
  return !Number.isNaN(+d) && d.toISOString().slice(0,10)===s;
})();
export function makeSection() {
  return { dates: [], cancelled: [], coverage: {}, plans: {}, materials: [], duration: 60, language: 'Python' };
}
export function normalizeDates(values) {
  return [...new Set(values.map(v=>v.trim()).filter(Boolean))].sort();
}
export function setDates(section, values) {
  const dates=normalizeDates(values);
  if (dates.some(d=>!validDate(d))) throw new Error('Use valid dates in YYYY-MM-DD format.');
  if (Object.keys(section.plans).some(d=>!dates.includes(d))) throw new Error('Keep dates that already have a saved session plan.');
  const exceptions=section.exceptions?{exceptions:Object.fromEntries(Object.entries(section.exceptions).filter(([date])=>dates.includes(date)))}:{};
  return {...section,...exceptions,dates,cancelled:section.cancelled.filter(d=>dates.includes(d))};
}
export function remainingDates(section, today) {
  return section.dates.filter(d=>d>=today && !section.cancelled.includes(d) && section.plans[d]?.state!=='completed');
}
export function backlog(section,scope=topics) {
  return scope.filter(t=>!t.optional&&section.coverage[t.id]!=='complete');
}
export function coverageStats(section,scope=topics) {
  scope=scope.filter(t=>!t.optional);
  const completed=scope.filter(t=>section.coverage[t.id]==='complete').length;
  return {completed,total:scope.length,pending:scope.length-completed};
}
export function suggest(section, date,scope=topics) {
  if (!section.dates.includes(date)||section.cancelled.includes(date)||section.plans[date]?.state==='completed') throw new Error('Select an available classroom date.');
  const budget=durationFor(section,date);
  const intro=Math.min(10,Math.floor(budget/6));
  const exit=Math.min(10,Math.floor(budget/6));
  const work=budget-intro-exit;
  const candidates=backlog(section,scope);
  const selected=[];
  let allocated=0;
  for (const topic of candidates) {
    const estimate=section.coverage[topic.id]==='partial'?Math.ceil(topic.minutes/2):topic.minutes;
    if (selected.length && allocated+estimate>work) break;
    selected.push(topic.id);
    allocated+=estimate;
    if (allocated>=work) break;
  }
  return {
    date,topicIds:selected,language:section.language,materials:[...section.materials],
    activity:'Predict the result, try an example, then explain your reasoning.',
    assessment:'Solve an unfamiliar example independently and explain your choices.',
    rules:{hints:true,solutions:false,externalResearch:false},
    phases:[{name:'Introduce',minutes:intro},{name:'Explore',minutes:Math.floor(work*.4)},{name:'Practice',minutes:work-Math.floor(work*.4)},{name:'Assess',minutes:exit}],
    state:'draft'
  };
}
export function approve(section,plan,scope=topics) {
  if(duplicatedGuide(plan.lessonPackage,plan.materials))throw Error('Private teaching notes or answers appear in student material. Edit the public fields before approving.');
  return checkedPlan(section,plan,scope);
}
function checkedPlan(section,plan,scope) {
  const topicIds=new Set(scope.map(t=>t.id));
  if(!section.dates.includes(plan.date)||section.cancelled.includes(plan.date)||section.plans[plan.date]?.state==='completed') throw new Error('This session cannot be approved.');
  if (!plan.topicIds.length || new Set(plan.topicIds).size!==plan.topicIds.length || plan.topicIds.some(id=>!topicIds.has(id))) throw new Error('Select one or more valid, distinct syllabus topics.');
  if (!plan.phases.every(p=>Number.isInteger(p.minutes)&&p.minutes>=0) || plan.phases.reduce((s,p)=>s+p.minutes,0)!==durationFor(section,plan.date)) throw new Error('Phase minutes must add up to the section duration.');
  const clean=structuredClone(plan);
  if(clean.lessonPackage)clean.lessonPackage=validatePackage(clean.lessonPackage,clean.topicIds,scope);
  clean.activityIds=validateActivityIds(clean.activityIds??[],clean.topicIds);
  return {...section,plans:{...section.plans,[plan.date]:{...clean,state:'approved'}}};
}
export function saveDraft(section,plan,scope=topics) {
  if(section.plans[plan.date]?.state==='approved') throw new Error('This session is already approved. Approve edits to replace it.');
  const checked=checkedPlan(section,plan,scope);
  return {...checked,plans:{...checked.plans,[plan.date]:{...checked.plans[plan.date],state:'draft'}}};
}
export function discardDraft(section,date) {
  if(section.plans[date]?.state!=='draft') throw new Error('Only saved drafts can be discarded.');
  const plans={...section.plans};
  delete plans[date];
  return {...section,plans};
}
export function complete(section,date,actual) {
  const plan=section.plans[date];
  if (plan?.state!=='approved' || section.cancelled.includes(date)) throw new Error('Complete an approved, available session first.');
  if(Object.keys(actual).length!==plan.topicIds.length || plan.topicIds.some(id=>!['pending','partial','complete'].includes(actual[id]))) throw new Error('Record coverage for each approved topic.');
  const coverage={...section.coverage};
  for(const id of plan.topicIds){
    const previous=coverage[id]??'pending';
    const order=['pending','partial','complete'];
    coverage[id]=order[Math.max(order.indexOf(previous),order.indexOf(actual[id]))];
  }
  return {...section,coverage,plans:{...section.plans,[date]:{...plan,state:'completed',actual:{...actual}}}};
}
export function toggleCancellation(section,date) {
  if(!section.dates.includes(date)||section.plans[date]?.state==='completed') throw new Error('Cannot cancel this date.');
  const cancelled=section.cancelled.includes(date)?section.cancelled.filter(d=>d!==date):[...section.cancelled,date];
  return {...section,cancelled};
}
export function capacity(section,today,scope=topics) {
  const dates=remainingDates(section,today);
  const lengths=dates.map(d=>durationFor(section,d));
  const minutes=lengths.reduce((total,n)=>total+n,0);
  const suggestedContentMinutes=lengths.reduce((total,n)=>total+n-2*Math.min(10,Math.floor(n/6)),0);
  const estimatedBacklog=backlog(section,scope).reduce((s,t)=>s+(section.coverage[t.id]==='partial'?Math.ceil(t.minutes/2):t.minutes),0);
  return {available:dates.length,minutes,suggestedContentMinutes,estimatedBacklog,shortfall:Math.max(0,estimatedBacklog-suggestedContentMinutes)};
}
