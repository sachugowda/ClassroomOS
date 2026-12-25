import {HOST_KEY,STUDENT_KEY,request} from './live-client.mjs';
import {startActivity,activityPrompt,predict,advanceActivity} from './activities.mjs';
import {activityPanel} from './teaching-ui.mjs';
import {ARRAY_CODE_ID,COMPLEXITY_ID,GROWTH_MODELS,runArrayChallenge,compareGrowth} from './dsa-labs.mjs';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pilot=Boolean($('logout'));
const faculty=new URLSearchParams(location.search).get('role')==='faculty',storageKey=faculty?HOST_KEY:STUDENT_KEY;
let key='',state=null,busy=false,online=false,tools={},renderedIndex=-2,renderedStatus='',polling=false, generation=0;
try{key=sessionStorage.getItem(storageKey)||'';}catch{}
$('faculty-workspace-link').hidden=!faculty;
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
 const counts=Object.fromEntries(['not-reported','working','help','finished'].map(k=>[k,s.students.filter(x=>x.status===k).length]));
 $('live-screen').innerHTML=header(s)+'<div class="grid two"><section class="card"><h2>Room code</h2><p class="live-code">'+esc(s.code)+'</p><p class="small">'+(pilot?'Students sign in at /login using a separate browser profile on this computer.':'Open the <a href="/live" target="_blank" rel="noopener">student join page</a> in a separate tab on this computer.')+' '+s.students.length+' joined. This count does not verify attendance.</p></section><section class="card"><h2>Faculty controls</h2><p>Step '+Math.max(0,s.index+1)+' of '+s.total+(s.next?' · Next: '+esc(label(s.next.kind))+' — '+esc(s.next.title):'')+'</p><div class="actions">'+button('start','Start class',s.status!=='waiting'||!online,'primary')+button('pause','Pause',s.status!=='active'||!online)+button('resume','Resume',s.status!=='paused'||!online)+button('advance','Release next step',s.status!=='active'||s.index===s.total-1||!online,'primary')+button('end','End class',s.status==='ended'||!online)+'</div></section></div>'+
 (s.current?'<section class="card"><h2>Current released step</h2>'+content(s.current)+'</section>':'<section class="card"><h2>Waiting to start</h2><p>Nothing from the lesson is released to students yet.</p></section>')+
 '<section class="card"><h2>Student reports</h2><p class="small">Only explicit reports for the current step. No report does not mean a learner is struggling or absent.</p><div class="live-metrics">'+Object.keys(counts).map(k=>'<div><span class="small">'+esc(label(k))+'</span><strong>'+counts[k]+'</strong></div>').join('')+'</div><div class="live-roster">'+(s.students.length?[...s.students].sort((a,b)=>Number(b.status==='help')-Number(a.status==='help')).map(x=>'<div class="row"><strong>'+esc(x.label)+'</strong><span class="status '+(x.status==='help'?'partial':x.status==='finished'?'complete':'')+'">'+esc(label(x.status))+'</span></div>').join(''):'<p class="muted-text">No participants joined yet.</p>')+'</div></section>'+
 '<section class="card"><h2>Session summary</h2><p class="small">Reported completion by step, not independent performance.</p>'+s.reports.slice(0,s.index+1).filter(x=>x.kind!=='explain').map(x=>'<div class="row"><div>'+esc(x.title)+'<div class="small">'+esc(label(x.kind))+'</div></div><strong>'+x.finished+' reported</strong></div>').join('')+'</section>';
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
 const node=$('live-tools');if(!node)return;
 node.innerHTML=(state.current?.tools??[]).map(id=>activityPanel(tools[id]??(tools[id]=startActivity(id)))).join('');
 node.inert=!online||state.status!=='active';
}
function render(){
 if(!state){connectForm();return;}
 if(faculty)host(state);else student(state);
}
function accept(next){if(next.role!==(faculty?'faculty':'student'))throw new Error('Wrong classroom role.');const changed=JSON.stringify(next)!==JSON.stringify(state)||!online;state=next;online=true;if(changed){const focused=document.activeElement?.dataset?.live;render();if(focused)document.querySelector('[data-live="'+focused+'"]:not(:disabled)')?.focus();}}
async function poll(){
 if(!key||busy||polling)return;polling=true;const version=generation;
 try{const next=await request('state',{token:key});if(!busy&&version===generation){const recovered=!online;accept(next);if(recovered)notice('Connected.');}}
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
 if(b.dataset.action&&!faculty&&state.status==='active'){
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
  accept(next);notice(faculty?'Classroom updated.':'Report sent to faculty.');
 }catch(err){notice(err.message,true);if(err.status!==409)online=false;render();}finally{busy=false;poll();}
});
connectForm();poll();setInterval(poll,1500);
