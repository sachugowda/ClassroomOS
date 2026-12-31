import {icon} from './workspace.mjs';
import {HOST_KEY,STUDENT_KEY,request} from './live-client.mjs';
import {startActivity,activityPrompt,predict,advanceActivity} from './activities.mjs';
import {activityPanel} from './teaching-ui.mjs';
import {ARRAY_CODE_ID,COMPLEXITY_ID,GROWTH_MODELS,runArrayChallenge,compareGrowth} from './dsa-labs.mjs';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pilot=Boolean($('logout'));
const faculty=new URLSearchParams(location.search).get('role')==='faculty',storageKey=faculty?HOST_KEY:STUDENT_KEY;
document.querySelector('.mark').innerHTML=icon('layers');
document.body.classList.add(faculty?'faculty-room':'learner-room');
let key='',state=null,busy=false,online=false,tools={},renderedIndex=-2,renderedStatus='',polling=false, generation=0;
try{key=sessionStorage.getItem(storageKey)||'';}catch{}
$('faculty-workspace-link').hidden=!faculty;
if(faculty&&pilot)$('live-notice').insertAdjacentHTML('afterend','<p class="small"><a href="/#edit-syllabus" target="_blank" rel="noopener">Add an optional DSA topic</a> · Opens separately. This live lesson stays unchanged.</p>');
$('live-title').textContent=faculty?'Faculty live control':'Join classroom';
const label=s=>({'not-reported':'No report',working:'Working',help:'Needs help',finished:'Finished (reported)',explain:'Explain',practice:'Hands-on practice',independent:'Independent check',waiting:'Waiting',active:'Live',paused:'Paused',ended:'Ended'}[s]??s);
const notice=(message,error=false)=>{$('live-notice').innerHTML=message?'<div class="notice'+(error?' error':'')+'">'+esc(message)+'</div>':'';};
const button=(action,title,disabled=false,cls='secondary')=>'<button type="button" class="'+cls+'" data-live="'+action+'"'+(disabled?' disabled':'')+'>'+esc(title)+'</button>';
const content=s=>'<h2>'+esc(s.title)+'</h2><span class="badge">'+esc(label(s.kind))+'</span>'+s.content.map(([name,value])=>'<h3 class="live-field">'+esc(name)+'</h3><p class="multiline">'+esc(value)+'</p>').join('');
function connectForm(){
 $('live-screen').innerHTML=faculty?'<section class="card"><h2>No faculty room in this tab</h2><p>Open a saved approved lesson package in Session Studio and launch a demo.</p><a href="/">Return to faculty workspace</a></section>':'<section class="card"><h2>Enter your room code</h2><p>Ask your faculty for the demo code. '+(pilot?'Use a room for your enrolled section.':'A temporary learner label is assigned automatically.')+'</p><form id="join-form"><label for="join-code">Room code</label><input id="join-code" type="text" required maxlength="10" autocomplete="off" autocapitalize="characters"><div class="actions"><button class="primary">Join room</button></div></form></section>';
}
function header(s){return '<div class="row live-context"><div><strong>'+esc(s.course)+' · Section '+esc(s.section)+'</strong><div class="small">'+esc(s.date)+'</div></div><span class="badge">'+esc(label(s.status))+'</span></div>';}
function host(s){
 const stage=s.current;
 const roster=[...s.students].sort((a,b)=>Number(b.status==='help')-Number(a.status==='help'));
 const groups=['finished','working','help','not-reported'].map(status=>({status,count:roster.filter(x=>x.status===status).length}));
 const open=$('reports-history')?.open,scroll=$('class-list')?.scrollTop??0;
 const controls=(s.status==='waiting'?button('start','Start class',!online,'primary'):'')+
  (s.status==='active'?button('pause','Pause',!online):'')+
  (s.status==='paused'?button('resume','Resume',!online,'primary'):'')+
  (s.status==='active'&&s.next?button('advance','Release next step',!online,'primary'):'');
 const title=stage?stage.title:s.status==='ended'?'Class ended':'Ready to teach';
 const publicStep=stage&&s.status==='active'?content(stage):'<h2>'+esc(label(s.status))+'</h2>';
 const sheet=$('projection');
 // Keep private reports covered even if another tab ends the class.
 if(sheet?.open&&sheet.dataset.revision!==String(s.revision)){
  $('projected-step').innerHTML=publicStep;sheet.dataset.revision=String(s.revision);
 }
 const note=pilot?'Students sign in at /login in a separate browser profile.':'Open the <a href="/live" target="_blank" rel="noopener">student join page</a> in another tab.';
 $('live-screen').innerHTML='<div class="host-heading"><div><div class="flex items-center gap-3"><span class="approved">'+esc(label(s.status))+'</span><span>Room <b class="room-id">'+esc(s.code)+'</b></span></div><h1>'+esc(title)+'</h1></div>'+
 '<div class="actions">'+(s.status==='active'?button('project','Projector',!online):'')+(s.status!=='ended'?button('end','End class',!online):'')+'</div></div>'+
 '<div class="host-grid"><div class="min-w-0"><section class="stage-box"><div class="block-title"><b class="accent">'+(stage?esc(label(stage.kind)):'Room code')+'</b><span class="small">Step '+Math.max(0,s.index+1)+' of '+s.total+'</span></div>'+
 '<div class="step-body">'+(s.status==='ended'?'<h2>Class ended</h2><p>Review the reports below before leaving.</p>':stage?
 stage.content.map(([k,v])=>'<h3>'+esc(k)+'</h3><p class="multiline">'+esc(v)+'</p>').join('')+
 (stage.tools.length?'<div id="demo-tools"></div>':''):'<p class="live-code">'+esc(s.code)+'</p><p>'+note+'</p><p class="small">Students see the first topic when you start class.</p>')+'</div>'+
 (controls?'<div class="actions controls">'+controls+'</div>':'')+'</section>'+
 (s.next&&s.status!=='ended'?'<div class="next-row">'+icon('book')+'<div><small>Next · '+esc(label(s.next.kind))+'</small>'+esc(s.next.title)+'</div></div>':'')+
 '<details class="planning" id="reports-history" '+(open||s.status==='ended'?'open':'')+'><summary>Session summary</summary>'+s.reports.slice(0,s.index+1).filter(x=>x.kind!=='explain').map(x=>'<div class="row"><div>'+esc(x.title)+'<small>'+esc(label(x.kind))+'</small></div><strong>'+x.finished+' reported</strong></div>').join('')+'</details></div>'+
 '<section class="progress-side"><div class="block-title"><h2>Class progress</h2><span class="small">'+roster.length+' joined</span></div><div class="distribution" aria-hidden="true">'+groups.filter(g=>g.count).map(g=>'<span class="'+g.status+'" data-count="'+g.count+'"></span>').join('')+'</div>'+
 groups.map(g=>'<div class="count-row"><i class="'+g.status+'"></i><span class="flex-1">'+esc(label(g.status))+'</span><b>'+g.count+'</b></div>').join('')+
 '<p class="small">Self-reported for this step</p><h2 class="requests">Help requests</h2><div id="class-list" class="live-roster">'+
 (!groups[2].count?'<p class="small">No open requests</p>':'')+
 roster.map((x,j)=>(j===groups[2].count?'<h3>Other learners</h3>':'')+'<div class="row"><strong>'+esc(x.label)+'</strong><span class="status '+(x.status==='help'?'partial':x.status==='finished'?'complete':'')+'">'+esc(label(x.status))+'</span></div>').join('')+'</div></section></div>';
 $('class-list').scrollTop=scroll;
 document.querySelectorAll('[data-count]').forEach(el=>el.style.flexGrow=el.dataset.count);
 if($('demo-tools')){
  if(renderedIndex!==s.index)tools={};
  renderedIndex=s.index;
  renderTools();
 }
 $('live-title').textContent=s.course.toUpperCase()+' · Section '+s.section+' · '+s.date;
}
function student(s){
 $('live-title').textContent='Student classroom';
 const changed=s.index!==renderedIndex||s.status!==renderedStatus;
 if(s.index!==renderedIndex)tools={};
 if(changed||!$('student-status')){
  $('stage-announcement').textContent=s.status==='active'&&s.current?'Step '+(s.index+1)+': '+label(s.current.kind)+' — '+s.current.title:label(s.status);
  $('live-screen').innerHTML=header(s)+'<section class="card"><div class="row"><strong>'+esc(s.label)+'</strong><span class="small">Step '+Math.max(0,s.index+1)+' of '+s.total+'</span></div><div class="actions">'+button('leave','Leave / join another room')+'</div><div id="student-status">'+(s.status==='waiting'?'<h2>Waiting for faculty</h2><p>Your lesson will appear when class begins.</p>':s.status==='ended'?'<h2>Class ended</h2><p>Thank you for participating.</p>':s.status==='paused'?'<h2>Class paused</h2><p>Wait for faculty to resume. Your practice in this tab is retained while paused. Refreshing the page resets your exercise, but the reported status remains.</p>':s.current?content(s.current):'')+'</div><div id="live-tools"></div><div id="report-controls"></div></section>';
  if(s.status==='active')renderTools();
 }
 renderedIndex=s.index;renderedStatus=s.status;
 const reports=$('report-controls');
 if(reports)reports.innerHTML=s.status==='active'&&['practice','independent'].includes(s.current?.kind)?'<div class="live-report"><h3>Tell faculty how you are doing</h3><p class="small">Current report: '+esc(label(s.progress))+'. Refreshing resets local exercises, not this report.</p><div class="actions">'+button('working','I am working',!online)+button('help','I need help',!online)+button('finished','I finished the task',!online,'primary')+'</div></div>':'';
 if($('live-tools'))$('live-tools').inert=!online||s.status!=='active';
}
function renderTools(){
 const node=$(faculty?'demo-tools':'live-tools');if(!node)return;
 node.innerHTML=(state.current?.tools??[]).map(id=>activityPanel(tools[id]??(tools[id]=startActivity(id)))).join('');
 node.inert=!online||state.status!=='active';
}
function render(){
 if(!state){connectForm();return;}
 if(faculty)host(state);else student(state);
}
function accept(next){if(next.role!==(faculty?'faculty':'student'))throw new Error('Wrong classroom role.');const changed=JSON.stringify(next)!==JSON.stringify(state)||!online;state=next;online=true;if(changed){const focused=document.activeElement?.dataset?.live;
 const demo=$('demo-tools');
 const sameStage=faculty&&demo&&demo.dataset.step===String(next.index)&&demo.dataset.status===next.status;
 const active=demo?.contains(document.activeElement)?document.activeElement:null;
 const offset=demo?.parentElement.scrollTop;
 render();
 if($('demo-tools')){
  if(sameStage){$('demo-tools').replaceWith(demo);demo.inert=!online||next.status!=='active';demo.parentElement.scrollTop=offset;active?.focus({preventScroll:true});}
  $('demo-tools').dataset.step=String(next.index);$('demo-tools').dataset.status=next.status;
 }
 if(focused)document.querySelector('[data-live="'+focused+'"]:not(:disabled)')?.focus();}}
