import {conceptDiagram} from './faculty-studio.mjs';
import {activityTopic} from './activities.mjs';
// Project only approved public learner-contract fields; never pass faculty-only package fields here.
function chunks(text,max=340){
 const out=[];
 let rest=String(text??'').replace(/\r\n?/g,'\n');
 while(rest.length){
  let end=Math.min(max,rest.length);
  // Prefer whole lines and keep leading spaces in code examples.
  const lines=rest.slice(0,end).split('\n');
  if(lines.length>8)end=lines.slice(0,8).join('\n').length+1;
  else if(end<rest.length){
   const line=rest.lastIndexOf('\n',end-1);
   const space=rest.lastIndexOf(' ',end-1);
   if(line>=0)end=line+1;
   else if(space>max/2)end=space+1;
   else if(/[\uD800-\uDBFF]/.test(rest[end-1]))end--;
  }
  const part=rest.slice(0,end);
  if(part.trim())out.push(part);
  rest=rest.slice(end);
 }
 return out;
}
export function presentationSlides(contract,scope){
 if(!contract||!contract.lessonItems?.length)return [];
 const slides=[],title=id=>scope.find(t=>t.id===id)?.title??id;
 function add(item,label,value){for(const body of chunks(value))slides.push({kind:'text',topicId:item.topicId,title:title(item.topicId),label,body});}
 for(const item of contract.lessonItems){
  add(item,'Learning objective',item.objective);
  add(item,'Concept notes',item.slides);
  const diagram=conceptDiagram(item);
  if(diagram)slides.push({kind:'text',topicId:item.topicId,title:title(item.topicId),label:'Visual walkthrough',...diagram});
  add(item,'Worked example',item.example);
  if(contract.materials?.length)add(item,'Resources',contract.materials.join('\n'));
  add(item,'Class activity',item.activity);
  for(const tool of contract.activityIds??[]){
   if(activityTopic(tool,contract.topicIds)===item.topicId)slides.push({kind:'activity',topicId:item.topicId,title:title(item.topicId),label:'Guided practice demo',activityId:tool});
  }
  add(item,'Practice assignment',item.assignment);
 }
 for(const item of contract.lessonItems)add(item,'Independent exit check',item.exitTicket);
 return slides;
}
