import test from 'node:test';
import assert from 'node:assert/strict';
import {workspaceStore,validateWorkspace} from '../scripts/workspace.mjs';
import {addCourse,createCourse,defaultGeneralProfile} from '../src/course-profile.mjs';
import {makeSection} from '../src/planner.mjs';

const empty=()=>({A:makeSection(),B:makeSection(),C:makeSection()});

test('workspace accepts validated courses and rejects malformed calendars and unsafe links',()=>{
 const document=addCourse(empty(),createCourse({code:'PHY 101',title:'Physics',verified:true,
  source:'https://example.org/',syllabus:'Motion | Velocity | 35',profile:defaultGeneralProfile}));
 const check=()=>validateWorkspace({revision:0,document});
 assert.doesNotThrow(check);
 document.A.dates=['2027-02-30'];assert.throws(check,{status:422});
 document.A.dates=[];
 document.customCourses['phy-101'].course.source='file:///tmp';
 assert.throws(check,{status:422});
});
test('workspace uses the signed-in owner and does not report success on storage failure',async()=>{
 const storage=workspaceStore(async()=>undefined,async owner=>{
  assert.equal(owner,'faculty_a');throw Error('Store offline');
 });
 assert.deepEqual(await storage.loadWorkspace('faculty_a'),{revision:0,document:null});
 await assert.rejects(storage.saveWorkspace('faculty_a',{owner:'faculty_b',revision:0,document:empty()}),/Store offline/);
});
