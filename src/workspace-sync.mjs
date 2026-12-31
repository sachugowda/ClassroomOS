export function accountWorkspace(){
 let revision=0;
 const layout=document.querySelector('.layout');
 const status=document.createElement('div');
 status.className='workspace-status small';
 status.setAttribute('role','status');
 document.querySelector('.toolbar').after(status);
 let busy=false;
 window.addEventListener('beforeunload',e=>{if(busy){e.preventDefault();e.returnValue='';}});
 async function request(proposed,check=false){
  if(busy)throw Error('Wait for the current save to finish.');
  busy=true;
  // The wizard queues draft saves and keeps navigation interactive.
  layout.inert=!proposed?.onboarding;
  status.textContent=proposed?'Saving…':'Opening your workspace…';
  try{
   const response=await fetch('/api/workspace',{cache:'no-store',signal:AbortSignal.timeout(20000),
    ...(proposed?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision,document:proposed})}:{})});
   if(response.status===401)throw Error('Session expired. Sign in again in another tab, then retry.');
   if(response.status===413)throw Error('Workspace exceeds 4 MB. Shorten the material and try again.');
   const data=await response.json();
   if(!response.ok)throw Error(data.error||'Workspace unavailable.');
   if(check&&data.revision!==revision)throw Error('A different tab saved changes. Reload before starting class.');
   revision=data.revision;
   status.textContent=revision?'Saved to faculty account · Version '+revision:'New workspace · Saves to your faculty account';
   return data.document;
  }catch(err){
   status.textContent=proposed?'Save not confirmed · Keep this tab open':'Workspace unavailable · Reload to retry';
   throw err;
  }finally{
   busy=false;layout.inert=false;
  }
 }
 return {
  async open(legacy){
   let current;
   try{current=await request();}
   catch(e){layout.inert=true;status.textContent+=' · '+e.message;return null;}
   if(!current&&legacy){
    const button=document.createElement('button');
    button.className='secondary';
    button.textContent='Import browser plans';
    status.append(' · ',button);
    button.onclick=async()=>{
     if(!confirm('Upload the courses, calendars, drafts and private notes saved in this browser to your faculty account? Unsaved edits on this page will be lost.'))return;
     try{await request(legacy);location.reload();}
     catch(e){status.append(' · '+e.message+' ',button);}
    };
   }
   return current;
  },
  reload:()=>request(),check:()=>request(null,true),save:request
 };
}
