import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {application} from './http.mjs';
function api(base){
  return async(method,route,value,token)=>{
    const res=await fetch(base+route,{method,headers:{...(token?{authorization:'Bearer '+token}:{}),
      ...(value===undefined?{}:{'content-type':'application/json'})},...(value===undefined?{}:{body:JSON.stringify(value)})});
    return {status:res.status,data:await res.json()};
  };
}
test('real CLI entry starts without installs and serves health',async t=>{
  const child=spawn(process.execPath,[fileURLToPath(new URL('./http.mjs',import.meta.url))],{
    env:{...process.env,PORT:'0',HOST:'127.0.0.1'},stdio:['ignore','pipe','inherit']});
  t.after(()=>child.kill());
  const [line]=await once(child.stdout,'data');
  const url=line.toString().match(/http:\/\/127\.0\.0\.1:\d+/)[0];
  const result=await api(url)('GET','/api/health');
  assert.deepEqual(result,{status:200,data:{ok:true,version:1}});
});
test('five independent HTTP sessions: create → join → signal → vote → result → rematch',async t=>{
  let now=100000;
  const {server,frame}=application({clock:()=>now,rng:n=>n-1});server.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections()}));
  const call=api('http://127.0.0.1:'+server.address().port);
  const a=await call('POST','/api/rooms',{name:'Ива',version:1});assert.equal(a.status,201);
  const peers=[a.data];const route='/api/rooms/'+a.data.code;
  for(let i=1;i<5;i++){
    const j=await call('POST',route+'/join',{name:'Игрок '+i,version:1});assert.equal(j.status,201);peers.push(j.data)
  }
  for(const p of peers)p.seq=0;
  const command=async(p,type,body={})=>(await call('POST',route+'/command',
    {seq:++p.seq,matchId:p.matchId,type,...body},p.token)).data;
  const state=async p=>(await call('GET',route+'/state',undefined,p.token)).data;
  const states=()=>Promise.all(peers.map(state));
  const advance=async (dt)=>{while(dt>0){const d=Math.min(dt,10000);now+=d;dt-=d;frame();await states()}};
  const [host,crew]=peers;
  assert.equal((await call('GET',route+'/state')).status,401);
  assert.ok((await Promise.all(peers.map(p=>command(p,'ready',{value:true})))).every(x=>x.accepted));
  assert.equal((await command(host,'start')).accepted,true);
  const views=await states();assert.equal(views.filter(s=>s.you.side==='agent').length,1);
  assert.ok(views.every(v=>v.players.every(p=>!('side'in p)&&!('token'in p))));
  const flip=await command(host,'disrupt',{kind:'signal'});assert.equal(flip.accepted,true);
  const again=await call('POST',route+'/command',{seq:host.seq,matchId:host.matchId,type:'disrupt',kind:'signal'},host.token);
  assert.deepEqual(again.data,flip);assert.equal((await state(crew)).effect.kind,'signal');
  assert.ok((await command(crew,'clear_effect')).accepted);
  assert.ok((await command(crew,'meeting')).accepted);
  await advance(10000);assert.ok((await command(crew,'chat',{text:'Проверим журнал'})).accepted);
  await advance(45000);assert.equal((await state(host)).meeting.stage,'voting');
  assert.ok((await command(crew,'vote',{target:host.playerId})).accepted);
  await advance(25000);
  assert.deepEqual((await state(crew)).result,{winner:'staff',reason:'agents_excluded'});
  const restart=await command(host,'rematch');assert.ok(restart.accepted);assert.notEqual(restart.matchId,host.matchId);
  assert.equal((await state(host)).phase,'lobby');assert.equal((await state(crew)).you.side,null);
});
