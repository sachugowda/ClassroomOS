// Storage retains one status per learner per room step.
export function summarize({students,reports}){
 const steps=new Map();
 for(const {step,topic,name,status} of reports){
  if(!steps.has(step))steps.set(step,{step,topic,responses:new Map()});
  steps.get(step).responses.set(name,status);
 }
 return Array.from(steps.values(),({step,topic,responses})=>{
  const groups={help:[],working:[],finished:[],missing:[]};
  for(const [name,status] of responses)groups[status].push(name);
  for(const name of students)if(!responses.has(name))groups.missing.push(name);
  return {step,topic,groups,count:responses.size};
 }).sort((a,b)=>a.step-b.step);
}
