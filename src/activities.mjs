import {ARRAY_CODE_ID,COMPLEXITY_ID,startLab} from './dsa-labs.mjs';
// Local, deterministic practice tools; no arbitrary code, learner identity, network, grades or persistence.
export const ACTIVITY_CATALOG=[
 {id:'adt-stack',topicId:'adt',title:'Stack ADT: predict the trace',objective:'Distinguish the LIFO contract from representation.'},
 {id:'array-insert',topicId:'arrays',title:'Array insertion: predict the shift',objective:'Explain right-to-left shifting and count moves.'},
 {id:ARRAY_CODE_ID,topicId:'arrays',title:'Array coding lab: debug a sum',objective:'Trace an accumulator, debug a loop, and test edge cases.'},
 {id:COMPLEXITY_ID,topicId:'analysis',title:'Complexity lab: what happens when input doubles?',objective:'Compare exact model operation counts before discussing asymptotic growth.'}
];
export function activityTopic(id,topicIds){
 const topic=ACTIVITY_CATALOG.find(a=>a.id===id)?.topicId;
 if(topic&&topicIds.includes(topic))return topic;
 if(id==='adt-stack'&&topicIds.includes('stacks'))return 'stacks';
 return null;
}
export function validateActivityIds(ids,topicIds){
 if(!Array.isArray(ids)||new Set(ids).size!==ids.length||ids.some(id=>!activityTopic(id,topicIds)))throw new Error('Select only practice tools for the chosen syllabus topics.');
 return [...ids];
}
const arrayStart=[21,35,48,52,null];
const stackSteps=[
 {command:'push(A)',question:'Which value will be at the top?',choices:['A','B','Empty'],expected:'A',after:['A'],explanation:'Push adds A to the top.'},
 {command:'push(B)',question:'Which value will be at the top?',choices:['A','B','Empty'],expected:'B',after:['A','B'],explanation:'B was pushed last, so it is now on top.'},
 {command:'pop()',question:'Which value will pop return?',choices:['A','B','Empty'],expected:'B',after:['A'],explanation:'Last in, first out: pop removes and returns B.'},
 {command:'push(C)',question:'Which value will be at the top?',choices:['A','B','C'],expected:'C',after:['A','C'],explanation:'Push adds C without changing A.'},
 {command:'peek()',question:'Which value will peek return without removing?',choices:['A','C','Empty'],expected:'C',after:['A','C'],explanation:'Peek observes C; the stack is unchanged.'}
];
const arraySteps=[
 {command:'Make room for 30 at index 1',question:'Which cell must move first?',choices:['Index 1 → 2','Index 2 → 3','Index 3 → 4'],expected:'Index 3 → 4',after:[21,35,48,52,52],explanation:'Copy the last occupied cell (index 3) to the spare slot at index 4. Working from the right avoids overwriting an unread value.',shifts:1},
 {command:'Continue shifting',question:'Which existing value moves next?',choices:['35','48','52'],expected:'48',after:[21,35,48,48,52],explanation:'Copy index 2 to index 3.',shifts:2},
 {command:'Continue shifting',question:'Which existing value moves next?',choices:['21','35','48'],expected:'35',after:[21,35,35,48,52],explanation:'Copy index 1 to index 2. Index 1 can now be replaced.',shifts:3},
 {command:'Insert 30',question:'At which index should we write 30?',choices:['0','1','2'],expected:'1',after:[21,30,35,48,52],explanation:'Write 30 at the requested index. Three existing values shifted; the insertion write is separate.',shifts:3}
];
const stepsFor=id=>id==='adt-stack'?stackSteps:id==='array-insert'?arraySteps:null;
export function startActivity(id){
 const lab=startLab(id);if(lab)return lab;
 if(!stepsFor(id))throw new Error('Unknown practice tool.');
 return {id,index:0,values:id==='adt-stack'?[]:[...arrayStart],predicted:null,feedback:null,shifts:0,done:false};
}
export function activityPrompt(state){
 const steps=stepsFor(state.id);
 if(!steps||state.done)return null;
 const {command,question,choices}=steps[state.index];
 return {command,question,choices:[...choices]};
}
export function predict(state,choice){
 const step=stepsFor(state.id)?.[state.index];
 if(!step||state.done||state.predicted!==null||!step.choices.includes(choice))throw new Error('Choose an available prediction first.');
 return {...state,values:[...step.after],predicted:choice,feedback:{correct:choice===step.expected,expected:step.expected,explanation:step.explanation},shifts:step.shifts??0};
}
export function advanceActivity(state){
 const steps=stepsFor(state.id);
 if(!steps||state.done||state.predicted===null)throw new Error('Make a prediction before continuing.');
 if(state.index===steps.length-1)return {...state,done:true,predicted:null,feedback:null};
 return {...state,index:state.index+1,predicted:null,feedback:null};
}
