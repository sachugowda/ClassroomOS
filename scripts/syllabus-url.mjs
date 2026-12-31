import {lookup} from 'node:dns/promises';
import {get} from 'node:https';
import {isIP,BlockList} from 'node:net';
import {deny} from './identity.mjs';

const limit=8*1024*1024;
const reserved=new BlockList();
for(const [base,bits] of [
 ['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],['169.254.0.0',16],
 ['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],['192.88.99.0',24],['192.168.0.0',16],
 ['198.18.0.0',15],['198.51.100.0',24],['203.0.113.0',24],['224.0.0.0',3],['168.63.129.16',32]
])reserved.addSubnet(base,bits);

export function publicURL(value){
 let url;
 try{url=new URL(value);}catch{}
 if(typeof value!=='string'||value.length>500||url?.protocol!=='https:'||url.port||url.username||url.password||
    !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname)||isIP(url.hostname))
  deny('Use a public HTTPS link to a syllabus page or document.');
 return url;
}
function request(url,address,signal){
 // Connect only to the address checked below, keeping the original TLS server name.
 return new Promise((resolve,reject)=>{
  const req=get(url,{agent:false,family:4,autoSelectFamily:false,signal,
   lookup:(_host,_opts,cb)=>cb(null,address,4),
   headers:{Accept:'text/html, text/plain, application/pdf, application/vnd.openxmlformats-officedocument.wordprocessingml.document','Accept-Encoding':'identity'}
  },resolve);
  req.on('error',reject);
 });
}
export async function download(value,resolve=lookup,open=request){
 const signal=AbortSignal.timeout(12000);
 let url=publicURL(value);
 for(let i=0;i<4;i++){
  const addresses=await resolve(url.hostname,{family:4,all:true});
  if(!addresses.length||addresses.some(({address})=>isIP(address)!==4||reserved.check(address)))deny('Only public syllabus sites are supported.');
  signal.throwIfAborted();
  const response=await open(url,addresses[0].address,signal);
  try{
   if([301,302,303,307,308].includes(response.statusCode)&&response.headers.location){
    url=publicURL(new URL(response.headers.location,url).href);continue;
   }
   if(response.statusCode!==200)deny('The site did not return a public document. Download it and choose the file instead.');
   const mime=(response.headers['content-type']??'').split(';')[0].trim().toLowerCase();
   if(!['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','text/html','text/plain','application/octet-stream'].includes(mime))
    deny('Use a public HTML page, PDF, DOCX or plain text document.');
   if(Number(response.headers['content-length'])>limit)deny('Choose a document up to 8 MB.');
   const chunks=[];let size=0;
   for await(const part of response){
    size+=part.length;if(size>limit)deny('Choose a document up to 8 MB.');
    chunks.push(part);
   }
   return {mime,data:Buffer.concat(chunks)};
  }finally{response.destroy();}
 }
 deny('Too many redirects. Use the final public document link.');
}
let active=0;
export async function serveSyllabus(res,value){
 if(active>=3)deny('Imports are busy. Try again shortly.',429);
 active++;
 try{
  const {data,mime}=await download(value);
  res.writeHead(200,{'Content-Type':'application/octet-stream','X-Syllabus-Type':mime,'X-Content-Type-Options':'nosniff','Cache-Control':'no-store'});
  res.end(data);
 }catch(error){
  if(error.status)throw error;
  deny('Could not read this site. Download the document and choose the file instead.',422);
 }finally{active--;}
}
