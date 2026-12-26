// No provider calls; same-origin, loopback-only teaching demo.
export const HOST_KEY='classroomos.live.host';
export const STUDENT_KEY='classroomos.live.student';
export async function request(path,{token,body}={}){
 const response=await fetch('/api/live/'+path,{method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)}),cache:'no-store',signal:AbortSignal.timeout(8000)});
 const data=await response.json();
 if(!response.ok)throw Object.assign(new Error(data.error??'Classroom request failed.'),{status:response.status});
 return data;
}
export async function launchLive(contract){
 // Avoid creating a room we cannot recover when sessionStorage is unavailable.
 const existing=sessionStorage.getItem(HOST_KEY);
 sessionStorage.setItem(HOST_KEY,existing??'');
 if(existing){
  let current;try{current=await request('state',{token:existing});}catch(err){if(err.status!==401)throw err;}
  if(current&&current.role==='faculty'&&current.status!=='ended'){
   if(current.course!==contract.courseId||current.section!==contract.sectionId||current.date!==contract.date){
    if(!confirm('Section '+current.section+' on '+current.date+' already has an open room in this tab. Return to it to end that class first?'))return;
   }
   location.assign('/live?role=faculty');return;
  }
 }
 const result=await request('create',{body:{contract}});
 sessionStorage.setItem(HOST_KEY,result.token);
 location.assign('/live?role=faculty');
}
