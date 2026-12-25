import {liveApi} from './live-api.mjs';
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.mjs':'application/javascript; charset=utf-8'};
process.umask(0o077);
const pilot=process.argv.includes('--pilot')?(await import('./pilot.mjs')).pilot():null;
const server=createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://localhost');
    const pathname=decodeURIComponent(url.pathname);
    if(!/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(req.headers.host??'')){res.writeHead(403);res.end('Loopback only');return;}
    if(pilot&&await pilot(req,res,pathname))return;
    if(pathname.startsWith('/api/live/')){await liveApi(req,res,pathname);return;}
    if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return;}
    const pages={'/':'index.html','/live':'live.html',...(pilot?{'/login':'login.html','/roster':'roster.html'}:{})};
    if(!Object.hasOwn(pages,pathname)&&!pathname.startsWith('/src/')){res.writeHead(404);res.end('Not found');return;}
    const path=resolve(root,pages[pathname]??'.'+pathname);
    if((pathname.startsWith('/src/')&&!path.startsWith(resolve(root,'src')+sep))||!path.startsWith(resolve(root)+sep)||!types[extname(path)]){res.writeHead(404);res.end('Not found');return;}
    if(!(await stat(path)).isFile()) throw new Error('Not found');
    let body=await readFile(path);
    if(pilot&&extname(path)==='.html'&&req.actor){
      const links=(req.actor.role==='faculty'?'<a href="/roster">Roster</a>':'')+'<button class="secondary" id="logout">Sign out</button>';
      body=body.toString().replace(/<span class="mode">.*?<\/span>/,'<div class="account-links">'+links+'</div>')
        .replace('</body>','<script type="module" src="/src/account.mjs"></script></body>')
        .replace('No real student accounts or AI.','Local DSA pilot · synthetic accounts only.')
        .replace('This room lasts until server restart or expiry; no AI tutor or real student account is connected.','Room access expires on restart or after four hours. The latest report per step stays in the local database.');
    }
    res.writeHead(200,{'Content-Type':types[extname(path)],'X-Content-Type-Options':'nosniff','Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"});
    res.end(req.method==='HEAD'?undefined:body);
  }catch{res.writeHead(404);res.end('Not found');}
});
server.listen(Number(process.env.PORT||(pilot?3100:3000)),'127.0.0.1',()=>console.log('ClassroomOS available at http://localhost:'+server.address().port));
