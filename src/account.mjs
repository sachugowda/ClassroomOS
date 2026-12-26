import {HOST_KEY,STUDENT_KEY} from './live-client.mjs';
const $=id=>document.getElementById(id);
async function api(route,body){
 const response=await fetch('/api/'+route,{signal:AbortSignal.timeout(10000),cache:'no-store',
  ...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
 const data=await response.json();
 if(response.status===401&&route!=='login')location.replace('/login');
 if(!response.ok)throw Object.assign(Error(data.error),{status:response.status});
 return data;
}
function listen(id,event,fn){
 $(id)?.addEventListener(event,async e=>{
  e.preventDefault();
  const trigger=e.submitter??e.currentTarget;
  if(trigger.disabled)return;
  trigger.disabled=true;
  try{if($('account-error'))$('account-error').textContent='';await fn();}
  catch(err){showError(err);}
  finally{trigger.disabled=false;}
 });
}
function showError(err){
 if($('account-error'))$('account-error').textContent=err.message;
 else alert(err.message);
}
function clearRoom(){
 sessionStorage.removeItem(HOST_KEY);sessionStorage.removeItem(STUDENT_KEY);
}
const reveal=$('reveal');
function maskPassword(){
 if(!reveal)return;
 $('password').type='password';
 reveal.textContent='Show';
 reveal.setAttribute('aria-label','Show password');
}
reveal?.addEventListener('click',()=>{
 if($('password').type==='text')return maskPassword();
 $('password').type='text';
 reveal.textContent='Hide';
 reveal.setAttribute('aria-label','Hide password');
});
listen('login-form','submit',async()=>{
 maskPassword();
 const submit=$('login-submit');
 submit.textContent='Signing in…';
 try{
  const {role}=await api('login',{name:$('name').value.trim(),password:$('password').value});
  clearRoom();location.replace(role==='faculty'?'/':'/live');
 }catch(error){
  if(error.name==='TimeoutError'||error instanceof TypeError||error instanceof SyntaxError)
   throw Error('Could not reach ClassroomOS. Check your connection and try again.');
  if(error.status===401){
   $('password').focus();
   $('password').select();
   throw Error('Check your username and password and try again.');
  }
  throw error;
 }finally{submit.textContent='Sign in';}
});
listen('logout','click',async()=>{
 await api('logout',{});clearRoom();location.replace('/login');
});
function row(parent,left,right){
 const line=document.createElement('div');line.className='row';
 const title=document.createElement('div');title.textContent=left;
 const value=document.createElement('strong');value.textContent=right;
 line.append(title,value);parent.append(line);
}
async function refresh(){
 const {students,reports}=await api('roster');
 $('count').textContent='Students · '+students.length;
 $('students').textContent=students.length?'':'No students enrolled yet.';
 for(const s of students)row($('students'),s.name,'Section '+s.section);
 $('reports').textContent=reports.length?'':'No reports yet.';
 for(const r of reports)row($('reports'),r.day+' · '+r.section+' · '+r.name+' · Step '+(r.step+1)+' · '+r.topic,r.status);
}
listen('refresh','click',refresh);
listen('dismiss','click',()=>{$('secret').textContent='';$('credentials').hidden=true;});
listen('enrol','submit',async()=>{
 const result=await api('roster',{name:$('name').value.trim(),section:$('section').value});
 $('secret').textContent=result.name+' / '+result.password;
 $('credentials').hidden=false;$('name').value='';
 await refresh();
});
if($('enrol'))refresh().catch(showError);
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
