import {summarize} from './recap-model.mjs';
const $=id=>document.getElementById(id);
const labels={help:'Needs help',working:'Working',finished:'Finished',missing:'No report'};
const group=$('group'),room=$('room'),search=$('search');
const section=new URLSearchParams(location.search).get('section');
if(['A','B','C'].includes(section))group.value=section;
let selected,filter;
function element(tag,text){
 const node=document.createElement(tag);
 node.textContent=text;
 return node;
}
function select(parent,button){
 for(const child of parent.children)child.setAttribute('aria-pressed',String(child===button));
}
function list(){
 const query=search.value.trim().toLowerCase();
 const rows=[];
 for(const [status,names] of Object.entries(selected.groups)){
  if(filter&&filter!==status)continue;
  for(const name of names){
   if(!name.toLowerCase().includes(query))continue;
   const line=document.createElement('div');
   line.className='row';
   const badge=element('strong',labels[status]);
   badge.dataset.status=status;
   line.append(element('span',name),badge);
   rows.push(line);
  }
 }
 $('total').textContent=rows.length?rows.length+' shown · '+(filter?labels[filter]+' · Select again to show all':'All statuses'):'No matching students. Clear the search or change the filter.';
 $('learners').replaceChildren(...rows);
}
function detail(step){
 selected=step;filter=null;search.value='';
 $('topic').textContent='Step '+(step.step+1)+' · '+step.topic;
 const {help,working}=step.groups;
 $('prompt').textContent=help.length?'Check in with the students who requested help. Ask them to show the first step they found difficult.':
  working.length?'Ask students still working which step they are trying. Give them a little more practice time if needed.':
  'Ask a student to explain the solution on a new example before moving on.';
 $('counts').replaceChildren();
 for(const [key,label] of Object.entries(labels)){
  const b=element('button',label);
  b.prepend(element('b',step.groups[key].length));
  b.setAttribute('aria-pressed','false');
  b.onclick=()=>{filter=filter===key?null:key;select($('counts'),filter?b:null);list();};
  $('counts').append(b);
 }
 list();
}
async function load(keepRoom=false){
 const params=new URLSearchParams({section:group.value});
 if(keepRoom&&room.value)params.set('room',room.value);
 const previous=keepRoom?selected?.step:undefined;
 group.disabled=room.disabled=$('reload').disabled=true;
 $('results').hidden=true;
 for(const id of ['steps','topic','prompt','counts','total','learners'])$(id).replaceChildren();
 search.value='';
 $('account-error').textContent='';
 $('message').textContent='Loading reports…';
 try{
  const res=await fetch('/api/recap?'+params,{cache:'no-store',signal:AbortSignal.timeout(10000)});
  if(res.status===401){location.replace('/login');return;}
  if(!res.ok)throw Error();
  const data=await res.json();
  room.replaceChildren(...data.rooms.map(r=>new Option(r.day+' · '+r.room,r.room)));
  const steps=summarize(data);
  if(!steps.length){
   $('message').textContent='No saved reports for Section '+group.value+'. Reports appear after a student shares progress in a live room.';
   return;
  }
  room.value=data.room;
  const reporters=new Set(data.reports.map(r=>r.name)).size;
  $('message').textContent=reporters+(reporters===1?' student':' students')+' reported across '+steps.length+(steps.length===1?' step':' steps')+' · '+data.students.length+' currently enrolled';
  const active=steps.find(s=>s.step===previous)??steps.find(s=>s.groups.help.length)??steps.at(-1);
  $('steps').replaceChildren();
  for(const s of steps){
   const b=document.createElement('button');
   b.append(element('span','Step '+(s.step+1)+' · '+s.topic),element('span',s.count+' reported · '+s.groups.help.length+' requested help'));
   b.setAttribute('aria-pressed',String(s===active));
   b.onclick=()=>{select($('steps'),b);detail(s);};
   $('steps').append(b);
  }
  detail(active);
  $('results').hidden=false;
 }catch{
  room.replaceChildren();
  $('message').textContent='';
  $('account-error').textContent='Could not load class reports. Refresh to try again.';
 }finally{
  group.disabled=$('reload').disabled=false;
  room.disabled=!room.options.length;
 }
}
group.onchange=()=>load();
room.onchange=()=>{selected=null;load(true);};
$('reload').onclick=()=>load(true);
search.oninput=list;
load();
