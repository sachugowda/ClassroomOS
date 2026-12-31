import {liveApi} from './live-api.mjs';
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.mjs':'application/javascript; charset=utf-8'};
process.umask(0o077);
const cloud=process.argv.includes('--cloud');
const pgMode=cloud||process.argv.includes('--postgres');
let db,origin;
if(pgMode){
 const {postgres,connection,cloudOrigin}=await import('./postgres.mjs');
 try{
  if(cloud)origin=cloudOrigin(process.env.CLASSROOM_ORIGIN);
  db=await postgres(connection(process.env,cloud));
 }catch{console.error('Pilot startup failed. Check origin, database, TLS and schema.');process.exit(1);}
}
const pilot=pgMode||process.argv.includes('--pilot')?(await import('./pilot.mjs')).pilot(db,origin?.origin):null;
const server=createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://localhost');
    const pathname=decodeURIComponent(url.pathname);
    if(cloud){
      if(req.headers.host!==origin.host){res.writeHead(403);res.end();return;}
      res.setHeader('Strict-Transport-Security','max-age=86400');
    }else if(!/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(req.headers.host??'')){res.writeHead(403);res.end('Loopback only');return;}
    if(pathname==='/authorize')res.setHeader('Referrer-Policy','no-referrer');
    if(pilot&&await pilot(req,res,pathname))return;
    if(pathname.startsWith('/api/live/')){await liveApi(req,res,pathname);return;}
    if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return;}
    const pages={'/':'index.html','/live':'live.html',...(pilot?{'/authorize':'authorize.html','/login':'login.html','/recap':'recap.html','/roster':'roster.html'}:{})};
    if(!Object.hasOwn(pages,pathname)&&!pathname.startsWith('/src/')){res.writeHead(404);res.end('Not found');return;}
    const readers=new Map([
      ['/src/pdf-reader.mjs',['pdfjs-dist','build/pdf.min.mjs']],
      ['/src/pdf-worker.mjs',['pdfjs-dist','build/pdf.worker.min.mjs']],
      ['/src/zip-reader.mjs',['fflate','esm/browser.js']]
    ]);
    if(readers.has(pathname)){
      const [pkg,file]=readers.get(pathname);
      const [source,license]=await Promise.all([file,'LICENSE'].map(f=>readFile(resolve(root,'node_modules',pkg,f),'utf8')));
      res.writeHead(200,{'Content-Type':types['.mjs'],'X-Content-Type-Options':'nosniff','Cache-Control':'no-cache'});
      res.end('/*!\n'+license.replaceAll('*/','* /')+'\n*/\n'+source);return;
    }
    if(pathname==='/src/pptxgen.bundle.mjs'){
      // Serve just the browser bundle and the bundled libraries' MIT notices.
      const [bundle,pptx,zip]=await Promise.all(['pptxgenjs/dist/pptxgen.bundle.js',
        'pptxgenjs/LICENSE','jszip/LICENSE.markdown'].map(file=>readFile(resolve(root,'node_modules',file),'utf8')));
      res.writeHead(200,{'Content-Type':types['.mjs'],'X-Content-Type-Options':'nosniff'});
      res.end('/*!\n'+pptx+'\n'+zip.split('GPL version 3')[0]+'\n*/\n'+bundle);return;
    }
    const path=resolve(root,pages[pathname]??'.'+pathname);
    if((pathname.startsWith('/src/')&&!path.startsWith(resolve(root,'src')+sep))||!path.startsWith(resolve(root)+sep)||!types[extname(path)]){res.writeHead(404);res.end('Not found');return;}
    if(!(await stat(path)).isFile()) throw new Error('Not found');
    let body=await readFile(path);
    if(pilot&&extname(path)==='.html'&&req.actor){
      const links=(req.actor.role==='faculty'?'<a href="/roster">Roster</a>':'')+'<button class="secondary" id="logout">Sign out</button>';
      body=body.toString().replace(/<span class="mode">.*?<\/span>/,'<div class="account-links">'+links+'</div>')
        .replace('</body>','<script type="module" src="/src/account.mjs"></script></body>')
        .replace('No real student accounts or AI.','Local DSA pilot · synthetic accounts only.')
        .replace('Planning stays in this browser.','Saved plans follow your faculty account.')
        .replace('<body class="workspace">','<body class="workspace" data-sync="account" data-ai="'+(req.aiEnabled?'enabled':'off')+'">')
        .replace('This room lasts until server restart or expiry; no AI tutor or real student account is connected.','Room access expires on restart or after four hours. The latest report per step stays in the local database.');
    }
    if(cloud&&extname(path)==='.html')body=body.toString().replaceAll('Live demo rooms are temporary on this computer.','Live rooms expire on server restart or after four hours.').replaceAll('Local pilot','Synthetic pilot').replaceAll('Local DSA pilot','Hosted DSA pilot').replaceAll('local database','pilot database');
    res.writeHead(200,{'Content-Type':types[extname(path)],'X-Content-Type-Options':'nosniff','Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"});
    res.end(req.method==='HEAD'?undefined:body);
  }catch{res.writeHead(404);res.end('Not found');}
});
server.listen(Number(process.env.PORT||(pilot?3100:3000)),cloud?'0.0.0.0':'127.0.0.1',()=>console.log(cloud?'Hosted synthetic pilot ready':'ClassroomOS available at http://localhost:'+server.address().port));
