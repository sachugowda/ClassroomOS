import {importPanel,mountImport} from './course-import.mjs';
import {mountEditor} from './syllabus-editor.mjs';
import {course} from './curriculum.mjs';
import {escapeText as esc} from './workspace.mjs';
import {codes} from './sections.mjs';
import {pedagogies,autonomyOptions} from './course-profile.mjs';
import {buildSetup,weeklySlots,weekdays,scheduleFor,lines} from './timetable.mjs';
import {importDates} from './preparation.mjs';

const classCount=(n,qualifier='')=>n+' '+qualifier+(n===1?'class':'classes');
const titles=['Choose your course','Set up your sections','Plan your timetable','How do you teach?','Choose your assistant'];
export function onboard(store,save,done){
 const screen=document.getElementById('screen');
 const d={count:'3',duration:'60',...store.onboarding};
 let step=d.step||1;
 document.body.classList.add('onboarding');
 const input=(key,label,type='text',hint='',attrs='')=>`<label>${label}<input type="${type}" name="${key}" value="${esc(d[key])}" placeholder="${hint}" ${attrs}></label>`;
 const area=(key,label,hint)=>`<label>${label}<textarea name="${key}" placeholder="${hint}">${esc(d[key])}</textarea></label>`;
 const select=(key,label,items)=>`<label>${label}<select name="${key}">${items.map(([value,text])=>`<option value="${value}" ${d[key]===value?'selected':''}>${esc(text)}</option>`).join('')}</select></label>`;
 const check=(key,label)=>`<label class="tick"><input type="checkbox" name="${key}" ${d[key]?'checked':''}>${label}</label>`;
 const radio=(key,value,title,body)=>`<label class="choice"><input type="radio" name="${key}" value="${value}" ${d[key]===value?'checked':''}><span><strong>${title}</strong><small>${body}</small></span></label>`;
 const file=(id,label,accept)=>`<label>${label}<input type="file" id="${id}" accept="${accept}"></label>`;
 const keys=()=>codes.slice(0,Number(d.count));
 const pages=[
 ()=>`<p>Start with the included syllabus or bring your own.</p>
 ${radio('kind','template','Use the DSA template','CSE-2004 · Data Structures and Algorithms')}
 <details id="template-preview" hidden><summary>Preview and edit DSA syllabus</summary><div class="outline-editor"></div></details>
 ${radio('kind','custom','Create my own course','Use a PDF, Word document or public syllabus link.')}
 <div id="own" ${d.kind==='custom'?'':'hidden'}>
 ${input('title','Course title')}${input('code','Course code','text','Example: DSA-2027')}${select('domain','Course type',[['general','General'],['programming','Programming']])}
 ${importPanel(d)}</div>`,
 ()=>`<p>Each section gets its own dates and lesson history.</p>
 ${input('term','Semester','text','Even 2026–27','maxlength="60"')}
 <div class="pair">${input('count','Number of sections','number','','min="1" max="26"')}${input('size','Students per section · optional','number','90','min="1" max="9999"')}</div>
 ${input('names','Section names in order · optional','text','CSE 1, CSE 2, IT')}
 <p>Leave names blank to use A, B, C and so on. Student access is limited to sections A–C of the DSA template.</p>`,
 ()=>`<p>Set your academic calendar first. Leave dates, holidays and weekdays empty to schedule later.</p>
 <div class="pair">${input('start','First teaching day','date')}${input('end','Last teaching day','date')}</div>
 ${area('holidays','Holidays and breaks · one date per line','YYYY-MM-DD')}
 ${file('breaks','Import holiday dates · CSV or text','.csv,.txt')}
 ${input('duration','Default minutes for classes without times','number','','min="30" max="120"')}
 <p>Select days to set weekly times for each section. Classes repeat through the last teaching day, skipping holidays. Leave both times blank to schedule by date only.</p>
 ${keys().map((key,i)=>`<fieldset><legend>Section ${key} ${esc(lines(d.names)[i])}</legend>
 <div class="days">${[1,2,3,4,5,6,0].map(j=>check(key+j,weekdays[j])).join('')}</div>
 ${[1,2,3,4,5,6,0].map(j=>`<div class="slot-row" id="slot-${key+j}" hidden><b>${weekdays[j]}</b>
 ${input(key+j+'Start','Start','time')}${input(key+j+'End','End','time')}</div>`).join('')}
 <output id="preview-${key}"></output></fieldset>`).join('')}`,
 ()=>`<p>These preferences guide new lessons. You can change them later.</p>
 ${select('pedagogy','Teaching approach',pedagogies)}${select('guidance','Student guidance',autonomyOptions)}
 ${d.kind==='custom'&&d.domain==='general'?'':select('language','Teaching language',['Python','C','C++','Java','JavaScript'].map(l=>[l,l]))}
 ${area('notes','Teaching preferences · optional','Use short examples and hands-on activities.')}
 ${area('materials','Reusable resources · one per line','Resource titles or authorized links')}`,
 ()=>`<p>${esc(d.term)} · ${esc(d.count)} ${Number(d.count)===1?'section':'sections'}</p>
 ${keys().map(k=>`<p>Section ${k} · ${classCount(scheduleFor(d,k).length,'scheduled ')}<br>${Object.entries(weeklySlots(d,k)).map(([j,t])=>weekdays[j]+' '+esc(t.start)+'–'+esc(t.end)).join(' · ')}</p>`).join('')}
 ${d.kind==='template'?`<p>Choose a preference now. Connect from Today after choosing a teaching date. Each connection requires your permission and lasts up to 30 minutes.</p>
 ${radio('assistant','Claude','Claude','Plan a private lesson using MCP.')}
 ${radio('assistant','ChatGPT','ChatGPT','Requires a compatible ChatGPT account.')}
 ${radio('assistant','skip','Skip for now','Prepare lessons manually.')}`:'<p>Manual planning is available for your course. Connected assistants currently support the DSA template.</p>'}`
 ];
 // Serialize revision-based writes and skip superseded drafts still in the queue.
 let pending=Promise.resolve(),latest=0;
 function queueSave(snapshot,finish=false){
  const id=++latest;
  const status=screen.querySelector('#draft-status');
  delete status.dataset.edited;
  status.textContent=finish?'Saving setup…':'Saving progress…';
  pending=pending.then(async()=>{
   if(id!==latest)return;
   try{
    await save(snapshot);
    if(id===latest)status.textContent=finish||status.dataset.edited?'':'Progress saved';
    return true;
   }catch(error){
    if(id===latest)status.textContent='Save not confirmed. '+error.message+' Keep this tab open and retry.';
    return false;
   }
  });
  return pending;
 }
 function draw(){
  screen.innerHTML=`<form id="welcome" novalidate><div class="steps" aria-hidden="true">${titles.map((_,i)=>'<i class="'+(i<step?'current':'')+'"></i>').join('')}</div>
  <small>STEP ${step} OF 5</small><h1 tabindex="-1">${step===5&&d.kind==='custom'?'Review your setup':titles[step-1]}</h1>
  ${pages[step-1]()}<div role="status" class="small" id="draft-status"></div><div role="status" id="feedback"></div>
  <div class="foot">${step>1?'<button type="button" class="secondary" value="back">Back</button>':''}<button type="button" class="link" value="later">Save for later</button><button class="primary" type="submit">${step===5?'Finish setup':'Continue'}</button></div></form>`;
  const form=screen.querySelector('form'),feedback=form.querySelector('#feedback');
  form.querySelector('h1').focus();
  let outline;
  if(step===1){
   mountImport(form);
   const preview=form.querySelector('#template-preview');
   preview.ontoggle=()=>{
    if(preview.open&&!outline)outline=mountEditor(preview.querySelector('.outline-editor'),d.outline?JSON.parse(d.outline):{modules:course.modules,frozen:false});
   };
  }
  const read=()=>{
   for(const el of form.elements){
    if(!el.name||el.type==='radio'&&!el.checked)continue;
    d[el.name]=el.type==='checkbox'?el.checked:el.value;
   }
   if(step===1){
    form.querySelector('#own').hidden=d.kind!=='custom';
    form.querySelector('#template-preview').hidden=d.kind!=='template';
    if(outline)d.outline=JSON.stringify(outline());
   }
   if(step===3)for(const k of keys()){
    weekdays.forEach((_,j)=>form.querySelector('#slot-'+k+j).hidden=!d[k+j]);
    const out=form.querySelector('#preview-'+k);
    try{weeklySlots(d,k);const days=scheduleFor(d,k);out.textContent=days.length?classCount(days.length)+' · '+days[0]+' to '+days.at(-1):'Schedule later';}
    catch(e){out.textContent=e.message;}
   }
  };
  read();
  form.oninput=e=>{
   const status=form.querySelector('#draft-status');
   status.dataset.edited='yes';
   if(status.textContent==='Progress saved')status.textContent='';
   if(e.target.name==='syllabus')form.elements.verified.checked=false;read();feedback.textContent='';};
  form.onchange=async e=>{
   read();
   const f=e.target.files?.[0];
   if(!f||e.target.id!=='breaks')return;
   try{
    if(f.size>50000)throw Error('Use a text file under 50 KB.');
    const text=await f.text();
    if(!form.isConnected)return;
    form.elements.holidays.value=importDates(text).join('\n');
    read();feedback.textContent='Imported. Review before continuing.';
   }catch(err){feedback.textContent=err.message;}
  };
  async function advance(action){
   if(form.inert||!form.isConnected)return;
   read();
   try{
    if(action==='next'){
     const next=buildSetup(store,d,step);
     if(step===5){if(next.outline?.frozen&&!confirm('Freeze required topics for every section? You can still add optional topics.'))return;form.inert=true;
      if(!await queueSave(next,true)){form.inert=false;return;}
      document.body.classList.remove('onboarding');done(next);return;}
    }
    const target=step+(action==='back'?-1:action==='next'?1:0);
    const snapshot={...store,onboarding:{...d,step:target}};
    if(action==='later'){
     form.inert=true;
     feedback.textContent='';
     if(await queueSave(snapshot))feedback.textContent='Saved. You can sign out and resume here later.';
     form.inert=false;
     return;
    }
    step=target;draw();window.scrollTo(0,0);
    queueSave(snapshot);
   }catch(err){feedback.textContent=err.message;}
  }
  form.onsubmit=e=>{e.preventDefault();advance('next');};
  for(const b of form.querySelectorAll('.foot button[type=button]'))b.onclick=()=>advance(b.value);
 }
 draw();
}
