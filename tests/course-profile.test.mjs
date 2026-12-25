import test from 'node:test';
import assert from 'node:assert/strict';
import {DSA_ID,defaultProfile,defaultGeneralProfile,parseSyllabus,createCourse,addCourse,courseFor,profileFor,sectionsFor,allTopics,updateSection,setProfile} from '../src/course-profile.mjs';
import {makeSection,setDates,suggest,approve,complete,coverageStats} from '../src/planner.mjs';
import {prepareLesson} from '../src/preparation.mjs';
const state=()=>({A:makeSection(),B:makeSection(),C:makeSection()});
const record=()=>createCourse({code:'PHY-101',title:'Introductory Physics',source:'https://example.org/syllabus',syllabus:'Motion | Velocity | 30\nMotion | Acceleration | 40\nForces | Newton laws | 45',verified:true,profile:{...defaultGeneralProfile,pedagogy:'inquiry'}});
test('custom syllabus parser groups topics in reviewed order and retains estimates',()=>{
 const m=parseSyllabus('A | First | 20\nB | Next | 45\nA | Last | 30');
 assert.deepEqual(m.map(x=>x.name),['A','B']);
 assert.deepEqual(m[0].topics.map(x=>x.slice(1)),[['First',20],['Last',30]]);
 for(const value of ['', 'A | Missing', 'A | Bad | 0','A | Bad | 241','A | First | 30\na | first | 30'])assert.throws(()=>parseSyllabus(value));
});
test('new course requires reviewed scope and valid profile, does not overwrite DSA',()=>{
 const r=record(),s=addCourse(state(),r);
 assert.equal(s.activeCourse,'phy-101');assert.equal(courseFor(s,DSA_ID).code,'CSE-2004');
 assert.equal(allTopics(courseFor(s,'phy-101')).length,3);
 assert.throws(()=>addCourse(s,r));assert.throws(()=>addCourse(s,{...r,id:DSA_ID}));
 const input={code:'TEST',title:'Test',syllabus:'M | T | 20',verified:false,profile:defaultGeneralProfile};
 assert.throws(()=>createCourse(input));assert.throws(()=>createCourse({...input,verified:true,source:'javascript:alert(1)'}));
 assert.throws(()=>createCourse({...input,verified:true,profile:{...defaultGeneralProfile,pedagogy:'custom'}}));
});
test('custom course planning and coverage are independent of DSA and other sections',()=>{
 const s=addCourse(state(),record()),scope=allTopics(courseFor(s,'phy-101')),date='2027-02-01';
 const a=setDates(sectionsFor(s,'phy-101').A,[date]),p=suggest(a,date,scope);
 assert.equal(p.topicIds[0],'custom-topic-1');assert.throws(()=>approve(a,p));
 const done=complete(approve(a,p,scope),date,Object.fromEntries(p.topicIds.map(id=>[id,'complete'])));
 const next=updateSection(s,'phy-101','A',done);
 assert.equal(coverageStats(sectionsFor(next,'phy-101').A,scope).completed,1);
 assert.deepEqual(sectionsFor(next,'phy-101').B.dates,[]);
 assert.deepEqual(next.A.dates,[]);assert.equal(coverageStats(next.A).completed,0);
});
test('pedagogy changes new templates, non-programming avoids code, existing plans unchanged',()=>{
 const s=addCourse(state(),record()),scope=allTopics(courseFor(s,'phy-101')),p=profileFor(s,'phy-101');
 const inquiry=prepareLesson([scope[0].id],'Not applicable',scope,p);
 assert.match(inquiry.activity,/hypothesis/);assert.doesNotMatch(inquiry.coding,/Python|pseudocode|implementation/);
 const edited=setProfile(s,'phy-101',{...p,pedagogy:'discussion',autonomy:'independent'});
 const discussion=prepareLesson([scope[0].id],'Not applicable',scope,profileFor(edited,'phy-101'));
 assert.match(discussion.activity,/case/);assert.match(discussion.activity,/independently/);
 assert.equal(profileFor(edited,DSA_ID).pedagogy,defaultProfile.pedagogy);
 assert.equal(profileFor(s,'phy-101').pedagogy,'inquiry');
});
