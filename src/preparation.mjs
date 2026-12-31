import {validDate,normalizeDates} from './planner.mjs';
import {topics} from './curriculum.mjs';
import {publicPackage,duplicatedGuide} from './faculty-studio.mjs';
import {validateActivityIds} from './activities.mjs';

// All calendar calculations are date-only (UTC), independent of timezone/DST.
export function generateDates({start,end,weekdays,excluded=[]}) {
  if(!validDate(start)||!validDate(end)||start>end) throw new Error('Choose a valid start and end date.');
  if(!Array.isArray(weekdays)||!weekdays.length||weekdays.some(d=>!Number.isInteger(d)||d<0||d>6)) throw new Error('Choose at least one teaching weekday.');
  const exceptions=normalizeDates(excluded);
  if(exceptions.some(d=>!validDate(d))) throw new Error('Excluded dates must use YYYY-MM-DD.');
  const a=Date.parse(start+'T00:00:00Z'),b=Date.parse(end+'T00:00:00Z');
  if(b-a>366*86400000) throw new Error('Choose a range of at most one academic year.');
  const skip=new Set(exceptions),dates=[];
  for(let t=a;t<=b;t+=86400000){
    const d=new Date(t),iso=d.toISOString().slice(0,10);
    if(weekdays.includes(d.getUTCDay())&&!skip.has(iso)) dates.push(iso);
  }
  return dates;
}

// Deliberately strict date-only format, not a general spreadsheet parser.
export function importDates(text) {
  if(typeof text!=='string'||text.length>50000) throw new Error('Use a short date list (maximum 50 KB).');
  const rows=text.replace(/^\uFEFF/,'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  if(rows[0]?.toLowerCase()==='date') rows.shift();
  if(!rows.length||rows.some(d=>!validDate(d))) throw new Error('Use one YYYY-MM-DD date per line, optionally with a date header.');
  return normalizeDates(rows);
}

const examples={
  adt:['Compare a stack specification with two possible implementations.','Design an ADT for a browser history: list operations and invariants.','Implement the chosen ADT and test empty and repeated operations.'],
  types:['Compare representing a roster as a list, set and map.','Choose a representation for a library catalogue and justify its trade-offs.','Implement lookup and insertion; test duplicate and missing entries.'],
  analysis:['Count operations in single and nested loops for n = 4 and 8.','Predict how work changes when input size doubles; justify a complexity bound.','Implement two search strategies and compare operation counts on increasing input sizes.'],
  recursion:['Trace the call stack for factorial of 4, including the base case.','Find a missing base case and explain why the function fails to terminate.','Implement a recursive sum and test empty, single-element and longer input.'],
  arrays:['Trace indexing and updates in a small array.','Explain how insertion at the beginning differs from reading an index.','Implement insertion and deletion; test boundaries and empty input.'],
  stacks:['Trace push and pop for a browser back-history example.','Identify the stack invariant and predict the next item removed.','Implement balanced-parentheses checking and test valid and invalid inputs.'],
  queues:['Trace enqueue and dequeue for a campus helpdesk queue.','Explain FIFO and predict waiting order after a sequence of operations.','Implement a queue and test empty, one-item and repeated operations.'],
  lists:['Trace links before and after inserting a node.','Draw the pointer changes for deleting the first and last node.','Implement insertion and deletion, testing empty and single-node lists.'],
  'graph-search':['Trace BFS and DFS on a small campus map.','Compare discovery order and explain when each method is appropriate.','Implement traversal with a visited set; test disconnected graphs and cycles.'],
  search:['Trace linear and binary search on a short sorted list.','Compare operation counts and state binary search’s precondition.','Implement both searches and test found, absent and duplicate values.']
};
export function prepareLesson(topicIds,language,scope=topics,profile={pedagogy:"hands-on",domain:"programming",autonomy:"guided"}){
  if(!Array.isArray(topicIds)||!topicIds.length||new Set(topicIds).size!==topicIds.length) throw new Error('Select distinct syllabus topics first.');
  const selected=topicIds.map(id=>scope.find(t=>t.id===id));
  if(selected.some(t=>!t)) throw new Error('Unknown syllabus topic.');
  const approach={
    'hands-on':'Explore a concrete example, predict the outcome, test it and explain.',
    problem:'Start with a realistic problem; propose and compare possible solutions.',
    inquiry:'Form a hypothesis, investigate evidence and explain the result.',
    discussion:'Analyze a case, discuss competing interpretations and justify a conclusion.',
    structured:'Review a worked example, explain each step and try a similar task.',
    hybrid:'Explore an example, discuss the reasoning and apply the idea.',
    custom:'Follow the faculty teaching preferences; choose an appropriate activity.'
  }[profile.pedagogy]??'Explore an example and explain the reasoning.';
  const guidance={guided:'Offer progressive hints when needed.',structured:'Break the task into guided steps.',independent:'Let learners attempt independently before feedback.'}[profile.autonomy]??'Offer progressive hints when needed.';
  const items=selected.map(t=>({
    title:t.title,
    prompts:(profile.domain==="programming"&&profile.pedagogy==="hands-on"&&!t.renamed?examples[t.id]:null)??[
      t.title+': '+approach,
      'Create a second example of '+t.title+' with an edge case and justify the expected result.',
      profile.domain==='programming'?'Write pseudocode or a small implementation for '+t.title+'; test normal and boundary cases.':'Apply '+t.title+' to a new case and produce a short explanation or evidence-based solution.'
    ]
  }));
  return {
    objectives:items.map(i=>'Explain '+i.title+' and justify a choice using an example.').join('\n'),
    activity:items.map(i=>i.prompts[0]).join('\n')+'\n'+guidance,
    problem:items.map(i=>i.prompts[1]).join('\n'),
    coding:items.map(i=>i.prompts[2]).join('\n')+(profile.domain==='programming'?'\nFaculty example language: '+language+'. Students may choose another supported language.':''),
    assessment:items.map(i=>'Independently solve a new example of '+i.title+' and explain your reasoning.').join('\n'),
    preparationSource:'local-template'
  };
}

// This is a versioned handoff contract, not the upstream LearnHarness API.
// Only approved, non-cancelled lessons can be exposed through this adapter.
export function learnerContract(section, date,scope=topics,context={}){
  const plan=section.plans[date];
  if(plan?.state!=='approved'||section.cancelled.includes(date)) return null;
  let lessonItems=[];
  if(plan.lessonPackage){try{if(duplicatedGuide(plan.lessonPackage,plan.materials))return null;lessonItems=publicPackage(plan.lessonPackage,plan.topicIds,scope);}catch{return null;}}
  let activityIds=[];
  try{activityIds=validateActivityIds(plan.activityIds??[],plan.topicIds);}catch{return null;}
  return {
    schemaVersion:2, date, courseId:context.courseId??(scope===topics?'cse-2004':null),sectionId:context.sectionId??null,topicIds:[...plan.topicIds],
    materials:[...plan.materials],activityIds,language:plan.language,
    ...(lessonItems.length?{lessonItems}:{objectives:plan.objectives??'',activity:plan.activity,problem:plan.problem??'',coding:plan.coding??'',assessment:plan.assessment}),
    policy:{practice:{hints:plan.rules.hints===true,solutions:plan.rules.solutions===true,externalResearch:plan.rules.externalResearch===true},independentAssessment:{tutor:false}},
    evidenceMode:'not-connected'
  };
}
