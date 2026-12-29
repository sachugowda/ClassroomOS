import test from 'node:test';
import assert from 'node:assert/strict';
import {makeSection,setDates,suggest,approve,complete,saveDraft} from '../src/planner.mjs';
import {prepareLesson} from '../src/preparation.mjs';

// This small harness drives the actual app event listeners and inspects its HTML
// strings. It does not parse HTML, emulate layout, or replace browser testing.
let instance=0;
const storageKey='classroomos.demo.v1';
const stateOf=a=>({A:a,B:makeSection(),C:makeSection()});
function offsetDate(offset){
 const d=new Date();
 d.setDate(d.getDate()+offset);
 return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
}
function storage(initial){
 let value=JSON.stringify(initial);
 return {
  fail:false,
  getItem(key){return key===storageKey?value:null;},
  setItem(key,next){
   assert.equal(key,storageKey);
   if(this.fail) throw new Error('Synthetic quota failure');
   value=next;
  },
  state(){return JSON.parse(value);}
 };
}
class FakeFormData {
 constructor(form){this.fields=form.fields??[];}
 getAll(name){return this.fields.filter(([key])=>key===name).map(([,value])=>value);}
 has(name){return this.fields.some(([key])=>key===name);}
 [Symbol.iterator](){return this.fields[Symbol.iterator]();}
}
function node(){
 return {
  handlers:{},innerHTML:'',textContent:'',value:'',
  addEventListener(type,listener){this.handlers[type]=listener;}
 };
}
async function mount(t,persistence){
 const nodes=Object.fromEntries(['notice','screen','section','view-title','nav','term-start','term-end','usual-time','excluded'].map(k=>[k,node()]));
 const globals={
  document:{
   getElementById(id){return nodes[id]??null;},
   querySelector(selector){return nodes[selector]??null;},
   querySelectorAll(){return [];}
  },
  localStorage:persistence,FormData:FakeFormData,confirm:()=>true
 };
 const previous=Object.keys(globals).map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]);
 for(const [key,value] of Object.entries(globals))Object.defineProperty(globalThis,key,{value,configurable:true,writable:true});
 t.after(()=>{
  for(const [key,descriptor] of previous){
   if(descriptor)Object.defineProperty(globalThis,key,descriptor);
   else delete globalThis[key];
  }
 });
 async function reload(){await import('../src/app.mjs?mockApp='+ ++instance);}
 await reload();
 return {
  reload,
  html:()=>nodes.screen.innerHTML,
  notice:()=>nodes.notice.innerHTML,
  navigate(view){nodes.nav.handlers.click({target:{closest:()=>({dataset:{view}})}});},
  action(action,more={}){return nodes.screen.handlers.click({target:{closest:()=>({dataset:{action,...more}})}});},
  selectDate(value){nodes.screen.handlers.change({target:{id:'session-date',value}});},
  switchCourse(value){return nodes.screen.handlers.change({target:{id:'course-select',value}});},
  submit(id,values={},fields=[],intent){
   for(const [name,value] of Object.entries(values))nodes[name]=typeof value==='boolean'?{checked:value}:{value:String(value)};
   return nodes.screen.handlers.submit({target:{id,fields},submitter:{value:intent},preventDefault(){}});
  }
 };
}
const custom={
 objectives:'FACULTY CUSTOM OBJECTIVES',activity:'FACULTY CUSTOM ACTIVITY',
 problem:'FACULTY CUSTOM PROBLEM',coding:'FACULTY CUSTOM CODING',
 assessment:'FACULTY CUSTOM ASSESSMENT',materials:'Faculty slides'
};
const fields=plan=>[
 ...plan.topicIds.map(id=>['topic',id]),
 ...plan.phases.map(p=>['phase',String(p.minutes)]),
 ['hints','on']
];
const assertCustomVisible=html=>{
 for(const value of Object.values(custom))assert.ok(html.includes(value),value+' should be visible');
};
test('faculty edits persist after draft save, navigation, reload and explicit approval',async t=>{
 const d=offsetDate(7),section=setDates(makeSection(),[d]);
 const persistence=storage(stateOf(section));
 const app=await mount(t,persistence);
 app.navigate('session');
 await app.submit('session-form',custom,fields(suggest(section,d)),'draft');
 assert.equal(persistence.state().A.plans[d].state,'draft');
 for(const key of Object.keys(custom).filter(k=>k!=='materials'))assert.equal(persistence.state().A.plans[d][key],custom[key]);
 assertCustomVisible(app.html());
 app.navigate('student');
 assert.ok(!app.html().includes(custom.objectives),'private draft must not be visible to learners');
 app.navigate('session');
 assertCustomVisible(app.html());
 await app.reload();
 app.navigate('session');
 assertCustomVisible(app.html());
 await app.submit('session-form',custom,fields(suggest(section,d)),'approve');
 assert.equal(persistence.state().A.plans[d].state,'approved');
 app.navigate('student');
 assertCustomVisible(app.html());
});
test('localStorage write failure is not replaced by a successful-save notice',async t=>{
 const d=offsetDate(7),persistence=storage(stateOf(makeSection()));
 const app=await mount(t,persistence);
 persistence.fail=true;
 app.navigate('schedule');
 await app.submit('calendar-form',{dates:d,duration:60,language:'Python','section-materials':''});
 assert.deepEqual(persistence.state().A.dates,[]);
 assert.match(app.notice(),/notice error/);
 assert.match(app.notice(),/storage|sav(e|ing)|persist/i);
 assert.doesNotMatch(app.notice(),/Calendar saved\./);
});
test('overview chooses the earliest upcoming eligible session, not selected or completed dates',async t=>{
 const past=offsetDate(-7),completedDate=offsetDate(7),availableDate=offsetDate(14),laterDate=offsetDate(21);
 let section=setDates(makeSection(),[past,completedDate,availableDate,laterDate]);
 const approved=approve(section,suggest(section,completedDate));
 section=complete(approved,completedDate,Object.fromEntries(approved.plans[completedDate].topicIds.map(id=>[id,'complete'])));
 const app=await mount(t,storage(stateOf(section)));
 const expectNext=()=>assert.ok(app.html().includes('data-next="'+availableDate+'"'));
 expectNext();
 for(const selected of [past,completedDate,laterDate]){
  app.navigate('session');
  app.selectDate(selected);
  app.navigate('overview');
  expectNext();
 }
});
test('discarding a cancelled draft preserves its calendar date and permits later rescheduling',async t=>{
 const d=offsetDate(7),section=setDates(makeSection(),[d]);
 const plan=suggest(section,d);
 const saved=saveDraft(section,{...plan,...prepareLesson(plan.topicIds,plan.language),...custom,materials:[custom.materials]});
 const persistence=storage(stateOf({...saved,cancelled:[d]}));
 const app=await mount(t,persistence);
 app.navigate('schedule');
 assert.match(app.html(),/Discard saved draft/);
 await app.action('discard-draft',{date:d});
 assert.equal(persistence.state().A.plans[d],undefined);
 assert.deepEqual(persistence.state().A.dates,[d]);
 assert.deepEqual(persistence.state().A.cancelled,[d]);
 assert.doesNotMatch(app.html(),/Discard saved draft/);
 await app.submit('calendar-form',{dates:'',duration:45,language:'Python','section-materials':''});
 assert.deepEqual(persistence.state().A.dates,[]);
 assert.equal(persistence.state().A.duration,45);
});
test('queue activity appears only for an approved lesson covering queues',async t=>{
 const d=offsetDate(7),section=setDates(makeSection(),[d]);
 const plan={...suggest(section,d),topicIds:['queues']};
 const draft=saveDraft(section,{...plan,...prepareLesson(plan.topicIds,plan.language)});
 const persistence=storage(stateOf(draft));
 const app=await mount(t,persistence);
 app.navigate('student');
 assert.doesNotMatch(app.html(),/Try a quick DSA activity/);
 app.navigate('session');
 await app.submit('session-form',custom,fields({...plan,topicIds:['adt']}),'approve');
 app.navigate('student');
 assert.doesNotMatch(app.html(),/Try a quick DSA activity/);
 app.navigate('session');
 await app.submit('session-form',custom,fields(plan),'approve');
 app.navigate('student');
 assert.match(app.html(),/Try a quick DSA activity/);
 await app.action('answer',{answer:'1'});
 assert.match(app.html(),/Correct! A queue serves/);
 app.navigate('schedule');
 await app.action('cancel',{date:d});
 app.navigate('student');
 assert.doesNotMatch(app.html(),/Try a quick DSA activity/);
});

