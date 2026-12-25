// Deterministic, bounded teaching simulations. This is NOT a general Python runtime.
// Only this small grammar is interpreted as data. No eval, dynamic function, network,
// filesystem, imports, arbitrary expressions, or user-controlled loops.
export const ARRAY_CODE_ID='array-sum-code';
export const COMPLEXITY_ID='complexity-growth';
export const STARTER_CODE='total = 0\nfor value in values:\n    total += 1\nprint(total)';
export const ARRAY_CASES=Object.freeze([[3,1,4],[],[-2,5,-2],[7]].map(Object.freeze));
export const SIZE_OPTIONS=Object.freeze([1,2,4,8,16,32]);
export const GROWTH_CHOICES=Object.freeze(['Same','Twice','Four times','One more']);
export const GROWTH_MODELS=Object.freeze([
 Object.freeze({id:'constant',label:'Constant · O(1)',example:'Read one known array index',answer:'Same'}),
 Object.freeze({id:'linear',label:'Linear · O(n)',example:'Visit every array element once',answer:'Twice'}),
 Object.freeze({id:'quadratic',label:'Quadratic · O(n²)',example:'Visit each ordered pair of elements',answer:'Four times'}),
 Object.freeze({id:'halving',label:'Logarithmic · O(log n)',example:'Replace a positive size by floor(size/2) until zero',answer:'One more'})
]);
function syntax(message){throw new Error(message);}
export function parseArrayProgram(source){
 if(typeof source!=='string'||source.length>500)syntax('Use at most 500 characters in the four-line teaching subset.');
 const lines=source.replace(/\r\n/g,'\n').trimEnd().split('\n');
 if(lines.length!==4)syntax('Use exactly four lines: initialize, loop, one indented update, print.');
 const initial=/^total = (-?(?:0|[1-9]\d{0,2}))$/.exec(lines[0]);
 if(!initial||Math.abs(Number(initial[1]))>100)syntax('Line 1: initialize total with an integer from -100 to 100 (example: total = 0).');
 if(lines[1]!=='for value in values:')syntax('Line 2: use exactly for value in values:');
 const update=/^ {4}total ([+-])= (value|1)$/.exec(lines[2]);
 if(!update)syntax('Line 3: indent with four spaces; use total += value, total -= value, total += 1 or total -= 1.');
 if(lines[3]!=='print(total)')syntax('Line 4: use exactly print(total).');
 return {initial:Number(initial[1]),sign:update[1]==='+'?1:-1,operand:update[2]};
}
export function runArrayProgram(source,values){
 const program=parseArrayProgram(source);
 if(!Array.isArray(values)||values.length>32||[...values].some(v=>!Number.isInteger(v)||Math.abs(v)>1000))throw new Error('Input must be an array of at most 32 bounded integers.');
 let total=program.initial;
 const trace=[];
 for(const [index,value] of values.entries()){
  const before=total;total+=program.sign*(program.operand==='value'?value:1);
  trace.push({index,value,before,after:total});
 }
 return {output:total,visits:values.length,trace};
}
export function runArrayChallenge(source,prediction){
 if(typeof prediction!=='string'||!/^[-+]?(?:0|[1-9]\d{0,5})$/.test(prediction.trim()))throw new Error('Predict an integer output for [3, 1, 4] before running.');
 const results=ARRAY_CASES.map(values=>{
  const run=runArrayProgram(source,values),expected=values.reduce((sum,value)=>sum+value,0);
  return {values:[...values],...run,expected,matches:run.output===expected};
 });
 return {source,prediction:Number(prediction),predictionMatches:Number(prediction)===results[0].output,results};
}
function halvingVisits(n){let count=0;while(n>0){n=Math.floor(n/2);count++;}return count;}
export function operationCounts(n){
 if(!Number.isInteger(n)||n<1||n>64)throw new Error('Choose an input size from 1 to 64.');
 return {constant:1,linear:n,quadratic:n*n,halving:halvingVisits(n)};
}
export function compareGrowth(size,predictions){
 if(!SIZE_OPTIONS.includes(size))throw new Error('Choose an available input size.');
 if(!predictions||GROWTH_MODELS.some(m=>!GROWTH_CHOICES.includes(predictions[m.id])))throw new Error('Predict the growth of all four models before revealing counts.');
 const a=operationCounts(size),b=operationCounts(size*2);
 return GROWTH_MODELS.map(m=>({id:m.id,n:a[m.id],double:b[m.id],prediction:predictions[m.id],expected:m.answer,matches:predictions[m.id]===m.answer}));
}
export function startLab(id){
 if(id===ARRAY_CODE_ID)return {id,source:STARTER_CODE,prediction:'',result:null,error:''};
 if(id===COMPLEXITY_ID)return {id,size:8,predictions:Object.fromEntries(GROWTH_MODELS.map(m=>[m.id,''])),result:null,error:''};
 return null;
}
