import {escapeText as esc} from './workspace.mjs';
import {mountEditor} from './syllabus-editor.mjs';
import {extract,maxSize} from './syllabus-import.mjs';
import {parseSyllabus} from './course-profile.mjs';

export function importPanel(d={},remote=true){
 return `<section class="course-import">
 <h3>Bring in your syllabus</h3>
 <label class="document-picker">Choose a PDF or Word document
 <input id="syllabus-file" type="file" accept=".pdf,.docx,.txt"></label>
 <p class="small">Searchable PDF, Word (.docx) or text · up to 8 MB. Files are read in this browser.</p>
 <label for="course-source">${remote?'Or paste a public syllabus URL':'Syllabus URL · reference only'}</label>
 <div class="source-row"><input name="source" type="url" id="course-source" maxlength="500" placeholder="https://…" value="${esc(d.source)}">
 ${remote?'<button type="button" class="secondary" id="import-link">Import URL</button>':''}</div>
 <p class="small">${remote?'ClassroomOS will fetch the public page or document. Use links without sign-in or private access codes. ':''}The original file stays out of your saved course.</p>
 <button type="button" class="link" id="manual-outline">Enter topics manually</button>
 <p role="status" aria-live="polite" id="import-status"></p>
 <textarea hidden id="course-syllabus" name="syllabus">${esc(d.syllabus)}</textarea>
 <div id="import-preview" class="outline-editor"></div>
 <label class="check tick"><input type="checkbox" id="syllabus-verified" name="verified" ${d.verified?'checked':''}>I have reviewed the syllabus and timings.</label>
 </section>`;
}
function serialize(modules){
 return modules.flatMap(m=>m.topics.map(([,title,n])=>[m.name,title,n].join(' | '))).join('\n');
}
function recover(text){
 try{return parseSyllabus(text);}catch{
  const modules=[];
  for(const line of text.split('\n')){
   const [name='',title='',mins='45']=line.split('|').map(s=>s.trim());
   if(modules.at(-1)?.name!==name)modules.push({id:'m'+(modules.length+1),name,topics:[]});
   modules.at(-1).topics.push(['extra-'+crypto.randomUUID(),title,Number(mins)||0]);
  }
  return modules;
 }
}
export function mountImport(form){
 const get=id=>form.querySelector('#'+id);
 const file=get('syllabus-file'),url=get('course-source'),field=get('course-syllabus'),review=get('syllabus-verified');
 const status=get('import-status'),preview=get('import-preview');
 let busy=false;
 function show(modules,reset=true){
  const refresh=state=>{
   field.value=serialize(state.modules);
   if(reset)review.checked=false;
  };
  const read=mountEditor(preview,{modules,frozen:false},{},null,undefined,refresh);
  refresh(read());reset=true;
  const first=preview.querySelector('details');if(first)first.open=true;
 }
 if(field.value)show(recover(field.value),false);
 const replace=()=>!field.value||confirm('Replace the current syllabus preview? Other course details will stay.');
 get('manual-outline').onclick=()=>{
  if(busy||!replace())return;
  show(recover('Module 1 |  | 45'));status.textContent='Enter the topic name and estimated minutes.';
  preview.querySelector('[data-field=title]').focus();
 };
 async function load(selected){
  if(busy)return;
  if(!selected&&(!url.value.trim()||!url.checkValidity())){status.textContent='Paste a public HTTPS URL first.';return;}
  if(!replace())return;
  review.checked=false;
  busy=true;status.textContent='Reading syllabus…';form.inert=true;
  try{
   let bytes,mime;
   if(selected){
    if(selected.size>maxSize)throw Error('Choose a file up to 8 MB.');
    bytes=new Uint8Array(await selected.arrayBuffer());
    mime=/\.txt$/i.test(selected.name)?'text/plain':'';
   }else{
    const res=await fetch('/api/faculty/syllabus',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:url.value.trim()}),signal:AbortSignal.timeout(16000)});
    if(!res.ok)throw Error((await res.json()).error||'Could not fetch this page.');
    bytes=new Uint8Array(await res.arrayBuffer());mime=res.headers.get('X-Syllabus-Type');
   }
   const modules=await extract(bytes,mime);
   if(!form.isConnected)return;
   show(modules);
   status.textContent=(mime==='text/plain'?'Text imported. ':'Syllabus imported. ')+'Review the outline for missing or extra topics. Estimates default to 45 minutes where no duration was found.';
  }catch(err){
   status.textContent=err.name==='PasswordException'?'Choose an unlocked PDF.':
    err.name==='Error'?err.message:'Could not read that source. Try an unlocked, searchable PDF, Word .docx or text file.';
  }finally{form.inert=false;busy=false;}
 }
 file.onchange=()=>{const f=file.files[0];file.value='';if(f)load(f);};
 if(get('import-link')){
  get('import-link').onclick=()=>load(null);
  url.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();load(null);}};
 }
 url.oninput=()=>{review.checked=false;};
}
