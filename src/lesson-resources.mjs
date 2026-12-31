import {escapeText as esc} from './workspace.mjs';
import {presentationSlides} from './projector.mjs';
import {ACTIVITY_CATALOG,validateActivityIds} from './activities.mjs';
import {publicPackage,duplicatedGuide,validatePackage} from './faculty-studio.mjs';

export const formats={mixed:'Phones and laptops',paper:'Paper or phone notes',python:'Python lab'};
export function resourceControls(format,enabled,disabled,isDSA){
 return '<label for="resource-format">Classroom resources</label><select id="resource-format" class="full"'+disabled+'>'+
 Object.entries(formats).filter(([key])=>isDSA||key!=='python').map(([key,title])=>'<option value="'+key+'"'+(key===format?' selected':'')+'>'+title+'</option>').join('')+
 '</select><p class="small">Build an editable template for the selected setup. '+
 (enabled?'OpenAI drafts use one API request for up to two DSA topics.':'Direct AI drafting is off. You can also prepare a brief for your own AI assistant below.')+'</p>'+
 (enabled?'<button type="button" class="secondary" data-action="ai-draft"'+disabled+'>Draft with OpenAI</button>':'');
}

export async function generateDraft(plan,scope,profile,duration){
 const ids=plan.topicIds;
 if(!ids.length||ids.length>2)throw Error('Choose one or two topics for AI drafting.');
 const {pedagogy,autonomy}=profile;
 const format=plan.resourceFormat;
 const titles=ids.map(id=>scope.find(t=>t.id===id)?.title).join(', ');
 if(!confirm('Send one potentially billable request to OpenAI?\n\n'+titles+'\n'+duration+' minutes · '+formats[format]+' · '+pedagogy+' · '+autonomy+'\n\nOnly these settings, topic titles and IDs are sent. This replaces the current package and proposed timing if successful. A failed attempt can consume one request.'))return null;
 const layout=document.querySelector('.layout');
 const status=document.getElementById('notice');
 layout.inert=true;
 status.textContent='Preparing your draft…';
 try{
  const res=await fetch('/api/faculty/draft',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({confirmed:true,ids,pedagogy,autonomy,format,duration}),signal:AbortSignal.timeout(50000)});
  const result=await res.json();
  if(!res.ok)throw Error(result.error||'Draft unavailable.');
  return validatePackage(result,ids,scope);
 }finally{layout.inert=false;status.textContent='';}
}

export function diagramHtml(slide){
 return slide.cards?'<div class="concept-diagram">'+slide.cards.map(([name,value])=>
  '<div><strong>'+esc(name)+'</strong><br>'+esc(value)+'</div>').join('')+'</div>':'';
}
export function slideText(slide){
 return slide.kind==='activity'?'Guided demonstration · '+ACTIVITY_CATALOG.find(a=>a.id===slide.activityId)?.title:slide.body;
}
function publicSlides(plan,scope){
 if(duplicatedGuide(plan.lessonPackage,plan.materials))throw Error('Remove duplicated private guidance from student material first.');
 const lessonItems=publicPackage(plan.lessonPackage,plan.topicIds,scope);
 const activityIds=validateActivityIds(plan.activityIds,plan.topicIds);
 return presentationSlides({...plan,lessonItems,activityIds},scope);
}
export function reviewDraft(plan,scope){
 const slides=publicSlides(plan,scope);
 const dialog=document.createElement('dialog');
 dialog.className='resource-review';
 dialog.setAttribute('aria-label','Draft slide review');
 dialog.innerHTML='<form method="dialog"><strong>Draft slides · '+slides.length+'</strong><button class="secondary">Back to editing</button></form>'+
  '<p class="small">Check the examples, resources and exit questions for mistakes or answers. This preview does not publish your work.</p>'+
  slides.map((s,i)=>'<section><span class="small">'+(i+1)+' · '+esc(s.label)+'</span><h3>'+esc(s.title)+'</h3>'+diagramHtml(s)+'<p class="multiline">'+esc(slideText(s))+'</p></section>').join('');
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 document.body.append(dialog);dialog.showModal();
}

export function slideFile(contract,scope){
 if(!contract?.lessonItems?.length)throw Error('Approve the lesson before downloading.');
 const slides=presentationSlides(contract,scope);
 return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
 '<title>ClassroomOS · '+esc(contract.date)+'</title><style>*{box-sizing:border-box}body{margin:0;color:#202236;font:clamp(18px,2.4vw,42px)/1.45 system-ui}section{min-height:100vh;padding:7vw;display:flex;flex-direction:column;justify-content:center;overflow-wrap:anywhere;border-top:6px solid #5145cd}small{color:#5145cd;font-weight:600}h1{font-size:1.36em;line-height:1.16}p{white-space:pre-wrap;margin:0}.concept-diagram{display:flex;flex-wrap:wrap;gap:1em;margin:1em 0;width:100%}.concept-diagram>div{flex:1 1 9em;border:1px solid #dad7fa;background:#f2f1ff;padding:1em;border-radius:12px;text-align:center;color:#1d2136}.concept-diagram strong{color:#5145cd}@page{size:landscape;margin:14mm}@media print{body{font-size:18pt}section{min-height:0;break-before:page;padding:10mm}section:first-child{break-before:auto}}</style><body>'+
 slides.map((s,i)=>'<section><small>'+esc(s.label)+' · '+(i+1)+' / '+slides.length+'</small><h1>'+esc(s.title)+'</h1>'+diagramHtml(s)+'<p>'+esc(slideText(s))+'</p></section>').join('')+'</body></html>';
}
export function downloadSlides(contract,scope){
 const file=slideFile(contract,scope);
 const url=URL.createObjectURL(new Blob([file],{type:'text/html;charset=utf-8'}));
 const link=document.createElement('a');link.href=url;link.download='lesson-'+contract.date+'.html';link.click();
 setTimeout(()=>URL.revokeObjectURL(url),30000);
}
