import {timeRange,timeFor,durationFor,protectLengths} from './clock.mjs';
import {importPanel,mountImport} from './course-import.mjs';
import {mountEditor} from './syllabus-editor.mjs';
import {baseCourse,withOutline} from './course-profile.mjs';
import {onboard} from './onboarding.mjs';
import {changeDate,weekdays} from './timetable.mjs';
import {activeKeys,configure,pilotSection} from './sections.mjs';
import {sectionSetup,planningPanel,planningAction} from './faculty-start.mjs';
import {assistantPanel,exchange} from './assistant-link.mjs';
import {downloadPowerPoint} from './powerpoint.mjs';
import {diagramHtml,formats,resourceControls,generateDraft,reviewDraft,downloadSlides} from './lesson-resources.mjs';
import {accountWorkspace} from './workspace-sync.mjs';
import {todayPage,icon,startingSection,classFinder} from './workspace.mjs';
import {launchLive} from './live-client.mjs';
import {ARRAY_CODE_ID,COMPLEXITY_ID,GROWTH_MODELS,runArrayChallenge,compareGrowth} from './dsa-labs.mjs';
import {activityTopic,ACTIVITY_CATALOG,startActivity,activityPrompt,predict,advanceActivity} from './activities.mjs';
import {presentationSlides} from './projector.mjs';
import {activityPanel} from './teaching-ui.mjs';
import {reuseLesson,ARTIFACT_FIELDS,FIELD_LABELS,PRIVATE_FIELDS,buildPackage,lessonAgenda,exportBrief,importPackage} from './faculty-studio.mjs';
import {DSA_ID,pedagogies,autonomyOptions,defaultGeneralProfile,courseFor,profileFor,sectionsFor,allTopics,createCourse,addCourse,setProfile,updateSection} from './course-profile.mjs';
import {makeSection,setDates,suggest,approve,saveDraft,discardDraft,complete,toggleCancellation,capacity,coverageStats,backlog} from './planner.mjs';
import {generateDates,importDates,prepareLesson,learnerContract} from './preparation.mjs';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const key='classroomos.demo.v1';
let store={A:makeSection(),B:makeSection(),C:makeSection()};
const remote=document.body?.dataset?.sync==='account'?accountWorkspace():null;
let local;
try{const saved=JSON.parse(localStorage.getItem(key)||'null');if(saved?.A&&saved?.B&&saved?.C)local=saved;}catch{}
const loaded=remote?await remote.open(local):local;
if(loaded)store=loaded;
let activeCourse=store.activeCourse===DSA_ID||Object.hasOwn(store.customCourses??{},store.activeCourse)?store.activeCourse:DSA_ID;
let section='A',view='overview',date='',draft=null,answer=null,slideIndex=0,activityStates={},studentLanguage='';
const course=()=>courseFor(store,activeCourse);
const topics=()=>allTopics(course());
const profile=()=>profileFor(store,activeCourse);
const prepared=(ids,language)=>prepareLesson(ids,language,topics(),profile());
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
function restoreSection(){
 section=startingSection(sectionsFor(store,activeCourse),today());
 $('section').value=section;
}
restoreSection();
const data=()=>sectionsFor(store,activeCourse)[section];
const contractFor=d=>learnerContract(data(),d,topics(),{courseId:activeCourse,sectionId:section});
const resetPractice=()=>{activityStates={};slideIndex=0;studentLanguage='';};
const stateFor=id=>activityStates[id]??(activityStates[id]=startActivity(id));
function approvedTool(id){
 const plan=view==='projector'?contractFor(date):view==='student'?(contractFor(date)??Object.values(data().plans).sort((a,b)=>a.date.localeCompare(b.date)).map(p=>contractFor(p.date)).find(Boolean)):null;
 return Boolean(plan?.activityIds.includes(id)&&(view!=='projector'||presentationSlides(plan,topics())[slideIndex]?.activityId===id));
}
function updateLabDraft(target){
 const id=target.dataset?.lab;
 if(![ARRAY_CODE_ID,COMPLEXITY_ID].includes(id)||!approvedTool(id))return false;
 const state=stateFor(id);
 if(id===ARRAY_CODE_ID&&target.id==='lab-source')state.source=target.value.slice(0,500);
 else if(id===ARRAY_CODE_ID&&target.id==='lab-prediction')state.prediction=target.value.slice(0,8);
 else if(id===COMPLEXITY_ID&&target.id==='growth-size')state.size=Number(target.value);
 else if(id===COMPLEXITY_ID&&GROWTH_MODELS.some(m=>m.id===target.dataset.model))state.predictions[target.dataset.model]=target.value;
 else return false;
 state.result=null;state.error='';const old=$('activity-feedback-'+id);if(old){old.hidden=true;old.closest('.growth-workspace,.coding-lab')?.classList.remove('has-results');}
 return true;
}
const topicName=id=>topics().find(t=>t.id===id)?.title??id;
const cards=(label,value,detail='')=>'<div class="card"><div class="muted-text">'+esc(label)+'</div><div class="metric">'+esc(value)+'</div><div class="small">'+esc(detail)+'</div></div>';
const msg=(message,error=false)=>{$('notice').innerHTML=message?'<div class="notice'+(error?' error':'')+'">'+esc(message)+'</div>':''};
async function persist(proposed){
 if(remote){await remote.save(proposed);store=proposed;return;}
 try{localStorage.setItem(key,JSON.stringify(proposed));}
 catch{throw new Error('Could not save: browser storage is unavailable or full. Your previous saved data is unchanged. Keep this page open and retry.');}
 store=proposed;
}
function save(next){
 const updated=updateSection(store,activeCourse,section,next);
 const sections=sectionsFor(updated,activeCourse);
 sections.lastSection=section;
 return persist(updated);
}
async function switchCourse(id){
 if(id!==DSA_ID&&!Object.hasOwn(store.customCourses??{},id))throw new Error('Unknown course.');
 await persist({...store,activeCourse:id});activeCourse=id;restoreSection();date='';draft=null;answer=null;resetPractice();render();
}
function move(next){if(next!==view){answer=null;resetPractice();}view=next;document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b.dataset.view===view));msg('');render();}
function nextSessionDate(){return data().dates.find(d=>d>=today()&&!data().cancelled.includes(d)&&data().plans[d]?.state!=='completed')??'';}
function updateDate(){const s=data();if(!s.dates.includes(date)||s.cancelled.includes(date)){date=s.dates.find(d=>d>=today()&&!s.cancelled.includes(d)&&s.plans[d]?.state!=='completed')??s.dates.find(d=>!s.cancelled.includes(d))??'';}return date;}
function overview(){
 const s=data(),next=nextSessionDate();
 return todayPage({s,next,section,topicName,coverage:coverageStats(s,topics()),capacity:capacity(s,today(),topics()),ready:contractFor(next)?.lessonItems?.length,canLaunch:!remote||activeCourse===DSA_ID&&pilotSection(section)})+(remote&&activeCourse===DSA_ID?planningPanel(s,section,today()):'')+(remote&&activeCourse===DSA_ID&&pilotSection(section)?'<div class="actions"><a class="secondary" href="/recap?section='+section+'">Class recap · Section '+section+'</a></div>':'')+classFinder(sectionsFor(store,activeCourse),topicName);
}
function calendar(){
 const s=data();
 const t=s.timetable;
 const selected=t?.days?.length?t.days:[1,3,5];
 const rows=[1,2,3,4,5,6,0].map(i=>`<div class="slot-row" id="weekly-${i}" ${selected.includes(i)?'':'hidden'}><b>${weekdays[i]}</b>
 <label>Start<input type="time" id="start-${i}" value="${esc(t?.slots?.[i]?.start)}"></label>
 <label>End<input type="time" id="end-${i}" value="${esc(t?.slots?.[i]?.end)}"></label></div>`).join('');
 return `<section class="card"><h2>Adjust Section ${section}</h2><p class="small">Changes only affect this section. Moving a class keeps its lesson. Cancel a date below to keep the option to restore it.</p>
 <div class="grid two"><label>Class to change<select class="full" id="change-from"><option value="">Add an extra class</option>${s.dates.filter(d=>!s.cancelled.includes(d)&&s.plans[d]?.state!=='completed').map(d=>'<option>'+esc(d)+'</option>').join('')}</select></label>
 <label>New date<input type="date" id="change-to"></label></div>
 <div class="grid two"><label>Start time<input type="time" id="change-start"></label><label>End time<input type="time" id="change-end"></label></div>
 <p class="small">These times apply once. Leave both blank to keep a moved class’s time or use the usual schedule for an extra class.</p>
 <button class="primary" data-action="adjust-date">Save date for Section ${section}</button></section>`+
 '<section class="card"><h2>Build teaching calendar</h2><p class="muted-text">Generate a reviewable date list from your timetable. Exclusions apply to new dates only; remove or cancel existing dates separately.</p><div class="grid two"><div><label for="term-start">First teaching date</label><input type="date" id="term-start" value="'+esc(t?.start||today())+'"></div><div><label for="term-end">Last teaching date</label><input type="date" id="term-end" value="'+esc(t?.end)+'"></div></div><div class="weekdays">'+['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map((n,i)=>'<label class="check"><input type="checkbox" name="weekday" value="'+i+'" '+(selected.includes(i)?'checked':'')+'>'+n+'</label>').join('')+'</div>'+rows+'<label for="excluded">Holidays and other excluded dates (one per line)</label><textarea id="excluded" placeholder="YYYY-MM-DD">'+esc(t?.excluded?.join('\n'))+'</textarea><label>Fallback start time (optional)<input type="time" id="usual-time" value="'+esc(t?.time)+'"></label><div class="actions"><button class="primary" data-action="generate-dates">Generate dates for review</button></div><label for="date-file">Or import a single-column CSV or text date list</label><input type="file" id="date-file" accept=".csv,.txt,text/csv,text/plain"><p class="small">Use YYYY-MM-DD, optional date header. No files are uploaded.</p></section><section class="card"><h2>Teaching dates</h2><p class="muted-text">Enter the available dates for this section, one per line. Cancelled dates remain visible and are excluded from upcoming capacity.</p><form id="calendar-form"><label for="dates">Class dates (YYYY-MM-DD)</label><textarea id="dates" placeholder="2027-01-15">'+esc(s.dates.join('\n'))+'</textarea><div class="grid two"><div><label for="duration">Default duration (minutes)</label><input id="duration" type="number" min="30" max="120" required value="'+s.duration+'"></div><div><label for="language">Faculty teaching language</label><select class="full" id="language">'+(profile().domain==='general'?['Not applicable']:['Python','C','C++','Java','JavaScript']).map(l=>'<option'+(s.language===l?' selected':'')+'>'+l+'</option>').join('')+'</select></div></div><label for="section-materials">Reusable teaching resources (titles or authorized URLs, one per line)</label><textarea id="section-materials">'+esc(s.materials.join('\n'))+'</textarea><div class="actions"><button class="primary" type="submit">Save calendar</button><button class="secondary" type="button" data-action="sample">Fill example dates</button></div></form></section>'+
 '<section class="card"><h2>Calendar</h2>'+ (s.dates.length?s.dates.map(d=>'<div class="row calendar-row"><div><strong>'+esc(d)+' '+esc(timeFor(s,d))+'</strong><div class="small">'+(s.cancelled.includes(d)?'Cancelled':s.plans[d]?.state==='completed'?'Coverage recorded':s.plans[d]?.state==='approved'?'Approved session':s.plans[d]?.state==='draft'?'Draft saved':'Available')+'</div></div><button class="secondary" data-action="cancel" data-date="'+esc(d)+'" '+(s.plans[d]?.state==='completed'?'disabled':'')+'>'+ (s.cancelled.includes(d)?'Restore':'Cancel class')+'</button>'+(s.plans[d]?.state==='draft'?'<button class="secondary" data-action="discard-draft" data-date="'+esc(d)+'">Discard saved draft</button>':'')+'</div>').join(''):'<p class="muted-text">No dates added.</p>')+'</section>';
}
function packageStudio(plan,disabled){
 const pkg=plan.lessonPackage;
 const enabled=document.body?.dataset?.ai==='enabled'&&activeCourse===DSA_ID;
 return '<section class="card studio-package"><div class="studio-heading"><div><h2>Faculty teaching studio</h2><p class="muted-text">Prepare a topic-by-topic lesson: explain, explore, build and assess.</p></div><span class="badge">'+(pkg?(pkg.source==='faculty-import'?'Faculty import':pkg.source==='openai-draft'?'OpenAI draft':'Local template'):'Not prepared')+'</span></div>'+
 resourceControls(plan.resourceFormat??'mixed',enabled,disabled,activeCourse===DSA_ID)+
 '<div class="actions"><button type="button" class="primary" data-action="build-package"'+disabled+'>Build lesson package</button>'+(pkg?'<button type="button" class="secondary" data-action="review-draft"'+disabled+'>Review draft slides</button><button type="button" class="secondary" data-action="remove-package"'+disabled+'>Remove package</button>':'')+'</div>'+
 (remote&&activeCourse===DSA_ID&&pilotSection(section)?assistantPanel(disabled):'')+
 '<details class="studio-details"><summary>Use your own AI assistant</summary><p class="small">Only course scope, teaching preferences, classroom setup, language and duration are included in the brief. Review it before copying; do not include confidential data. Import replaces the current package and proposes new timing.</p><button type="button" class="secondary" data-action="export-brief"'+disabled+'>Prepare AI brief</button><label for="ai-brief">Copyable brief</label><textarea id="ai-brief" readonly placeholder="Prepare a brief to see it here."></textarea><label for="ai-response">Paste JSON response</label><textarea id="ai-response" maxlength="300000" placeholder="Paste the JSON object here"'+disabled+'></textarea><button type="button" class="secondary" data-action="import-package"'+disabled+'>Import lesson package</button></details>'+
 (pkg?'<p class="small">Review every field before approval. Faculty-only notes and expected evidence are excluded from Student preview. '+(remote?'They stay in the faculty workspace.':'They are stored locally in this browser.')+'</p>'+pkg.items.map((item,i)=>'<details class="studio-details topic-package" '+(i===0?'open':'')+'><summary>'+esc(topicName(item.topicId))+'</summary><div class="package-fields">'+ARTIFACT_FIELDS.map(f=>'<label for="package-'+i+'-'+f+'">'+esc(FIELD_LABELS[f])+(PRIVATE_FIELDS.includes(f)?' <span class="private-label">Faculty only</span>':'')+'</label><textarea id="package-'+i+'-'+f+'" maxlength="4000" rows="3" required'+disabled+'>'+esc(item[f])+'</textarea>').join('')+'</div></details>').join(''):'<p class="small">Select your topics above, then build a draft. Nothing is shared until you approve the session.</p>')+'</section>';
}
function readSessionPlan(fd){
 // Checkbox order follows the syllabus. Keep the author's sequence when the selection is unchanged.
 const checked=fd.getAll('topic');
 const topicIds=checked.length===draft.topicIds.length&&draft.topicIds.every(id=>checked.includes(id))?draft.topicIds:checked;
 const plan={...draft,resourceFormat:$('resource-format')?.value??'mixed',topicIds,materials:$('materials').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean),objectives:$('objectives').value.trim(),problem:$('problem').value.trim(),coding:$('coding').value.trim(),activity:$('activity').value.trim(),assessment:$('assessment').value.trim(),activityIds:fd.getAll('activity-tool'),rules:{hints:fd.has('hints'),solutions:fd.has('solutions'),externalResearch:fd.has('externalResearch')},phases:draft.phases.map((p,i)=>({...p,minutes:Number(fd.getAll('phase')[i])}))};
 if(draft.lessonPackage)plan.lessonPackage={...draft.lessonPackage,items:draft.lessonPackage.items.map((item,i)=>({topicId:item.topicId,...Object.fromEntries(ARTIFACT_FIELDS.map(f=>[f,$('package-'+i+'-'+f).value]))}))};
 return plan;
}
function reusableLessons(){
 const sources=sectionsFor(store,activeCourse);
 return activeKeys(sources).flatMap(key=>Object.values(sources[key].plans)
  .filter(p=>!sources[key].cancelled.includes(p.date))
  .map(plan=>({key,plan}))).sort((a,b)=>b.plan.date.localeCompare(a.plan.date));
}
function reusePanel(){
 if(data().plans[date])return '';
 const choices=reusableLessons();
 if(!choices.length)return '';
 return '<details class="card studio-scope"><summary>Reuse a saved lesson</summary>'+
  '<p class="small">Bring an earlier lesson into this date as an editable draft. Check section resources and timing before approval.</p>'+
  '<label for="reuse-source">Source lesson</label><select class="full" id="reuse-source">'+choices.map(({key,plan},i)=>
   '<option value="'+i+'">'+esc('Section '+key+' · '+plan.date+' · '+plan.topicIds.map(topicName).join(', ')+' · '+plan.state)+'</option>').join('')+
  '</select><div class="actions"><button type="button" class="secondary" data-action="reuse">Copy into draft</button></div></details>';
}
function session(){
 const s=data();updateDate();
 const dates=s.dates.filter(d=>!s.cancelled.includes(d));
 if(!dates.length) return '<section class="card"><h2>No available classroom sessions</h2><p>Add teaching dates in the calendar first.</p><button class="primary" data-action="calendar">Open calendar</button></section>';
 if(!draft||draft.date!==date) {
   if(s.plans[date]) draft=structuredClone(s.plans[date]);
   else {
     draft=suggest(s,date,topics());
     if(draft.topicIds.length) draft={...draft,...prepared(draft.topicIds,draft.language)};
   }
 }
 const disabled=draft.state==='completed'?' disabled':'';
 return '<section class="card"><label for="session-date">Session date</label><select class="full" id="session-date">'+dates.map(d=>'<option value="'+esc(d)+'"'+(d===date?' selected':'')+'>'+esc(d)+(timeFor(s,d)?' · '+esc(timeFor(s,d)):'')+'</option>').join('')+'</select><div class="actions"><button class="secondary" data-action="suggest"'+disabled+'>Suggest from pending syllabus</button><span class="badge" id="lesson-save-state">'+(s.plans[date]===undefined?'No saved lesson':JSON.stringify(s.plans[date])!==JSON.stringify(draft)?'Unsaved changes':'Saved · '+esc(draft.state))+'</span>'+(contractFor(date)?.lessonItems?.length?'<button class="primary" id="present-launch" data-action="present">Present approved lesson</button><button class="secondary" data-action="download-slides">Download slides (HTML)</button><button class="secondary" data-action="download-pptx">Download PowerPoint</button>'+(remote&&(!pilotSection(section)||activeCourse!==DSA_ID)?'':'<button class="secondary" data-action="launch-live">Open live classroom demo</button><a class="small" href="/live?role=faculty">Return to existing live room</a>'):'')+(s.plans[date]?.state==='draft'?'<button class="secondary" data-action="discard-draft" data-date="'+esc(date)+'">Discard saved draft</button>':'')+'</div><p class="small">Review student-facing slides and timing before approval. Downloads use the last approved version.</p><p class="small"><strong>Teaching approach:</strong> '+esc(pedagogies.find(x=>x[0]===profile().pedagogy)?.[1]??profile().pedagogy)+' · '+esc(autonomyOptions.find(x=>x[0]===profile().autonomy)?.[1]??'')+(profile().notes?' · '+esc(profile().notes):'')+'</p></section>'+
 reusePanel()+'<form id="session-form"><details class="card studio-scope"'+(draft.lessonPackage?'':' open')+'><summary>Learning objectives and topics <span class="small">· '+draft.topicIds.length+' selected</span></summary>'+course().modules.map(m=>'<h3>'+esc(m.name)+'</h3>'+m.topics.map(([id,name,minutes,optional])=>'<div class="row"><label class="check"><input type="checkbox" name="topic" value="'+id+'" '+(draft.topicIds.includes(id)?'checked':'')+disabled+'>'+esc(name)+(optional?' · Optional':'')+'</label><span class="tag">'+esc(s.coverage[id]??'pending')+' · '+minutes+'m</span></div>').join('')).join('')+'</details>'+
 packageStudio(draft,disabled)+
 (activeCourse===DSA_ID?'<section class="card"><h2>Interactive practice tools</h2><p class="small">Choose tools for selected topics, then approve the session. They are optional formative practice, not assessment.</p>'+ACTIVITY_CATALOG.map(a=>'<label class="check row"><input type="checkbox" name="activity-tool" value="'+a.id+'" '+((draft.activityIds??[]).includes(a.id)?'checked':'')+disabled+'><span><strong>'+esc(a.title)+'</strong><span class="small tool-description">'+esc(a.objective)+' · Topic: '+esc(topicName(a.topicId))+(a.id==='adt-stack'?' or Stacks':'')+'</span></span></label>').join('')+'</section>':'')+
  '<details class="card studio-scope"'+(draft.lessonPackage?'':' open')+'><summary>Session-wide learning summary'+(draft.lessonPackage?' <span class="small">· fallback fields</span>':'')+'</summary><p class="small">'+(draft.lessonPackage?'Topic package takes precedence in Student preview; these summary fields are retained as a fallback. ':'')+'Generate a starting point from your selected topics. This replaces the activity fields, not your topic choices, timing or policy.</p><div class="actions"><button type="button" class="secondary" data-action="prepare"'+disabled+'>Prepare from selected topics</button></div><label for="objectives">Learning objectives</label><textarea id="objectives"'+disabled+'>'+esc(draft.objectives??'')+'</textarea><label for="activity">Student activity</label><textarea id="activity"'+disabled+'>'+esc(draft.activity)+'</textarea><label for="problem">Applied problem / use case</label><textarea id="problem"'+disabled+'>'+esc(draft.problem??'')+'</textarea><label for="coding">'+(profile().domain==='programming'?'Coding assignment':'Applied assignment')+'</label><textarea id="coding"'+disabled+'>'+esc(draft.coding??'')+'</textarea><label for="assessment">Independent assessment</label><textarea id="assessment"'+disabled+'>'+esc(draft.assessment)+'</textarea></details>'+
 '<section class="card"><h2>Teaching resources</h2><p class="small">Reference titles or authorized URLs only; material contents are not uploaded or sent to AI.</p><label for="materials">Material references, one per line</label><textarea id="materials"'+disabled+'>'+esc(draft.materials.join('\n'))+'</textarea></section>'+
 '<section class="card"><h2>Session timing</h2><div class="phases">'+draft.phases.map((p,i)=>'<label class="phase">'+esc(p.name)+'<input type="number" min="0" max="120" required name="phase" value="'+p.minutes+'"'+disabled+'></label>').join('')+'</div><p class="small"><span id="time-summary" role="status">'+draft.phases.reduce((n,p)=>n+p.minutes,0)+' of '+durationFor(s,date)+' minutes planned</span></p></section>'+
 '<section class="card"><h2>Tutoring policy</h2><p class="small">Stored policy only — enforcement will be wired to the learning engine later.</p>'+[['hints','Allow hints'],['solutions','Allow complete solutions'],['externalResearch','Allow external research']].map(([k,n])=>'<label class="check row"><input type="checkbox" name="'+k+'" '+(draft.rules[k]?'checked':'')+disabled+'>'+n+'</label>').join('')+'<div class="actions">'+(draft.state==='draft'?'<button class="secondary" type="submit" name="intent" value="draft">Save draft</button>':'')+'<button class="primary" type="submit" name="intent" value="approve"'+disabled+'>Approve session</button></div></section></form>'+
 (s.plans[date]?.state==='approved'?'<section class="card"><h2>Record actual coverage</h2><p class="small">Use after class. This updates the syllabus backlog, not student mastery.</p><form id="coverage-form">'+s.plans[date].topicIds.map(id=>'<label>'+esc(topicName(id))+'<select class="full" name="'+id+'"><option value="pending">Not covered</option><option value="partial">Partially covered</option><option value="complete">Covered</option></select></label>').join('')+'<div class="actions"><button class="primary">Complete session</button></div></form></section>':'');
}
function syllabus(){
 const s=data();
 return '<section class="card"><h2>Course syllabus</h2><p class="muted-text">'+(activeCourse===DSA_ID?'Based on the CSE-2004 template.':'Faculty-reviewed, manually entered topic map.')+(course().source?' <a href="'+esc(course().source)+'">View syllabus reference</a>.':'')+'</p><p class="small">Optional topics are available for lessons and excluded from required coverage.</p><details id="outline-panel"><summary>Edit syllabus · '+(sectionsFor(store,activeCourse).outline?.frozen?'Required topics frozen':'Add or reorder topics')+'</summary><div class="outline-editor"></div></details></section>'+course().modules.map(m=>'<section class="card"><h2>'+esc(m.name)+'</h2>'+m.topics.map(([id,name,minutes,optional])=>{const st=s.coverage[id]??'pending';return '<div class="row"><div>'+esc(name)+(optional?' · Optional':'')+'<div class="small">Estimated '+minutes+' min</div></div><span class="status '+st+'">'+st+'</span></div>'}).join('')+'</section>').join('');
}
function student(){
 const s=data(),list=Object.values(s.plans).filter(p=>contractFor(p.date)).sort((a,b)=>a.date.localeCompare(b.date));
 const selected=list.find(p=>p.date===date)||list[0];
 const plan=selected?contractFor(selected.date):null;
 return '<div class="student"><section class="card"><span class="badge">Student preview · Section '+section+'</span><h2>Approved learning session</h2>'+
 (!plan?'<p>No approved session. Ask your faculty to approve one in Session Studio.</p>':'<p class="muted-text">'+esc(plan.date)+' · Prepared by faculty</p><label for="student-date">Approved session date</label><select class="full" id="student-date">'+list.map(p=>'<option'+(p.date===plan.date?' selected':'')+'>'+esc(p.date)+'</option>').join('')+'</select>'+plan.topicIds.map(id=>'<div class="task"><strong>'+esc(topicName(id))+'</strong></div>').join('')+
 (plan.materials.length?'<h3>Faculty resources</h3><p class="multiline">'+esc(plan.materials.join('\n'))+'</p>':'')+(plan.lessonItems?plan.lessonItems.map(item=>'<section class="student-topic"><h3>'+esc(topicName(item.topicId))+'</h3>'+[['objective','Learning objective'],['slides','Concept notes'],['example','Example'],['activity','Try it'],['assignment','Practice'],['exitTicket','Independent check']].map(([key,label])=>'<h4>'+esc(label)+'</h4><p class="multiline">'+esc(item[key])+'</p>'+(key==='activity'?(plan.activityIds??[]).filter(id=>activityTopic(id,plan.topicIds)===item.topicId).map(id=>activityPanel(stateFor(id))).join(''):'')).join('')+'</section>').join(''):(plan.objectives?'<h3>Learning objectives</h3><p class="multiline">'+esc(plan.objectives)+'</p>':'')+'<h3>Explore and practice</h3><p class="multiline">'+esc(plan.activity)+'</p>'+(plan.problem?'<h3>Apply your learning</h3><p class="multiline">'+esc(plan.problem)+'</p>':'')+(plan.coding?'<h3>'+(profile().domain==='programming'?'Coding challenge':'Applied assignment')+'</h3><p class="multiline">'+esc(plan.coding)+'</p>':'')+(plan.activityIds??[]).map(id=>activityPanel(stateFor(id))).join('')+'<h3>Check your understanding</h3><p class="multiline">'+esc(plan.assessment)+'</p>')+(profile().domain==='programming'?'<h3>Choose your coding language</h3><p class="small">Language preference for future general coding tasks; the optional array lab uses a bounded Python-style teaching subset.</p><select class="full" id="student-language" aria-label="Choose coding language">'+['Python','C','C++','Java','JavaScript'].map(l=>'<option'+(l===(studentLanguage||plan.language)?' selected':'')+'>'+l+'</option>').join('')+'</select>':'')+'')+'</section>'+
 (activeCourse===DSA_ID&&plan?.topicIds.includes('queues')?'<section class="card"><h2>Try a quick DSA activity</h2><p>Customers at a bank are served in the order they arrive. Which data structure matches that behavior?</p>'+['Stack','Queue','Binary tree'].map((v,i)=>'<button class="secondary answer" data-action="answer" data-answer="'+i+'">'+esc(v)+'</button>').join('')+
 (answer!==null?'<div class="task" role="status">'+(answer===1?'Correct! A queue serves the earliest arrival first (FIFO).':'Try again: which structure removes the earliest inserted item?')+'</div>':'')+
 '<p class="small">Example rule-based exercise. It is not an AI tutor, a recorded assessment, or a live student account.</p></section>':'')+'</div>';
}
function projector(){
 const plan=contractFor(date),slides=presentationSlides(plan,topics());
 if(!slides.length)return '<section class="card"><h2>No approved lesson package for this date</h2><button class="primary" data-action="exit-projector">Return to session studio</button></section>';
 slideIndex=Math.max(0,Math.min(slideIndex,slides.length-1));
 const slide=slides[slideIndex];
 return '<section class="projector-card'+(slide.kind==='activity'?' demo-slide':'')+'"><div class="projector-top"><span>'+esc(course().code)+' · Section '+esc(section)+' · '+esc(date)+'</span><button class="secondary" data-action="exit-projector">Exit presentation</button></div><div class="slide-stage"><span class="slide-label">'+esc(slide.label)+'</span><h2 tabindex="-1" id="slide-content">'+esc(slide.title)+'</h2>'+
 (slide.kind==='activity'?activityPanel(stateFor(slide.activityId)):diagramHtml(slide)+'<p class="slide-body multiline">'+esc(slide.body)+'</p>')+'</div><div class="projector-controls"><button class="secondary" data-action="slide-prev"'+(slideIndex===0?' disabled':'')+'>Previous</button><span role="status">Slide '+(slideIndex+1)+' / '+slides.length+'</span><button class="primary" data-action="slide-next"'+(slideIndex===slides.length-1?' disabled':'')+'>Next</button></div><p class="small projector-hint">Local presentation only · Use arrow keys or buttons · Esc to return · No student synchronization.</p></section>';
}
function selectOptions(options,selected){return options.map(([id,label])=>'<option value="'+esc(id)+'"'+(selected===id?' selected':'')+'>'+esc(label)+'</option>').join('');}
function profileFields(p,prefix,creating=false){
 return (creating?'<label for="'+prefix+'-domain">Course type</label><select class="full" id="'+prefix+'-domain"><option value="general">General / non-programming</option><option value="programming">Programming / computing</option></select>':'')+
 '<label for="'+prefix+'-pedagogy">Teaching approach</label><select class="full" id="'+prefix+'-pedagogy">'+selectOptions(pedagogies,p.pedagogy)+'</select><p class="small">For DSA, we recommend hands-on and problem-led exploration. For other subjects, choose an approach that fits the learning goals. This is a recommendation, not an AI inference.</p><label for="'+prefix+'-autonomy">Student guidance</label><select class="full" id="'+prefix+'-autonomy">'+selectOptions(autonomyOptions,p.autonomy)+'</select><label for="'+prefix+'-notes">Teaching preferences</label><textarea id="'+prefix+'-notes" maxlength="4000" placeholder="Examples, teaching strategies, accessibility preferences">'+esc(p.notes)+'</textarea>';
}
function needsSetup(){
 return remote && !store.dsaProfile && !store.sectionCount && !Object.keys(store.customCourses??{}).length &&
  activeKeys(store).every(key=>!store[key].dates.length && !store[key].materials.length && !Object.keys(store[key].coverage).length && !Object.keys(store[key].plans).length);
}
function setup(){
 const courses=[[DSA_ID,'CSE-2004 — Data Structures and Algorithms'],...Object.entries(store.customCourses??{}).map(([id,r])=>[id,r.course.code+' — '+r.course.title])];
 return '<section class="card"><h2>Course workspace</h2><button class="secondary" data-action="syllabus">Review and edit syllabus</button><label for="course-select">Active course</label><select class="full" id="course-select">'+selectOptions(courses,activeCourse)+'</select><p class="small">Courses and sections have separate calendars, lesson plans and coverage. Existing DSA data is preserved.</p></section>'+
 sectionSetup(sectionsFor(store,activeCourse),section)+
 '<section class="card"><h2>Teaching profile</h2><p class="muted-text">Set how you want to teach '+esc(course().title)+'. New lesson templates use your selected approach and guidance level; saved plans are not rewritten.</p><form id="profile-form">'+profileFields(profile(),'profile')+'<div class="actions"><button class="primary">Save teaching profile</button></div></form></section>'+
 '<section class="card"><h2>Create another course</h2><p class="small">Use a syllabus you have permission to share. Check the extracted topics before creating the course.</p><form id="new-course-form"><div class="grid two"><div><label for="course-code">Course code</label><input type="text" id="course-code" maxlength="30" required placeholder="CSE-2004-B"></div><div><label for="course-title">Course title</label><input type="text" id="course-title" maxlength="150" required></div></div>'+importPanel({},Boolean(remote))+profileFields(defaultGeneralProfile,'new',true)+'<div class="actions"><button class="primary">Create course</button></div></form></section>';
}
function readProfile(prefix,domain){return {pedagogy:$(prefix+'-pedagogy').value,autonomy:$(prefix+'-autonomy').value,notes:$(prefix+'-notes').value,domain};}
const titles={setup:'Course setup',overview:'Today',schedule:'Academic calendar',session:'Session studio',syllabus:'Syllabus coverage',student:'Student preview',projector:'Classroom presentation'};
function render(){
 document.body?.classList.toggle('projector-mode',view==='projector');
 const groups=sectionsFor(store,activeCourse);
 $('section').innerHTML=selectOptions(activeKeys(groups).map((k,i)=>[k,groups.sectionLabels?.[i]?k+' · '+groups.sectionLabels[i]:k]),section);
 $('section').value=section;
 $('view-title').textContent=titles[view];
 if($('today-label'))$('today-label').textContent=view==='overview'?new Date().toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'}):'';
 if($('course-name'))$('course-name').textContent=course().title;
 if($('course-code-display'))$('course-code-display').textContent=[course().code,groups.semester].filter(Boolean).join(' · ');
 $('screen').innerHTML=({overview,setup,schedule:calendar,session,syllabus,student,projector})[view]();
 if(view==='setup'&&$('new-course-form'))mountImport($('new-course-form'));
 if(view==='syllabus'&&$('outline-panel')){
  const panel=$('outline-panel'),id=activeCourse;
  const original=groups.outline??{modules:course().modules,frozen:false};
  mountEditor(panel.querySelector('.outline-editor'),original,groups,async outline=>{
   await persist(withOutline(store,id,outline));
   draft=null;render();msg('Syllabus saved for all sections. Lesson plans and coverage retained.');
  },baseCourse(store,id).modules);
 }
 // CSP permits only external scripts; set progress bar widths through safe DOM style properties.
 document.querySelectorAll('.progress span').forEach(el=>{const w=el.dataset.width;if(w)el.style.width=w});
}
const icons={overview:'today',setup:'book',schedule:'clock',session:'edit',syllabus:'chart',student:'student'};
document.querySelectorAll('nav button,nav a').forEach(el=>el.insertAdjacentHTML('afterbegin',icon(icons[el.dataset.view]??'screen')));
const logo=document.querySelector('.mark');if(logo)logo.innerHTML=icon('layers');
document.querySelector('nav').addEventListener('click',e=>{const b=e.target.closest('[data-view]');if(b)move(b.dataset.view)});
$('section').addEventListener('change',e=>{section=e.target.value;date='';draft=null;answer=null;resetPractice();msg('');render()});
$('screen').addEventListener('input',e=>{
 if(view==='schedule'&&e.target.name==='weekday')$('weekly-'+e.target.value).hidden=!e.target.checked;
 if(view==='schedule'&&!['change-from','change-to','change-start','change-end'].includes(e.target.id)&&$('calendar-form'))$('calendar-form').dataset.dirty='yes';
 if(e.target.form?.id==='session-form'&&$('lesson-save-state')&&e.target.id!=='ai-response')
  $('lesson-save-state').textContent='Unsaved changes';
 if(e.target.name==='phase'){
  const total=[...document.querySelectorAll('input[name=phase]')].reduce((n,el)=>n+Number(el.value),0);
  const diff=durationFor(data(),date)-total;
  $('time-summary').textContent=total+' of '+durationFor(data(),date)+' minutes planned'+(diff?' · '+Math.abs(diff)+(diff>0?' minutes left':' minutes over'):'');
 }
 updateLabDraft(e.target);
});
$('screen').addEventListener('change',async e=>{
 if(updateLabDraft(e.target))return;
 if(e.target.id==='student-language'){studentLanguage=e.target.value;return;}
 if(['session-date','student-date'].includes(e.target.id)){date=e.target.value;draft=null;answer=null;resetPractice();render()}
 if(e.target.id==='course-select'){try{await switchCourse(e.target.value);msg('Course switched.')}catch(err){msg(err.message,true);render();}return;}
 if(e.target.id==='new-domain'){if(e.target.value==='programming')$('new-pedagogy').value='hands-on';else $('new-pedagogy').value='hybrid';return;}
 if(e.target.id==='date-file'){
   const file=e.target.files[0],originSection=section,field=$('dates');
   if(!file)return;
   try{
     if(file.size>50000)throw new Error('Date file exceeds 50 KB.');
     const imported=importDates(await file.text());
     if(section!==originSection||$('dates')!==field)return;
     field.value=[...new Set([...field.value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean),...imported])].sort().join('\n');
     $('calendar-form').dataset.dirty='yes';msg('Imported '+imported.length+' dates. Review and save the calendar.');
   }catch(err){msg(err.message,true)}
 }
});
$('screen').addEventListener('click',async e=>{
 const b=e.target.closest('[data-action]');if(!b)return;
 try{
 const action=b.dataset.action;
 if(action.startsWith('plan-')&&remote&&activeCourse===DSA_ID){
   b.disabled=true;
   try{
    const saved=await planningAction(action,section,today());
    if(saved&&b.isConnected){
     const latest=await remote.reload();
     if(!latest)throw Error('Workspace no longer available. Reload Today.');
     store=latest;
     if(!latest[saved.section]?.plans[saved.date]||latest[saved.section].cancelled.includes(saved.date)){
      restoreSection();render();throw Error('That draft is no longer available. Check the calendar.');
     }
     activeCourse=DSA_ID;section=saved.section;date=saved.date;draft=null;resetPractice();move('session');
     msg('Opened the saved lesson. Review all resources before approving.');
    }
   }finally{b.disabled=false;}
   return;
 }
 if(action==='download-pptx'){
   const button=document.querySelector('[data-action="download-pptx"]');
   button.disabled=true;
   try{await downloadPowerPoint(contractFor(date),topics());}finally{button.disabled=false;}
   return;
 }
 if(action==='download-slides'){downloadSlides(contractFor(date),topics());return;}
 if(action==='review-draft'){reviewDraft(readSessionPlan(new FormData($('session-form'))),topics());return;}
 if(action==='reuse'){
   const source=reusableLessons()[Number($('reuse-source').value)];
   if(!source||!confirm('Replace the current unsaved edits with this lesson? The source stays unchanged.'))return;
   draft=reuseLesson(source.plan,data(),date,topics());render();
   msg('Copied from Section '+source.key+'. Review the timing, language and materials, then save your draft.');return;
 }
 if(action==='open-class'){
   const key=b.dataset.section,d=b.dataset.date;
   if(!activeKeys(sectionsFor(store,activeCourse)).includes(key))return;
   const s=sectionsFor(store,activeCourse)[key];
   if(!s.dates.includes(d)||s.cancelled.includes(d))return;
   section=key;$('section').value=key;date=d;draft=null;move('session');return;
 }
 if(action==='upcoming'){date=b.dataset.date;draft=null;move('session');return;}
 if(action==='today-preview'||action==='today-live'){
   date=nextSessionDate();draft=null;
   if(!contractFor(date)?.lessonItems?.length)throw new Error('Approve a lesson package first.');
   if(action==='today-preview'){move('projector');$('slide-content')?.focus();return;}
 }
 if(action==='launch-live'||action==='today-live'){
   if(remote&&(!pilotSection(section)||activeCourse!==DSA_ID))throw Error('Student rooms are available for DSA sections A–C only.');
   const plan=contractFor(date);if(!['session','overview'].includes(view)||!plan?.lessonItems?.length)throw new Error('Approve a lesson package before starting a room.');
   if(remote)await remote.check();
   if(!globalThis.confirm('Open the existing active room in this tab, or create a temporary demo from this saved approved lesson? Use synthetic participants only.'))return;
   b.disabled=true;try{await launchLive({...plan,lessonItems:plan.lessonItems.map(item=>({...item,title:topicName(item.topicId)}))});}finally{b.disabled=false;}return;
 }
 if(action==='present'){
   if(view!=='session'||!contractFor(date)?.lessonItems?.length)throw new Error('Approve a lesson package before presenting.');
   // Keep unsaved working edits for return, but project the saved approved snapshot only.
   draft=readSessionPlan(new FormData($('session-form')));move('projector');$('slide-content')?.focus();return;
 }
 if(action==='exit-projector'){move('session');$('present-launch')?.focus();return;}
 if(action==='slide-prev'||action==='slide-next'){
   if(view!=='projector')return;slideIndex+=action==='slide-next'?1:-1;render();$('slide-content')?.focus();return;
 }
 if(action==='lab-run'||action==='lab-compare'){
   const id=b.dataset.tool;
   if(!approvedTool(id)||id!==(action==='lab-run'?ARRAY_CODE_ID:COMPLEXITY_ID))throw new Error('This lab is not approved here.');
   const state=stateFor(id);
   state.error='';state.result=null;
   try{
     if(id===ARRAY_CODE_ID){
       state.source=$('lab-source').value;state.prediction=$('lab-prediction').value;
       state.result=runArrayChallenge(state.source,state.prediction);
     }else{
       state.size=Number($('growth-size').value);state.predictions=Object.fromEntries(GROWTH_MODELS.map(m=>[m.id,$('growth-'+m.id).value]));
       state.result={size:state.size,rows:compareGrowth(state.size,state.predictions)};
     }
   }catch(err){state.error=err.message;}
   render();$('activity-feedback-'+id)?.focus();return;
 }
 if(['activity-predict','activity-next','activity-reset'].includes(action)){
   const plan=view==='projector'?contractFor(date):view==='student'?(contractFor(date)??Object.values(data().plans).sort((a,b)=>a.date.localeCompare(b.date)).map(p=>contractFor(p.date)).find(Boolean)):null;
   const id=b.dataset.tool;
   if(!plan?.activityIds.includes(id))throw new Error('Practice tool is not approved for this session.');
   if(view==='projector'&&presentationSlides(plan,topics())[slideIndex]?.activityId!==id)throw new Error('Open the matching practice slide first.');
   const state=stateFor(id);
   if(action==='activity-predict')activityStates[id]=predict(state,activityPrompt(state)?.choices[Number(b.dataset.choice)]);
   if(action==='activity-next')activityStates[id]=advanceActivity(state);
   if(action==='activity-reset')activityStates[id]=startActivity(id);
   render();$(id===ARRAY_CODE_ID?'lab-source':id===COMPLEXITY_ID?'growth-size':action==='activity-predict'||activityStates[id].done?'activity-feedback-'+id:'activity-question-'+id)?.focus();return;
 }
 if(action==='calendar')move('schedule');
 if(action==='studio'){date=nextSessionDate();draft=null;move('session')}
 if(action==='syllabus')move('syllabus');
 if(action==='generate-dates'){
   const generated=generateDates({start:$('term-start').value,end:$('term-end').value,weekdays:[...document.querySelectorAll('[name=weekday]:checked')].map(x=>Number(x.value)),excluded:$('excluded').value.split(/\r?\n/)});
   $('dates').value=[...new Set([...$('dates').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean),...generated])].sort().join('\n');
   $('calendar-form').dataset.dirty='yes';msg('Generated '+generated.length+' teaching dates. Review the date list and save.');
 }
 if(action.startsWith('assistant-')&&remote&&activeCourse===DSA_ID){
   const read=()=>readSessionPlan(new FormData($('session-form')));
   const settings=plan=>({ids:plan.topicIds,section,date,duration:durationFor(data(),date),language:plan.language,
    format:plan.resourceFormat,pedagogy:profile().pedagogy,autonomy:profile().autonomy});
   const initial=settings(read());
   const canSave=data().plans[date]?.state!=='approved';
   const pkg=await exchange(action.slice(10),initial,canSave?async()=>{
    const plan=read();
    await save(saveDraft(data(),plan,topics()));
    draft=structuredClone(data().plans[date]);
    $('lesson-save-state').textContent='Saved · draft';
   }:null,topics());
   if(!pkg||!b.isConnected)return;
   const plan=read();
   if(JSON.stringify(initial)!==JSON.stringify(settings(plan)))throw Error('The lesson changed. Check again with the original settings.');
   draft={...plan,lessonPackage:pkg,phases:lessonAgenda(plan.topicIds,topics(),durationFor(data(),date))};
   if(canSave){
    try{await save(saveDraft(data(),draft,topics()));}
    catch(error){render();msg('Proposal loaded but not saved. Keep this tab open. '+error.message,true);return;}
    draft=null;render();msg('Draft saved. Review the proposal before approving it for students.');
   }else{
    render();msg('Unsaved proposal. The previous approval remains in effect until you approve these edits.');
   }
   return;
 }
 if(['ai-draft','build-package','import-package','remove-package','export-brief'].includes(action)){
   if(!draft||draft.state==='completed')throw new Error('This session is not editable.');
   const plan=readSessionPlan(new FormData($('session-form')));
   if(action==='export-brief'){
     $('ai-brief').value=exportBrief(plan.topicIds,topics(),profile(),course(),plan.language,durationFor(data(),date),formats[plan.resourceFormat]);
     msg('Brief prepared locally. Review it, then copy it to your chosen AI assistant.');return;
   }
   if(action==='remove-package'){
     if(!globalThis.confirm('Remove this lesson package? Existing session summary and timing will be retained.'))return;
     delete plan.lessonPackage;draft=plan;render();msg('Package removed from this working draft. Save or approve to persist.');return;
   }
   if(action!=='ai-draft'&&plan.lessonPackage&&!globalThis.confirm('Replace this lesson package and its proposed timing? Unsaved package edits will be replaced.'))return;
   const pkg=action==='ai-draft'?await generateDraft(plan,topics(),profile(),durationFor(data(),date)):
    action==='build-package'?buildPackage(plan.topicIds,topics(),profile(),plan.resourceFormat):importPackage($('ai-response').value,plan.topicIds,topics());
   if(!pkg)return;
   const phases=lessonAgenda(plan.topicIds,topics(),durationFor(data(),date));
   draft={...plan,lessonPackage:pkg,phases};
   render();msg('Lesson package prepared. Review artifacts and proposed timing, then save or approve.');return;
 }
 if(action==='prepare'){
   const chosen=[...document.querySelectorAll('[name=topic]:checked')].map(x=>x.value);
   const generated=prepared(chosen,draft.language);
   const fields=['objectives','activity','problem','coding','assessment'];
   if(fields.some(key=>$(key).value!==generated[key])||draft.preparationSource!==generated.preparationSource)
    $('lesson-save-state').textContent='Unsaved changes';
   for(const key of fields)$(key).value=generated[key];
   draft={...draft,preparationSource:generated.preparationSource};
   msg('Lesson template prepared. Review every field before approving.');
 }
 if(action==='sample'){
   if($('calendar-form'))$('calendar-form').dataset.dirty='yes';
   const dates=[];const d=new Date();for(let i=1;dates.length<12;i++){const n=new Date(d);n.setDate(d.getDate()+i);if([1,3,5].includes(n.getDay()))dates.push([n.getFullYear(),String(n.getMonth()+1).padStart(2,'0'),String(n.getDate()).padStart(2,'0')].join('-'))}
   $('dates').value=dates.join('\n');msg('Example dates filled; review and save to use them.');
 }
 if(action==='discard-draft'){
   if(!globalThis.confirm('Discard this saved draft? Its teaching date will remain available.'))return;
   await save(discardDraft(data(),b.dataset.date));draft=null;render();msg('Saved draft discarded. Teaching date retained.');
 }
 if(['adjust-date','cancel'].includes(action)&&$('calendar-form')?.dataset.dirty)throw Error('Save your calendar edits before changing an individual date.');
 if(action==='adjust-date'){
   const target=$('change-to').value,from=$('change-from').value;
   await save(changeDate(data(),target,from,$('change-start').value,$('change-end').value));date=target;draft=null;answer=null;resetPractice();render();
   msg('Section '+section+' · '+(from?'Moved '+from+' to ':'Added ')+target+'.');
 }
 if(action==='cancel'){await save(toggleCancellation(data(),b.dataset.date));draft=null;answer=null;resetPractice();render();msg('Calendar updated. Remaining capacity has been recalculated.')}
 if(action==='suggest'){draft=suggest(data(),date,topics());if(draft.topicIds.length)draft={...draft,...prepared(draft.topicIds,draft.language)};render();msg('Suggested draft prepared. Review and modify before approval.')}
 if(action==='answer'){answer=Number(b.dataset.answer);render()}
 }catch(err){msg(err.message,true)}
});
$('screen').addEventListener('submit',async e=>{
 e.preventDefault();const f=e.target,fd=new FormData(f);
 try{
 if(f.id==='sections-form'){
   const first=$('first-date').value;
   const {updated,target}=configure(store,activeCourse,{section,first,count:Number($('group-count').value),
     names:$('group-labels').value,term:$('term-name').value,strength:Number($('group-size').value)||null});
   if(first&&target!==section)throw Error('Switch to a retained section before adding a date.');
   await persist(updated);section=target;date=first;draft=null;answer=null;resetPractice();move('overview');
   msg(first?'Semester saved. Choose Prepare lesson or plan with your assistant.':'Semester saved. Add teaching dates in Academic calendar when ready.');return;
 }
 if(f.id==='profile-form'){
   await persist(setProfile(store,activeCourse,readProfile('profile',profile().domain)));draft=null;render();msg('Teaching profile saved. Existing plans were retained.');
 }
 if(f.id==='new-course-form'){
   const record=createCourse({code:$('course-code').value,title:$('course-title').value,source:$('course-source').value,syllabus:$('course-syllabus').value,verified:$('syllabus-verified').checked,profile:readProfile('new',$('new-domain').value)});
   await persist(addCourse(store,record));activeCourse=record.id;section='A';date='';draft=null;answer=null;resetPractice();$('section').value='A';render();msg('Course created. Add teaching dates in Academic calendar.');
 }
 if(f.id==='calendar-form'){
   const duration=Number($('duration').value);
   if(!Number.isInteger(duration)||duration<30||duration>120)throw new Error('Class duration must be 30–120 minutes.');
   if(duration!==data().duration&&Object.values(data().plans).some(p=>p.state==='approved'||p.state==='draft'))throw new Error('Retain the existing duration while draft or approved sessions exist.');
   const timetable={start:$('term-start').value,end:$('term-end').value,time:$('usual-time').value,days:[...document.querySelectorAll('[name=weekday]:checked')].map(x=>Number(x.value)),excluded:$('excluded').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)};
   timetable.slots={};
   for(const i of timetable.days){
    const slot=timeRange($('start-'+i).value,$('end-'+i).value,weekdays[i]);
    if(slot)timetable.slots[i]=slot;
   }
   if(timetable.start&&timetable.end&&timetable.start>timetable.end)throw Error('Check the semester dates.');
   if(timetable.excluded.length)importDates(timetable.excluded.join('\n'));
   await save(protectLengths({...setDates(data(),$('dates').value.split(/\r?\n/)),timetable,duration,language:$('language').value,materials:$('section-materials').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)}));draft=null;render();msg('Calendar saved.');
 }
 if(f.id==='session-form'){
   const plan=readSessionPlan(fd);
   const savingDraft=e.submitter?.value==='draft';
   if(plan.lessonPackage&&!savingDraft&&!globalThis.confirm('Confirm that you reviewed the public content, faculty notes, scope and timing. Approve this package for Student preview?'))return;
   await save(savingDraft?saveDraft(data(),plan,topics()):approve(data(),plan,topics()));draft=null;resetPractice();render();msg(savingDraft?'Draft saved. Students cannot see it yet.':'Session approved. Open Student preview to review the published activity.');
 }
 if(f.id==='coverage-form'){await save(complete(data(),date,Object.fromEntries(fd)));draft=null;render();msg('Coverage recorded. Remaining syllabus and available sessions recalculated.')}
 }catch(err){msg(err.message,true)}
});
document.addEventListener?.('keydown',e=>{if(view!=='projector'||e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;if(e.key==='Escape'){e.preventDefault();move('session');$('present-launch')?.focus();}else if(['ArrowLeft','ArrowRight'].includes(e.key)&&!['INPUT','TEXTAREA','SELECT'].includes(e.target?.tagName)){e.preventDefault();slideIndex+=e.key==='ArrowRight'?1:-1;render();$('slide-content')?.focus();}});
if(needsSetup())onboard(store,persist,next=>{
 activeCourse=next.activeCourse;restoreSection();move('overview');
 msg('Setup saved. '+(next.assistantChoice?'Open Plan with Claude or ChatGPT to connect '+next.assistantChoice+' for a scheduled date.':'You can adjust each section in Academic calendar.'));
});else if(remote&&location.hash==='#edit-syllabus'){
 activeCourse=DSA_ID;restoreSection();move('syllabus');$('outline-panel').open=true;
}else render();
