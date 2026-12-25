import {ACTIVITY_CATALOG} from './activities.mjs';
// Project only approved public learner-contract fields; never pass faculty-only package fields here.
function chunks(text,max=340){
 const lines=String(text??'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean),out=[];
 let current='';
 for(const line of lines){
  for(const word of line.split(/\s+/)){
   for(let i=0;i<word.length;i+=max){
    const part=word.slice(i,i+max);
    if(current&&current.length+part.length+1>max){out.push(current);current='';}
    current+=(current?' ':'')+part;
   }
  }
  if(current&&current.length>max*.60){out.push(current);current='';}else if(current)current+='\n';
 }
 if(current.trim())out.push(current.trim());
 return out;
}
export function presentationSlides(contract,scope){
 if(!contract||!contract.lessonItems?.length)return [];
 const slides=[],title=id=>scope.find(t=>t.id===id)?.title??id;
 function add(item,label,value){for(const body of chunks(value))slides.push({kind:'text',topicId:item.topicId,title:title(item.topicId),label,body});}
 for(const item of contract.lessonItems){
  add(item,'Learning objective',item.objective);
  add(item,'Concept notes',item.slides);
  add(item,'Worked example',item.example);
  add(item,'Class activity',item.activity);
  for(const tool of contract.activityIds??[]){
   if(ACTIVITY_CATALOG.some(a=>a.id===tool&&a.topicId===item.topicId))slides.push({kind:'activity',topicId:item.topicId,title:title(item.topicId),label:'Guided practice demo',activityId:tool});
  }
  add(item,'Practice assignment',item.assignment);
 }
 for(const item of contract.lessonItems)add(item,'Independent exit check',item.exitTicket);
 return slides;
}
