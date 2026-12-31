import {parseSyllabus} from './course-profile.mjs';

const heading=/^(?:module|unit|chapter|section)\s*[-–—.:]?\s*(?:\d+|[ivxlcdm]+|[a-z])\b/i;
const stop=/^(?:list of\s+)?(?:(?:suggested|recommended|prescribed|essential)\s+)?(?:text\s*books?|references?|reference books?|reading list|course (?:learning )?outcomes?|learning outcomes?|assessment scheme|evaluation scheme|bibliography)\s*[:.\-]?\s*$/i;
const clean=s=>s.replace(/[\u00ad\u200b]/g,'').replace(/\s+/g,' ').trim();
export const maxSize=8*1024*1024;
export function outlineFromText(text){
 if(!text.trim())throw Error('No readable text found. For scanned documents, use a searchable PDF or Word file.');
 if(text.length>180000)throw Error('Choose a shorter document containing just the course syllabus.');
 const lines=text.split(/\r?\n/).map(clean).filter(Boolean);
 if(lines.every(s=>s.split('|').length===3))return parseSyllabus(text);
 const first=lines.findIndex(s=>heading.test(s));
 const content=lines.findIndex(s=>/^(course content[s]?|syllabus|course outline|detailed syllabus)\s*:?$/i.test(s));
 const body=lines.slice(first>=0?first:content>=0?content+1:0);
 const rows=[];
 let name='Course topics',paragraph='';
 const flush=()=>{
  const parts=paragraph.split(/\s*[;•▪●]+\s*|(?<=[.])\s+(?=[A-Z])|,\s+(?=[A-Z])/);
  for(let part of parts){
   part=clean(part).replace(/^[\-–—*•●▪\s]+/,'').replace(/[|]/g,' / ');
   if(!part)continue;
   const time=part.match(/\s*[(\[]?\s*(\d{1,3})\s*(minutes?|mins?|hours?|hrs?)\s*[)\]]?\s*$/i);
   let minutes=45;
   if(time){
    const n=Number(time[1])*(/^h/i.test(time[2])?60:1);
    if(n>=5&&n<=240){minutes=n;part=part.slice(0,time.index).trim();}
   }
   while(part){
    const end=part.length>200?part.lastIndexOf(' ',200):part.length;
    if(end<1)throw Error('Could not separate the topics. Try a shorter document or enter them manually.');
    const title=part.slice(0,end).trim();
    if(title)rows.push([name,title,minutes]);
    part=part.slice(end).trim();
   }
  }
  paragraph='';
 };
 for(let line of body){
  if(stop.test(line))break;
  if(/^(?:page\s*)?\d+(?:\s*(?:of|\/)\s*\d+)?$/i.test(line))continue;
  if(heading.test(line)){
   flush();
   const h=line.match(heading)[0],rest=line.slice(h.length).replace(/^\s*[:.–—-]?\s*/,'');
   const inline=line.length>100||/[;•]|,\s+/.test(rest);
   name=(inline?h:line).replaceAll('|',' / ').replace(/[:\s]+$/,'').slice(0,100).trim();
   if(!inline)continue;
   line=rest;
  }
  const bullet=/^(?:[•●▪*–—-]|\d+(?:\.\d+)*[.)])\s*/;
  if(paragraph&&(bullet.test(line)||!/[,-]$/.test(paragraph)&&(!/^[a-z]/.test(line)||paragraph.length<65)))flush();
  paragraph=clean(paragraph+' '+line.replace(bullet,''));
 }
 flush();
 if(!rows.length)throw Error('No topics found. Try the course content pages or add topics manually.');
 const unique=new Map();
 for(const row of rows){
  const key=row.slice(0,2).join('|').toLowerCase();
  if(!unique.has(key))unique.set(key,row.join(' | '));
 }
 return parseSyllabus([...unique.values()].join('\n'));
}

async function pdfText(data){
 const pdf=await import('./pdf-reader.mjs');
 pdf.GlobalWorkerOptions.workerSrc='/src/pdf-worker.mjs';
 const task=pdf.getDocument({data,isEvalSupported:false,disableFontFace:true,useWorkerFetch:false,useWasm:false,enableXfa:false});
 const timer=setTimeout(()=>task.destroy(),30000);
 try{
  const doc=await task.promise;
  if(doc.numPages>60)throw Error('Choose a PDF with at most 60 pages.');
  let text='';
  for(let i=1;i<=doc.numPages;i++){
   const page=await doc.getPage(i);
   const content=await page.getTextContent();
   let y=null;
   for(const item of content.items){
    if(typeof item.str!=='string')continue;
    if(y!==null&&Math.abs(item.transform[5]-y)>4)text+='\n';
    text+=item.str+(item.hasEOL?'\n':' ');
    y=item.transform[5];
    if(text.length>180000)throw Error('Choose a shorter PDF containing just the syllabus.');
   }
   text+='\n';page.cleanup();
  }
  return text;
 }finally{clearTimeout(timer);await task.destroy();}
}
async function wordText(data){
 const {unzipSync}=await import('./zip-reader.mjs');
 const key='word/document.xml';
 let seen=false;
 const file=unzipSync(data,{filter:entry=>{
  if(entry.name!==key)return false;
  if(seen||!entry.originalSize||entry.originalSize>4000000)throw Error('Invalid or oversized Word document.');
  seen=true;return true;
 }})[key];
 if(!file)throw Error('Choose a Word .docx document.');
 const xml=new TextDecoder().decode(file);
 if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('Unsupported document structure.');
 const doc=new DOMParser().parseFromString(xml,'application/xml');
 if(doc.querySelector('parsererror'))throw Error('Could not read this Word document.');
 return [...doc.getElementsByTagNameNS('*','p')].map(p=>[...p.getElementsByTagNameNS('*','t')].map(t=>t.textContent).join('')).join('\n');
}
function htmlText(source){
 if(source.length>1500000)throw Error('Choose a smaller syllabus page.');
 // Template content stays inert. Only plain text leaves this fragment.
 const template=document.createElement('template');
 template.innerHTML=source;
 const doc=template.content;
 doc.querySelectorAll('script,style,nav,header,footer,noscript,iframe,object,svg,form,template').forEach(el=>el.remove());
 const root=doc.querySelector('main,article')??doc;
 root.querySelectorAll('br,p,div,li,h1,h2,h3,h4,h5,tr,td,th,section').forEach(el=>{el.before('\n');el.after('\n');});
 return root.textContent;
}
export async function extract(data,mime){
 if(!data.length||data.length>maxSize)throw Error('Choose a nonempty file up to 8 MB.');
 const magic=new TextDecoder().decode(data.slice(0,10));
 let text;
 if(magic.startsWith('%PDF-'))text=await pdfText(data);
 else if(magic.startsWith('PK'))text=await wordText(data);
 else if(mime==='text/html')text=htmlText(new TextDecoder().decode(data));
 else if(mime==='text/plain')text=new TextDecoder('utf-8',{fatal:true}).decode(data);
 else throw Error('Choose a searchable PDF or Word .docx file. Save older .doc files as .docx first.');
 return outlineFromText(text);
}
