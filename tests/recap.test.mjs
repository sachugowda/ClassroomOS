import test from 'node:test';
import assert from 'node:assert/strict';
import {accounts} from '../scripts/accounts.mjs';
import {summarize} from '../src/recap-model.mjs';

test('90 synthetic learners across multiple steps with partial responses and revised requests',()=>{
 const students=Array.from({length:90},(_,i)=>'learner'+i);
 const reports=students.flatMap((name,i)=>[
  {step:1,topic:'Stacks',name,status:i<4?'help':'finished'},
  ...(i<75?[{step:3,topic:'Queues',name,status:'working'}]:[])
 ]);
 reports.push({step:1,topic:'Stacks',name:students[0],status:'finished'});
 const [first,second]=summarize({students,reports});
 assert.equal(first.count,90);
 assert.deepEqual(first.groups.help,students.slice(1,4));
 assert.equal(first.groups.finished.length,87);
 assert.equal(second.groups.working.length,75);
 assert.deepEqual(second.groups.missing,students.slice(75));
 assert.deepEqual(summarize({students,reports:[]}),[]);
});
test('same-day rooms stay separate and class reports exceed the 100-row activity feed',async t=>{
 let now=0;
 const db=accounts(':memory:',()=>++now);
 t.after(()=>db.close());
 for(let i=0;i<6;i++){
  const {name}=await db.create('user'+i,'student','B');
  const input={date:'2027-01-03',section:'B',current:{title:'Stacks'},label:name,progress:'working'};
  for(let index=0;index<18;index++)db.record('AAAAAAAAAA',{...input,index});
  db.record('BBBBBBBBBB',{...input,index:1,progress:'help'});
 }
 assert.equal(db.history().length,100);
 assert.deepEqual(db.recapRooms('B').map(r=>r.room),['BBBBBBBBBB','AAAAAAAAAA']);
 assert.equal(db.recapRows('B','AAAAAAAAAA').length,108);
 assert.equal(db.recapRows('B','BBBBBBBBBB').length,6);
 assert.equal(db.recapRows('A','BBBBBBBBBB').length,0);
});
