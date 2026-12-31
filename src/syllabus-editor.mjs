import {escapeText as esc} from './workspace.mjs';
import {usedTopics,validateOutline,protectOutline} from './syllabus.mjs';

const button=(action,label,disabled=false,title=label)=>`<button type="button" class="secondary" data-edit="${action}" aria-label="${title}" ${disabled?'disabled':''}>${label}</button>`;
const controls=(i,n,locked,kind,keep=false)=>locked?'':`<div class="outline-actions">
 ${button('up','↑',!i,'Move '+kind+' up')}${button('down','↓',i===n-1,'Move '+kind+' down')}
 ${button('remove','Remove',keep,'Remove '+kind)}</div>`;
const newTopic=()=>['extra-'+crypto.randomUUID(),'',30,true];
export function mountEditor(root,initial,groups={},save=null,base,onImportChange){
 const state=structuredClone(initial);
 const clean=()=>({...state,modules:state.modules.map(m=>({...m,name:m.name.trim(),
  topics:m.topics.map(([id,title,n,optional])=>[id,title.trim(),n,Boolean(optional)])}))});
 const used=usedTopics(groups);
 const locked=initial.frozen;
 const adding=()=>{const row=newTopic();if(onImportChange)row[3]=false;return row;};
 const expanded=new Set();
 function draw(){
  root.innerHTML=`<p class="small">${onImportChange?'Review the modules, edit topics and adjust the estimated minutes.':locked?'Required syllabus frozen. New topics are optional.':'Changes apply to all sections. Optional topics do not count toward required coverage.'}${onImportChange?'':' Saved lessons keep their topic titles.'}</p>
   <p class="outline-total"></p>
   ${state.modules.map((m,i)=>{
    const fixed=locked&&m.topics.some(t=>!t[3]);
    return `<details data-module="${i}" ${expanded.has(m.id)?'open':''}>
    <summary><span>${esc(m.name)||'New module'}</span> <small></small></summary>
    <div class="outline-row"><label>Module name<input data-field="module" maxlength="100" value="${esc(m.name)}" ${fixed?'readonly':''}></label>
    ${controls(i,state.modules.length,fixed,'module',m.topics.some(t=>used.has(t[0])))}</div>
    ${m.topics.map(([id,title,minutes,optional],j)=>{
     const fixed=locked&&!optional;
     return `<div class="outline-row" data-topic="${j}">
      <label>Topic<textarea rows="2" data-field="title" maxlength="200" ${fixed||used.has(id)?'readonly':''}>${esc(title)}</textarea></label>
      <label>Minutes<input data-field="minutes" type="number" min="5" max="240" value="${esc(minutes)}" ${fixed?'readonly':''}></label>
      <label class="check" ${onImportChange?'hidden':''}><input data-field="optional" type="checkbox" ${optional?'checked':''} ${locked?'disabled':''}>Optional</label>
      ${controls(j,m.topics.length,fixed,'topic',used.has(id))}</div>`;
    }).join('')}
    ${button('add-topic',onImportChange?'Add topic':'Add optional topic')}</details>`;
   }).join('')}
   <div class="actions">${button('add-module','Add module')}${save?button('save','Save syllabus'):''}</div>
   ${!locked&&!onImportChange?'<label class="check"><input type="checkbox" data-field="freeze" '+(state.frozen?'checked':'')+'>Freeze required topics '+(save?'on save':'when setup finishes')+'</label><p class="small">Freezing is permanent for this course. You can still add and edit optional topics.</p>':''}
   <p role="status" class="outline-status"></p>`;
  updateCounts();
 }
 function updateCounts(){
  const rows=state.modules.flatMap(m=>m.topics);
  const core=rows.filter(t=>!t[3]);
  const duration=list=>{
   const n=list.reduce((sum,t)=>sum+Number(t[2]||0),0);
   return n<60?n+' min':Math.floor(n/60)+' h'+(n%60?' '+n%60+' min':'');
  };
  root.querySelector('.outline-total').textContent=core.length+' required · '+duration(core)+' · '+(rows.length-core.length)+' optional';
  root.querySelectorAll('summary small').forEach((el,i)=>{
   const topics=state.modules[i].topics;
   el.textContent=topics.length+(topics.length===1?' topic · ':' topics · ')+duration(topics);
  });
 }
 root.oninput=e=>{
  const {field}=e.target.dataset;
  if(onImportChange&&['title','module'].includes(field))e.target.value=e.target.value.replace(/[|\n\r]/g,' ');
  if(field==='freeze'){state.frozen=e.target.checked;return;}
  if(!field)return;
  const m=state.modules[e.target.closest('[data-module]').dataset.module];
  if(field==='module'){
   m.name=e.target.value;
   e.target.closest('details').querySelector('summary span').textContent=m.name;
  }else{
   const row=m.topics[e.target.closest('[data-topic]').dataset.topic];
   if(field==='title')row[1]=e.target.value;
   if(field==='minutes')row[2]=Number(e.target.value);
   if(field==='optional')row[3]=e.target.checked;
  }
  updateCounts();onImportChange?.(clean());
 };
 root.onclick=async e=>{
  const b=e.target.closest('[data-edit]');
  if(!b)return;
  const action=b.dataset.edit;
  const info=root.querySelector('.outline-status');
  try{
   if(action==='save'){
    const next=validateOutline(clean(),base);protectOutline(initial,next,groups);
    if(!locked&&state.frozen&&!confirm('Freeze the required syllabus for every section? Only optional additions can change afterwards.'))return;
    b.disabled=true;await save(next);return;
   }
   expanded.clear();
   for(const el of root.querySelectorAll('details[open]'))expanded.add(state.modules[el.dataset.module].id);
   const mi=Number(b.closest('[data-module]')?.dataset.module);
   const ti=Number(b.closest('[data-topic]')?.dataset.topic);
   const mod=state.modules[mi];
   let focus;
   if(action==='add-module'){
    const id='module-'+crypto.randomUUID();
    state.modules.push({id,name:'',topics:[adding()]});expanded.add(id);
    focus='[data-module="'+(state.modules.length-1)+'"] [data-field=module]';
   }else if(action==='add-topic'){
    mod.topics.push(adding());
    focus='[data-module="'+mi+'"] [data-topic="'+(mod.topics.length-1)+'"] [data-field=title]';
   }else{
    const list=Number.isInteger(ti)?mod.topics:state.modules;
    const index=Number.isInteger(ti)?ti:mi;
    if(action==='remove'){
     if(!confirm('Remove this '+(list===state.modules?'module and its topics':'topic')+' from your working syllabus?'))return;
     list.splice(index,1);
    }else{
     const to=index+(action==='up'?-1:1);
     list.splice(to,0,list.splice(index,1)[0]);
    }
   }
   draw();onImportChange?.(clean());if(focus)root.querySelector(focus).focus();
  }catch(error){b.disabled=false;info.textContent=error.message;}
 };
 draw();
 return clean;
}