async function poll(){
 if(!key||busy||polling)return;polling=true;const version=generation;
 try{const next=await request('state',{token:key});if(!busy&&version===generation){const recovered=!online;accept(next);if(recovered)notice('');}}
 catch(err){if(version!==generation)return;online=false;if(err.status===401){state=null;key='';tools={};renderedIndex=-2;renderedStatus='';$('stage-announcement').textContent='';try{sessionStorage.removeItem(storageKey);}catch{}render();notice('Room access expired or the server restarted.',true);}else{render();notice('Connection interrupted. Waiting to reconnect; controls disabled.',true);}}
 finally{polling=false;}
}
$('live-screen').addEventListener('submit',async e=>{
 e.preventDefault();if(faculty||busy||e.target.id!=='join-form')return;
 busy=true;try{const result=await request('join',{body:{code:$('join-code').value.trim().toUpperCase()}});sessionStorage.setItem(storageKey,result.token);key=result.token;accept(await request('state',{token:key}));notice('Joined room.');}catch(err){notice(err.message,true);}finally{busy=false;}
});
$('live-screen').addEventListener('input',e=>{
 const el=e.target,id=el.dataset.lab,t=tools[id];if(!t||!online||state?.status!=='active')return;
 if(el.id==='lab-source')t.source=el.value.slice(0,500);
 else if(el.id==='lab-prediction')t.prediction=el.value.slice(0,8);
 else if(el.id==='growth-size')t.size=Number(el.value);
 else if(GROWTH_MODELS.some(m=>m.id===el.dataset.model))t.predictions[el.dataset.model]=el.value;
 else return;
 t.result=null;t.error='';const old=$('activity-feedback-'+id);if(old){old.hidden=true;old.closest('.growth-workspace,.coding-lab')?.classList.remove('has-results');}
});
$('live-screen').addEventListener('click',async e=>{
 const b=e.target.closest('[data-live],[data-action]');if(!b||busy)return;
 if(!faculty&&b.dataset.live==='leave'){
  if(!confirm('Leave this room? Your reported progress remains available to faculty.'))return;
  generation++;key='';state=null;online=false;tools={};$('stage-announcement').textContent='';renderedIndex=-2;renderedStatus='';
  try{sessionStorage.removeItem(storageKey);}catch{}render();notice('You left the room.');$('join-code')?.focus();return;
 }
 if(!online||!state)return;
 if(b.dataset.live==='project'&&faculty&&state.status==='active'){
  $('projected-step').innerHTML=content(state.current);
  $('projection').dataset.revision=String(state.revision);
  $('projection').showModal();return;
 }
 if(b.dataset.action&&state.status==='active'){
  const id=b.dataset.tool,t=tools[id];if(!t||!state.current?.tools.includes(id))return;
  try{
   switch(b.dataset.action){
    case 'activity-reset':tools[id]=startActivity(id);break;
    case 'activity-predict':tools[id]=predict(t,activityPrompt(t)?.choices[Number(b.dataset.choice)]);break;
    case 'activity-next':tools[id]=advanceActivity(t);break;
    case 'lab-run':if(id!==ARRAY_CODE_ID)return;t.result=null;t.error='';try{t.result=runArrayChallenge(t.source,t.prediction);}catch(err){t.error=err.message;}break;
    case 'lab-compare':if(id!==COMPLEXITY_ID)return;t.result=null;t.error='';try{t.result={size:t.size,rows:compareGrowth(t.size,t.predictions)};}catch(err){t.error=err.message;}break;
    default:return;
   }
   renderTools();($('activity-feedback-'+id)??$('activity-question-'+id)??$('lab-source')??$('growth-size'))?.focus();
  }catch(err){notice(err.message,true);}return;
 }
 const action=b.dataset.live;if(!action)return;
 if(action==='end'&&!confirm('End this class? Learners will no longer have access to the current activity.'))return;
 busy=true;generation++;b.disabled=true;try{
  const next=await request(faculty?'control':'progress',{token:key,body:faculty?{action,revision:state.revision}:{status:action,revision:state.revision,index:state.index}});
  accept(next);notice(faculty?'':'Report sent to faculty.');
 }catch(err){notice(err.message,true);if(err.status!==409)online=false;render();}finally{busy=false;if(b.isConnected&&online)b.disabled=false;poll();}
});
connectForm();poll();setInterval(poll,1500);
