import {liveApi} from './live-api.mjs';
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.mjs':'application/javascript; charset=utf-8'};
const server=createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://localhost');
    const pathname=decodeURIComponent(url.pathname);
    if(!/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(req.headers.host??'')){res.writeHead(403);res.end('Loopback only');return;}
    if(pathname.startsWith('/api/live/')){await liveApi(req,res,pathname);return;}
    if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return;}
    if(pathname!=='/'&&pathname!=='/live'&&!pathname.startsWith('/src/')){res.writeHead(404);res.end('Not found');return;}
    const path=resolve(root,pathname==='/'?'index.html':pathname==='/live'?'live.html':'.'+pathname);
    if((pathname.startsWith('/src/')&&!path.startsWith(resolve(root,'src')+sep))||!path.startsWith(resolve(root)+sep)||!types[extname(path)]){res.writeHead(404);res.end('Not found');return;}
    if(!(await stat(path)).isFile()) throw new Error('Not found');
    const body=await readFile(path);
    res.writeHead(200,{'Content-Type':types[extname(path)],'X-Content-Type-Options':'nosniff','Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"});
    res.end(req.method==='HEAD'?undefined:body);
  }catch{res.writeHead(404);res.end('Not found');}
});
server.listen(Number(process.env.PORT||3000),'127.0.0.1',()=>console.log('ClassroomOS available at http://localhost:'+server.address().port));
