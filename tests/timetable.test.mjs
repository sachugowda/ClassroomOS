import test from 'node:test';
import assert from 'node:assert/strict';
import {makeSection,toggleCancellation} from '../src/planner.mjs';
import {buildSetup,changeDate} from '../src/timetable.mjs';
import {validateWorkspace} from '../scripts/workspace.mjs';
const empty=()=>({A:makeSection(),B:makeSection(),C:makeSection()});
const setup={kind:'template',term:'Even semester',count:'3',names:'Alpha, Beta, Gamma',duration:'60',
 start:'2027-01-04',end:'2027-01-15',holidays:'2027-01-11',A1:true,A3:true,B2:true,C1:true,
 pedagogy:'hands-on',guidance:'guided',notes:'Build first',ATime:'09:30',assistant:'Claude'};
test('the semester excludes shared holidays and each section uses its own weekdays',()=>{
 const d=buildSetup(empty(),setup);
 assert.deepEqual(d.A.dates,['2027-01-04','2027-01-06','2027-01-13']);
 assert.deepEqual(d.B.dates,['2027-01-05','2027-01-12']);
 assert.deepEqual(d.C.dates,['2027-01-04']);
 assert.equal(d.A.timetable.time,'09:30');
 const before=structuredClone([d.B,d.C]);
 d.A=toggleCancellation(d.A,'2027-01-04');
 d.A=changeDate(d.A,'2027-01-16');
 assert.deepEqual([d.B,d.C],before);
 assert.deepEqual(d.A.cancelled,['2027-01-04']);
 validateWorkspace({revision:4,document:d});
});
test('a move carries lesson content, refuses collisions and protects completed classes',()=>{
 const s=buildSetup(empty(),setup).A;
 const from=s.dates[0],target='2027-01-07';
 s.plans[from]={date:from,state:'draft',materials:['Queue lab']};
 const moved=changeDate(s,target,from);
 assert.equal(moved.plans[from],undefined);
 assert.deepEqual(moved.plans[target],{...s.plans[from],date:target});
 assert.equal(s.plans[from].date,from);
 assert.throws(()=>changeDate(s,s.dates[1],from));
 assert.throws(()=>changeDate(toggleCancellation(s,from),target,from));
 s.plans[from].state='completed';
 assert.throws(()=>changeDate(s,target,from));
});
test('custom setup resumes and allows deferring the timetable',()=>{
 const d=buildSetup({...empty(),onboarding:{step:5}},{...setup,kind:'custom',code:'MA101',title:'Math',verified:true,syllabus:'Intro | Vectors | 40',domain:'general',start:'',end:'',holidays:'',A1:false,A3:false,B2:false,C1:false});
 assert.equal(d.onboarding,undefined);
 assert.equal(d.activeCourse,'ma101');
 assert.deepEqual(d.customCourses.ma101.sections.A.dates,[]);
 assert.equal(d.customCourses.ma101.sections.A.language,'Not applicable');
 validateWorkspace({revision:1,document:d});
 assert.throws(()=>buildSetup(empty(),{...setup,B2:false}),/Section B/);
});
