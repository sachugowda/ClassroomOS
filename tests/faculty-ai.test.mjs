import test from 'node:test';
import assert from 'node:assert/strict';
import {accounts} from '../scripts/accounts.mjs';
import {facultyAI} from '../scripts/faculty-ai.mjs';
import {buildPackage} from '../src/faculty-studio.mjs';
import {topics} from '../src/curriculum.mjs';

const actor={role:'faculty',name:'teacher'};
const input={confirmed:true,ids:['search'],duration:60,pedagogy:'hands-on',autonomy:'guided',format:'paper'};
const env={CLASSROOM_OPENAI_KEY:'mock-only',CLASSROOM_AI_MAX_CALLS:'1'};
const pkg=buildPackage(input.ids,topics,{...input,domain:'programming'});
const response=text=>Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text}]}]});

test('AI is off by default, faculty only and scope checked before reserving a call',async()=>{
 const db={reserveAI(){assert.fail('unexpected reservation');}};
 for(const config of [{},{...env,CLASSROOM_AI_MAX_CALLS:'0'},{...env,CLASSROOM_AI_MAX_CALLS:'101'}]){
  await assert.rejects(facultyAI(db,config).generate(actor,input),{status:503});
 }
 const ai=facultyAI(db,env);
 await assert.rejects(ai.generate({role:'student'},input),{status:403});
 for(const invalid of [{confirmed:false},{ids:['other']},{ids:['adt','adt']},{duration:300},{format:'remote'}]){
  await assert.rejects(ai.generate(actor,{...input,...invalid}),{status:400});
 }
});
test('concurrent requests reserve only one slot and send only approved metadata',async t=>{
 const db=accounts(':memory:');t.after(()=>db.close());await db.create('teacher','faculty');
 let calls=0,outgoing;
 const ai=facultyAI(db,env,async(url,options)=>{
  calls++;outgoing=JSON.parse(options.body);
  return response(JSON.stringify({...pkg,state:'approved',grades:[100]}));
 });
 const results=await Promise.allSettled([1,2].map(()=>ai.generate(actor,{...input,roster:'PRIVATE_SENTINEL',notes:'PRIVATE_SENTINEL'})));
 assert.equal(calls,1);assert.equal(outgoing.store,false);assert.equal(outgoing.max_output_tokens,3400);
 assert.ok(!JSON.stringify(outgoing).includes('PRIVATE_SENTINEL'));
 assert.equal(results.find(r=>r.status==='rejected').reason.status,429);
 const result=results.find(r=>r.status==='fulfilled').value;
 assert.equal(result.source,'openai-draft');assert.equal(result.state,undefined);assert.equal(result.grades,undefined);
});
test('refusal, timeout, topic mismatch, bad JSON and incomplete responses fail without fallback',async()=>{
 for(const reply of [()=>{throw Error('timeout');},()=>response('invalid'),()=>response(JSON.stringify({...pkg,items:[]})),
  ()=>Response.json({status:'incomplete'}),()=>Response.json({status:'completed',output:[{type:'message',content:[{type:'refusal'}]}]})]){
  let calls=0;
  const ai=facultyAI({reserveAI:()=>true},env,()=>{calls++;return reply();});
  await assert.rejects(ai.generate(actor,input),{status:502});assert.equal(calls,1);
 }
});