test('course onboarding, pedagogy choice, custom syllabus and DSA data survive reload',async t=>{
 const date=offsetDate(7),original=setDates(makeSection(),[date]),persistence=storage(stateOf(original));
 const app=await mount(t,persistence);app.navigate('setup');
 assert.match(app.html(),/Teaching profile/);
 await app.submit('new-course-form',{'course-code':'PHY-101','course-title':'Physics','course-source':'','course-syllabus':'Motion | Velocity | 30','syllabus-verified':true,'new-domain':'general','new-pedagogy':'inquiry','new-autonomy':'guided','new-notes':'Use short experiments'});
 assert.match(app.notice(),/Course created/);
 assert.deepEqual(persistence.state().A.dates,[date]);
 assert.deepEqual(persistence.state().customCourses['phy-101'].sections.A.dates,[]);
 app.navigate('schedule');await app.submit('calendar-form',{dates:date,duration:60,language:'Not applicable','section-materials':''});
 app.navigate('session');assert.match(app.html(),/Velocity/);assert.match(app.html(),/hypothesis/);assert.doesNotMatch(app.html(),/Abstract data types/);
 await app.reload();app.navigate('syllabus');assert.match(app.html(),/Velocity/);
 app.navigate('setup');await app.switchCourse('cse-2004');app.navigate('syllabus');
 assert.match(app.html(),/Abstract data types/);assert.doesNotMatch(app.html(),/Velocity/);
 assert.deepEqual(persistence.state().A.dates,[date]);
});

test('an existing calendar in B opens without creating another class',async t=>{
 const date=offsetDate(1);
 const saved=storage({...stateOf(makeSection()),B:setDates(makeSection(),[date])});
 const app=await mount(t,saved);
 assert.match(app.html(),/Section B/);
 assert.doesNotMatch(app.html(),/Plan your next class/);
 app.navigate('session');
 assert.match(app.html(),/No saved lesson/);
 assert.deepEqual(saved.state().B.plans,{});
});
test('restore the last saved section and let faculty open another section by date',async t=>{
 const date=offsetDate(1);
 const saved=storage({...stateOf(setDates(makeSection(),[date])),B:setDates(makeSection(),[date]),lastSection:'B'});
 const app=await mount(t,saved);
 assert.match(app.html(),/Section B &nbsp;/);
 assert.match(app.html(),/All classes · Sections A, B and C \(2\)/);
 await app.action('open-class',{section:'A',date});
 assert.match(app.html(),/id="session-date"/);
 await app.reload();
 assert.match(app.html(),/Section B &nbsp;/);
});
