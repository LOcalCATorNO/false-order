import http from 'node:http';
import {randomBytes,randomInt,randomUUID} from 'node:crypto';
import {readFile,realpath,stat} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import path from 'node:path';
import {createRoom,join,tick,snapshot,VERSION} from './rules.mjs';

const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css',
  '.json':'application/json','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml',
  '.gltf':'model/gltf+json','.glb':'model/gltf-binary','.wasm':'application/wasm','.woff2':'font/woff2',
  '.ktx2':'image/ktx2','.ogg':'audio/ogg','.mp3':'audio/mpeg','.wav':'audio/wav'};
const issue=(code,status=400)=>Object.assign(new Error(code),{status});
const json=(res,status,data)=>{if(res.destroyed)return;res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data))};
async function body(req){
  if((req.headers['content-type']||'').split(';')[0]!=='application/json')throw issue('JSON_REQUIRED',415);
  const chunks=[];let n=0;for await(const chunk of req){n+=chunk.length;if(n>8192)throw issue('BODY_TOO_LARGE',413);chunks.push(chunk)}
  try{const o=JSON.parse(Buffer.concat(chunks).toString());if(!o||Array.isArray(o)||typeof o!=='object')throw 0;return o}
  catch{throw issue('BAD_JSON')}
}
async function serveFile(req,res,pathname){
  if(req.method!=='GET'&&req.method!=='HEAD')throw issue('METHOD',405);
  const name=pathname==='/'?'index.html':decodeURIComponent(pathname.slice(1));
  if(!/^(?:index\.html|(?:web|assets)\/[\w./-]+)$/.test(name)||name.split('/').some(s=>s.startsWith('.')))throw issue('NOT_FOUND',404);
  let base=root;try{if((await stat(path.join(root,'dist','index.html'))).isFile())base=path.join(root,'dist')}catch{}
  let file;try{file=await realpath(path.join(base,name));if(!(file===path.join(base,'index.html')||
    ['web','assets'].some(dir=>file.startsWith(path.join(base,dir)+path.sep))))throw 0;
    if(!(await stat(file)).isFile())throw 0;
  }catch{throw issue('NOT_FOUND',404)}
  const data=await readFile(file);res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream',
    'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Content-Length':data.length});res.end(req.method==='HEAD'?undefined:data);
}
export function application({clock=Date.now,rng=randomInt}={}){
  const rooms=new Map(),auth=new Map(),createQuota=new Map();
  function session(r,id){
    const token=randomBytes(32).toString('base64url');
    auth.set(token,{r,id,lastSeq:0,lastReply:null,pending:null,requests:[],last:clock()});
    return {code:r.code,playerId:id,matchId:r.matchId,token,version:VERSION};
  }
  function frame(){
    const now=clock();
    for(const entry of rooms.values()){
      const {r,queue}=entry,cmds=queue.splice(0);
      if(r.phase==='ended' && !entry.endedAt)entry.endedAt=now;
      else if(r.phase!=='ended')entry.endedAt=null;
      if(entry.endedAt && now-entry.endedAt>600000){rooms.delete(r.code);
        for(const [key,s] of auth)if(s.r===r)auth.delete(key);
        for(const cmd of cmds)cmd.done({accepted:false,reason:'ROOM_EXPIRED'});continue}
      const results=tick(r,Math.max(now,r.now),cmds,rng);
      cmds.forEach((c,i)=>{
        const reply={...results[i],matchId:r.matchId,seq:c.command.seq,authoritative_revision:r.rev,server_tick:Math.floor(r.now/50)};
        c.session.lastReply=reply;c.session.lastSeq=c.command.seq;c.session.pending=null;c.done(reply);
      });
    }
  }
  const timer=setInterval(frame,50);timer.unref();
  const server=http.createServer(async(req,res)=>{
    try{
      const url=new URL(req.url,'http://127.0.0.1');
      if(!url.pathname.startsWith('/api/'))return await serveFile(req,res,url.pathname);
      if(req.headers.origin){let h;try{h=new URL(req.headers.origin).host}catch{throw issue('BAD_ORIGIN',403)}
        if(h!==req.headers.host)throw issue('BAD_ORIGIN',403)}
      if(req.method==='GET'&&url.pathname==='/api/health')return json(res,200,{ok:true,version:VERSION});
      const match=url.pathname.match(/^\/api\/rooms(?:\/([A-Z2-9]{6})\/(join|command|state))?$/);
      if(!match)throw issue('NOT_FOUND',404);
      const [,code,op]=match;const now=clock();
      if(!code||op==='join'){
        if(req.method!=='POST')throw issue('METHOD',405);
        const b=await body(req);if(b.version!==VERSION)throw issue('VERSION_MISMATCH',409);
        const id=randomUUID();let r;
        if(!code){
          if(rooms.size>=128)throw issue('ROOM_CAP',503);
          const ip=req.socket.remoteAddress, times=(createQuota.get(ip)||[]).filter(t=>t>now-60000);
          if(times.length>=24)throw issue('CREATE_LIMIT',429);
          for(const [k,a] of createQuota)if(a.at(-1)<=now-60000)createQuota.delete(k);
          times.push(now);createQuota.set(ip,times);
          let code;const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
          do{code=Array.from({length:6},()=>chars[randomInt(chars.length)]).join('')}while(rooms.has(code));
          r=createRoom(code,randomUUID(),id,b.name,now);rooms.set(code,{r,queue:[],endedAt:null});
        }else{
          r=rooms.get(code)?.r;if(!r)throw issue('NO_ROOM',404);
          join(r,id,b.name);
        }
        return json(res,201,session(r,id));
      }
      const entry=rooms.get(code);
      const bearer=req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1],s=auth.get(bearer);
      if(!entry||!s||s.r!==entry.r)throw issue('NOT_MEMBER',401);
      const r=entry.r,p=r.players.find(p=>p.id===s.id);if(!p)throw issue('NOT_MEMBER',401);
      if(now-p.seen>=60000)frame();
      if(!r.players.includes(p))throw issue('NOT_MEMBER',401);
      s.requests=s.requests.filter(t=>t>now-1000);if(s.requests.length>=32)throw issue('SLOW_DOWN',429);
      s.requests.push(now);s.last=now;p.seen=now;
      if(op==='state'){if(req.method!=='GET')throw issue('METHOD',405);
        return json(res,200,{...snapshot(r,s.id),lastSeq:s.lastSeq})}
      if(req.method!=='POST')throw issue('METHOD',405);
      const c=await body(req);
      if(!Number.isSafeInteger(c.seq)||c.seq<1||c.seq>2**31||typeof c.type!=='string')throw issue('BAD_COMMAND');
      if(c.seq===s.lastSeq&&s.lastReply)return json(res,200,s.lastReply);
      if(s.pending){if(c.seq===s.pending.seq)return json(res,200,await s.pending.promise);throw issue('IN_FLIGHT',409)}
      if(c.seq!==s.lastSeq+1)throw issue('BAD_SEQUENCE',409);
      const promise=new Promise(done=>entry.queue.push({id:s.id,command:c,session:s,done}));
      s.pending={seq:c.seq,promise};json(res,200,await promise);
    }catch(err){
      const known=/^[A-Z_]+$/.test(err.message);
      json(res,err.status??(known?400:500),{error:known?err.message:'INTERNAL_ERROR'});
    }
  });
  server.requestTimeout=10000;server.headersTimeout=8000;
  server.on('close',()=>clearInterval(timer));
  return {server,frame};
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
  const host=process.env.HOST||'127.0.0.1',port=Number(process.env.PORT||8787),{server}=application();
  server.listen(port,host,()=>console.log('FALSE ORDER http://'+host+':'+server.address().port));
}
