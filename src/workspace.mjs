import {durationFor,timeFor} from './clock.mjs';
import {activeKeys} from './sections.mjs';
const paths={
 layers:'M2 7l10-5 10 5-10 5z M2 12l10 5 10-5 M2 17l10 5 10-5',
 today:'M3 5h18v16H3z M3 10h18 M8 3v4 M16 3v4 M8 15h3',
 book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
 edit:'M4 20l1-5L17 3l4 4-12 12z M14 6l4 4',
 screen:'M2 4h20v13H2z M12 17v4 M8 21h8',
 clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M12 6v6l4 2',
 right:'M9 6l6 6-6 6',arrow:'M4 12h16 M14 6l6 6-6 6',
 check:'M4 12l5 5L20 6', play:'M6 4l13 8-13 8z',
 chart:'M4 20V9 M12 20V4 M20 20v-7',plus:'M4 12h16 M12 4v16',
 student:'M2 9l10-5 10 5-10 5z M6 12v5q6 5 12 0v-5 M22 9v8'
};
export const icon=k=>'<svg class="glyph" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>';
export const escapeText=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const format=(date,options)=>new Date(date+'T12:00:00').toLocaleDateString('en-GB',options);
const esc=escapeText;
export function todayPage({s,next,section,topicName,coverage,capacity,ready,canLaunch=true}){
 const plan=s.plans[next],phases=plan?.phases??[];
 const upcoming=s.dates.filter(d=>d>next&&!s.cancelled.includes(d)&&s.plans[d]?.state!=='completed').slice(0,3);
 const title=p=>p?.topicIds.map(topicName).join(' & ')||'Choose lesson topics';
 const badge=p=>p?.state==='approved'?'<span class="approved">'+icon('check')+'Approved</span>':p?'Draft':'Unplanned';
 const launch=ready&&canLaunch?'<button class="primary" data-action="today-live">'+icon('play')+'Open classroom</button>':'';
 return '<section class="spotlight" data-next="'+esc(next)+'">'+(next?
  '<div class="flex items-center justify-between gap-3"><div class="flex items-center gap-3"><b class="accent">Next class</b><time datetime="'+next+'">'+format(next,{weekday:'short',day:'numeric',month:'short',year:'numeric'})+'</time></div><span class="small">'+badge(plan)+'</span></div>'+
  '<h2>'+esc(title(plan))+'</h2><p>Section '+section+(timeFor(s,next)?' · '+esc(timeFor(s,next)):'')+' &nbsp; · &nbsp; '+durationFor(s,next)+' min'+(phases.length?' &nbsp; · &nbsp; '+phases.length+' lesson stages':'')+'</p>'+
  '<div class="actions">'+launch+'<button class="'+(ready?'secondary':'primary')+'" data-action="studio">'+icon('edit')+(plan?'Edit lesson':'Prepare lesson')+'</button>'+
  (ready?'<button class="secondary" data-action="today-preview">'+icon('screen')+'Preview slides</button>':'')+'</div>':
  '<b class="accent">Next class</b><h2>Plan your next class</h2><p>Add teaching dates for Section '+section+' to begin preparing a lesson.</p><div class="actions"><button class="primary" data-action="calendar">'+icon('plus')+'Add teaching dates</button></div>')+
  '</section><div class="today-grid"><section><div class="block-title"><h2>Lesson plan</h2><span class="small">'+(phases.length?durationFor(s,next)+' minutes':'')+'</span></div>'+
  (phases.length?phases.map((p,j)=>'<div class="agenda"><span class="number">'+(j+1)+'</span><span class="flex-1">'+esc(p.name)+'</span><span class="small">'+p.minutes+' min</span></div>').join(''):
  '<p class="empty">'+(next?'Prepare a lesson to see its teaching sequence.':'Your lesson sequence will appear here.')+'</p>')+
  '</section><section><div class="block-title"><h2>Coming up</h2><button class="link" data-action="calendar">Calendar '+icon('arrow')+'</button></div>'+
  (upcoming.length?upcoming.map(d=>'<button class="agenda coming" data-action="upcoming" data-date="'+d+'"><span class="day">'+format(d,{month:'short'})+'<b>'+d.slice(-2)+'</b></span><span class="flex-1">'+esc(title(s.plans[d]))+'<small>'+format(d,{weekday:'long'})+' '+esc(timeFor(s,d))+' · Section '+section+'</small></span><span class="small">'+badge(s.plans[d])+'</span>'+icon('right')+'</button>').join(''):'<p class="empty">No later classes scheduled.</p>')+
  '<div class="coverage-link"><button class="link" data-action="syllabus">Syllabus coverage '+icon('right')+'</button><span class="small">'+coverage.completed+' of '+coverage.total+' topics</span></div><progress aria-label="Topics taught" max="'+coverage.total+'" value="'+coverage.completed+'"></progress><p class="small">Based on topics marked as taught</p></section></div>'+
  '<details class="planning"><summary>Teaching capacity · '+capacity.available+' upcoming sessions</summary><p>'+capacity.minutes+' available minutes · '+capacity.shortfall+' min estimated content gap. Review timing before adding more topics.</p></details>';
}

// Use the last saved section when possible. Older workspaces have no section preference.
export function startingSection(sections,today){
 const keys=activeKeys(sections);
 const next=key=>sections[key].dates.find(d=>d>=today&&!sections[key].cancelled.includes(d)&&sections[key].plans[d]?.state!=='completed');
 const upcoming=keys.filter(next).sort((a,b)=>next(a).localeCompare(next(b)));
 const available=upcoming.length?upcoming:keys.filter(k=>sections[k].dates.some(d=>!sections[k].cancelled.includes(d)));
 return available.includes(sections.lastSection)?sections.lastSection:available[0]??'A';
}

export function classFinder(sections,topicName){
 const keys=activeKeys(sections);
 const rows=keys.flatMap(key=>sections[key].dates.filter(d=>!sections[key].cancelled.includes(d))
  .map(date=>({date,key,plan:sections[key].plans[date]}))).sort((a,b)=>a.date.localeCompare(b.date));
 if(!rows.length)return '';
 return '<details class="planning"><summary>All classes · Sections '+new Intl.ListFormat('en').format(keys).replace(', and ',' and ')+' ('+rows.length+')</summary>'+
  rows.map(({date,key,plan})=>'<button type="button" class="agenda coming" data-action="open-class" data-section="'+key+'" data-date="'+esc(date)+'">'+
   '<span>Section '+key+' · '+esc(date)+'</span><span class="flex-1">'+esc(plan?.topicIds.map(topicName).join(' & ')||'Calendar only')+
   '</span><span class="small">'+esc(plan?.state??'No saved lesson')+'</span></button>').join('')+'</details>';
}
