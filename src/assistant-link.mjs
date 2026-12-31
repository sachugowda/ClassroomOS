import {topics} from './curriculum.mjs';
import {formats} from './lesson-resources.mjs';
import {importPackage} from './faculty-studio.mjs';
export async function linkRequest(input,path='/api/assistant'){
 const res=await fetch(path,{cache:'no-store',signal:AbortSignal.timeout(12000),
  ...(input?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)}:{})});
 const data=await res.json();
 if(!res.ok)throw Error(data.error||'Connection unavailable.');
 return data;
}
export function description(s){
 if(s.mode==='planning')return 'Section '+s.section+' · '+s.date+' · '+formats[s.format];
 return 'Section '+s.section+' · '+s.date+' · '+(s.titles??s.ids.map(id=>topics.find(t=>t.id===id)?.title??id)).join(' + ')+
  ' · '+s.duration+' min · '+s.language+' · '+formats[s.format]+' · '+s.pedagogy+' · '+s.autonomy;
}
export function assistantPanel(disabled){
 return '<details class="studio-details" id="assistant-panel"><summary>Connect an AI assistant (MCP)</summary>'+
  '<p>Share a brief for one or two DSA topics for 30 minutes. Your assistant can send one proposal. Check for the proposal before signing out. No student records, lesson notes or files are sent.</p>'+
  '<ol><li>Select your topics and classroom resources, then share the brief.</li>'+
  '<li>In a compatible assistant, add the server URL below as a custom MCP connector with OAuth. Allow access in this browser.</li>'+
  '<li>Ask the assistant to call get_lesson_brief and propose_lesson. Return here and check for a draft before signing out. Approving a connection does not approve a lesson.</li></ol>'+
  '<label for="assistant-url">MCP server URL</label><input readonly id="assistant-url" value="'+location.origin+'/mcp">'+
  '<p class="small">Experimental · Requires a compatible account. Hosted assistants need a public HTTPS server. The assistant’s usage limits apply.</p>'+
  '<div class="actions">'+[['share','Share lesson brief'],['check','Check for draft'],['stop','Stop sharing']].map(([key,title])=>
    '<button type="button" class="secondary" data-action="assistant-'+key+'"'+(key==='stop'?'':disabled)+'>'+title+'</button>').join('')+
  '</div><p id="assistant-status" role="status" class="small"></p></details>';
}
export async function exchange(action,settings,saveFirst,scope=topics){
 const titles=settings.ids.map(id=>scope.find(t=>t.id===id)?.title);
 if(settings.ids.some((id,i)=>topics.find(t=>t.id===id)?.title!==titles[i]))settings={...settings,titles};
 const panel=document.getElementById('assistant-panel');
 const status=document.getElementById('assistant-status');
 const tell=text=>{status.textContent=text;};
 const buttons=Array.from(panel.querySelectorAll('button:enabled'));
 if(action==='share'){
  if(!settings.ids.length||settings.ids.length>2){tell('Select one or two DSA topics first.');return;}
  if(!confirm((saveFirst?'Save your current lesson as a private draft first. ':'Your approved lesson will not change. ')+ 'Share topics and teaching settings for 30 minutes? This replaces any previous connection and pending proposal in this sign-in. Section and date stay in ClassroomOS.\n\n'+description(settings)))return;
 }
 if(action==='stop'&&!confirm('Disconnect the assistant and discard its pending proposal? Your editor stays unchanged.'))return;
 buttons.forEach(b=>b.disabled=true);
 tell('Checking lesson connection…');
 try{
  if(action==='share'&&saveFirst)await saveFirst();
  const data=await linkRequest(action==='check'?undefined:{action,...settings});
  if(!panel.isConnected)return;
  if(!data.active){tell(action==='stop'?'Sharing stopped.':'No active brief. Share a lesson to begin.');return;}
  if(data.settings.mode==='planning'){tell('Go to Today → Plan with Claude or ChatGPT → Check and open draft.');return;}
  const until=new Date(data.expires).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});
  const summary=description(data.settings)+' · Expires at '+until+'. ';
  if(JSON.stringify(data.settings.titles)!==JSON.stringify(settings.titles)||Object.keys(data.settings).some(k=>JSON.stringify(data.settings[k])!==JSON.stringify(settings[k]))){
   tell(summary+'Open this lesson with matching settings to retrieve the proposal.');return;
  }
  if(!data.proposal){tell(summary+(data.connected?'Connected. No proposal yet.':'Brief ready. Connect your assistant.'));return;}
  tell(summary+'Proposal ready for review.');
  const pkg=importPackage(JSON.stringify(data.proposal),settings.ids,scope);
  if(confirm(saveFirst?'Save this proposal as your private draft? It replaces the lesson package and timing. Review it before approving.':'Load these edits for review? This replaces unsaved fields and timing in the editor. The approved lesson stays unchanged.'))return pkg;
 }catch(error){tell(error.message);}
 finally{buttons.forEach(b=>b.disabled=false);}
}
