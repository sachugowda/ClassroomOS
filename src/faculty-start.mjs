import {escapeText as esc} from './workspace.mjs';
import {activeKeys} from './sections.mjs';
import {remainingDates} from './planner.mjs';
import {linkRequest} from './assistant-link.mjs';

export function sectionSetup(s,section,preferences=''){
 return `<section class="card"><h2>Set up your semester</h2>
 <p class="small">Prepare once and reuse across sections. Each section keeps its own dates and coverage.</p>
 <form id="sections-form">
 <div class="grid two"><label>Semester<input class="full" id="term-name" maxlength="60" placeholder="Even 2026–27" value="${esc(s.semester)}"></label>
 <label>Number of sections<input class="full" id="group-count" type="number" min="1" max="26" required value="${activeKeys(s).length}"></label>
 <label>Section labels in order (optional)<input class="full" id="group-labels" placeholder="CSE 1, CSE 2, IT" value="${esc(s.sectionLabels?.join(', '))}"></label>
 <label>Expected students per section<input class="full" type="number" id="group-size" min="1" max="9999" placeholder="90" value="${esc(s.expectedSize)}"></label></div>
 <label for="first-date">Add a teaching date for Section ${section} (optional)</label><input class="full" type="date" id="first-date">
 <p class="small">Use the section selector to switch. A–C support the DSA student pilot. Additional sections support faculty planning and presentations only.</p>
 ${preferences?'<details><summary>Teaching preferences · optional</summary>'+preferences+'</details>':''}
 <div class="actions"><button class="primary">Save semester</button></div></form></section>`;
}
export function planningPanel(s,section,today){
 const dates=remainingDates(s,today).filter(d=>!s.plans[d]);
 return `<details class="planning"><summary>Plan with Claude or ChatGPT · Section ${section}</summary>
 <p>Discuss the syllabus in your assistant and send one private lesson back here. You decide when to approve it.</p>
 ${dates.length?`<div class="grid two"><label>New draft date<select id="plan-date" class="full">${dates.map(d=>'<option>'+esc(d)+'</option>').join('')}</select></label>
 <label>Classroom resources<select class="full" id="plan-format"><option value="mixed">Phones and laptops</option><option value="paper">Paper or phone notes</option><option value="python">Python lab</option></select></label></div>
 <p class="small">Shares the section letter, class dates, topic IDs, recorded coverage, syllabus, duration, language and teaching approach for 30 minutes. No roster, files or lesson notes.</p>
 <label class="check"><input type="checkbox" id="plan-notes">Also share my teaching profile notes</label>
 <div class="actions"><button class="primary" data-action="plan-share">Share section plan</button></div>`:
 '<p class="small">Add an upcoming teaching date without a saved lesson to start.</p><button class="secondary" data-action="calendar">Open calendar</button>'}
 <p class="small">Connect this MCP URL in your assistant using OAuth. Authorize in this browser, then start a conversation.</p>
 <input class="full" readonly aria-label="Planning MCP URL" value="${esc(location.origin)}/mcp">
 <label for="plan-prompt">Try this prompt</label>
 <textarea readonly id="plan-prompt" rows="9">Call get_next_class. What is my next class and what did I cover recently? Suggest topics for the shared draft date. Discuss them with me, then use get_lesson_brief to prepare slides, examples, an activity and an exit check. Wait until I say save before calling save_lesson_draft.</textarea>
 <div class="actions"><button class="secondary" data-action="plan-check">Check and open draft</button><button class="link" data-action="plan-stop">Disconnect</button></div>
 <p id="plan-status" role="status"></p></details>`;
}
export async function planningAction(action,section,today){
 const node=document.getElementById('plan-status');
 let request;
 if(action==='plan-share'){
  const date=document.getElementById('plan-date').value;
  if(!confirm('Allow one new private draft for Section '+section+' on '+date+'? This replaces any pending assistant exchange. Review the shared information before connecting.'))return;
  request={action:'plan',date,section,today,format:document.getElementById('plan-format').value,preferences:document.getElementById('plan-notes').checked};
 }else if(action==='plan-stop'){
  if(!confirm('End the current assistant connection, including any pending proposal? Saved lessons will stay.'))return;
  request={action:'stop'};
 }
 const data=await linkRequest(request);
 if(!node.isConnected)return;
 if(!data.active){node.textContent='No active connection. Previously saved drafts are available after reloading Today.';return;}
 const s=data.settings;
 if(s.mode!=='planning'){node.textContent='A single lesson is shared. Open Session Studio to check for its proposal.';return;}
 if(data.saved)return s;
 node.textContent='Section '+s.section+' · '+s.date+' · '+(data.connected?'Connected. Waiting for a draft.':'Ready. Authorize your assistant.')+' Access ends at '+new Date(data.expires).toLocaleTimeString()+'.';
}
