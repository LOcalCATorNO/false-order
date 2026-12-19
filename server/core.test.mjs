import test from 'node:test';
import assert from 'node:assert/strict';
import {createRoom,join,tick,snapshot,T,STATIONS} from './rules.mjs';
function room(n=5){let r=createRoom('ABCDEF','match','p0','P0',100);
  for(let i=1;i<n;i++)join(r,'p'+i,'P'+i);
  return r;
}
const rng=n=>n-1;
function cmd(r,p,type,fields={}){return tick(r,r.now,[{id:p.id??p,command:{matchId:r.matchId,type,...fields}}],rng)[0]}
function started(n=5){const r=room(n);for(const p of r.players)cmd(r,p,'ready',{value:true});
  assert.equal(cmd(r,'p0','start').accepted,true);return r}
function advance(r,dt,offline=[]){
  const to=r.now+dt;while(r.now<to){const d=Math.min(to,r.now+10000);
    for(const p of r.players)if(!offline.includes(p.id))p.seen=d;tick(r,d)}
}
function go(r,p,to){
  if(p.station===to)return;
  const paths=[[p.station]];let way;
  for(const path of paths){
    if(path.at(-1)===to){way=path.slice(1);break}
    for(const s of STATIONS[path.at(-1)])if(!path.includes(s))paths.push([...path,s]);
  }
  for(const s of way){assert.equal(cmd(r,p,'travel',{to:s}).accepted,true);advance(r,T.travel)}
}
function ballot(r,targets){
  const caller=r.players.find(p=>p.active&&p.calls>0);
  go(r,caller,'atrium');
  if(r.callAt>r.now)advance(r,r.callAt-r.now);
  assert.equal(cmd(r,caller,'meeting').accepted,true);advance(r,T.intro);
  assert.equal(cmd(r,caller,'chat',{text:'Сверим показания?'}).accepted,true);
  advance(r,T.discuss);
  for(const [i,target] of targets.entries())assert.equal(cmd(r,r.players.filter(p=>p.active)[i],'vote',{target}).accepted,true);
  advance(r,T.vote);
}
test('lobby bounds, readiness, host and side ratios 5..10',()=>{
  let r=room(4);r.players.forEach(p=>cmd(r,p,'ready',{value:true}));
  assert.equal(cmd(r,'p0','start').accepted,false);
  r=room(5);assert.equal(cmd(r,'p0','start').accepted,false);assert.equal(cmd(r,'p1','start').accepted,false);
  for(let n=5;n<=10;n++){
    r=started(n);assert.equal(r.players.filter(p=>p.side==='agent').length,n>=7?2:1);
    const v=snapshot(r,'p0');assert.ok(v.players.every(p=>!('side'in p)));
    assert.ok(v.you.tasks.every(t=>!('answer'in t)));assert.ok(v.you.side);
    assert.equal(r.tasks.reduce((s,t)=>s+t.value,0),120)
  }
  assert.throws(()=>join(room(10),'px','extra'),/ROOM_FULL/);
});
test('task validation, fake tasks, exactly-once rewards, delayed public meter',()=>{
  const r=started(),a=r.players[0],s=r.players[1],t=r.tasks[0];
  assert.equal(cmd(r,s,'task',{task:t.id,answer:t.answer}).reason,'WRONG_STATION');
  go(r,a,t.station);go(r,s,t.station);
  assert.equal(cmd(r,a,'task',{task:t.id,answer:t.answer}).accepted,true);assert.equal(r.score,0);
  assert.equal(cmd(r,s,'task',{task:t.id,answer:[]}).accepted,false);
  assert.equal(cmd(r,s,'task',{task:t.id,answer:t.answer}).accepted,true);
  assert.equal(cmd(r,s,'task',{task:t.id,answer:t.answer}).reason,'ALREADY_DONE');
  advance(r,T.progress-1);assert.equal(snapshot(r,s.id).progress,0);
  advance(r,1);assert.equal(snapshot(r,s.id).progress,t.value);
});
test('fictional panel lock telegraphs, clears and cools down',()=>{
  const r=started(),a=r.players[0],s=r.players[1],t=r.tasks[0];
  go(r,a,t.station);go(r,s,t.station);
  assert.equal(cmd(r,s,'disrupt',{kind:'lock'}).accepted,false);
  assert.equal(cmd(r,a,'disrupt',{kind:'lock'}).accepted,true);
  assert.equal(snapshot(r,s.id).effect.station,t.station);
  assert.equal(cmd(r,s,'task',{task:t.id,answer:t.answer}).reason,'LOCKED');
  assert.equal(cmd(r,s,'clear_effect').accepted,true);
  assert.equal(cmd(r,a,'disrupt',{kind:'signal'}).accepted,false);
  advance(r,T.disrupt);assert.equal(cmd(r,a,'disrupt',{kind:'mark'}).accepted,true);
  advance(r,T.jam);assert.equal(r.effect,null);
});
test('meeting phases, skip / tie / exclusion and spectator isolation',()=>{
  const r=started(7);ballot(r,['p2','p3','skip','skip']);assert.equal(r.meeting.excluded,null);
  advance(r,T.result);ballot(r,['p2','p3']);assert.equal(r.meeting.excluded,null);
  advance(r,T.result);ballot(r,['p3','p3','skip']);assert.equal(r.meeting.excluded,'p3');
  assert.equal(snapshot(r,'p0').players.some(p=>'side'in p),false);
  assert.equal(cmd(r,'p3','chat',{text:'still here'}).accepted,false);
  assert.equal(snapshot(r,'p3').you.tasks.length,0);
});
test('evacuation after reaching 100, no deadlock with player idle, majority needed',()=>{
  const r=started(),s=r.players[1];
  for(const t of r.tasks){go(r,s,t.station);assert.equal(cmd(r,s,'task',{task:t.id,answer:t.answer}).accepted,true)}
  go(r,s,'dock');advance(r,T.progress);assert.equal(cmd(r,s,'evacuate').accepted,true);
  for(const p of r.players.slice(0,3))assert.equal(cmd(r,p,'evac_vote',{yes:true}).accepted,true);
  assert.equal(r.winner,'staff');assert.equal(r.reason,'evacuated');
  assert.equal(cmd(r,s,'meeting').accepted,false);
});
test('ballot rejects duplicates, agent exclusion wins and rematch resets secrets',()=>{
  const r=started();cmd(r,'p0','meeting');advance(r,T.intro+T.discuss);
  cmd(r,'p1','vote',{target:'p0'});assert.equal(cmd(r,'p1','vote',{target:'skip'}).reason,'ALREADY_VOTED');
  advance(r,T.vote);assert.equal(r.winner,'staff');assert.equal(r.reason,'agents_excluded');
  assert.ok(snapshot(r,'p1').players.every(p=>p.side));assert.equal(cmd(r,'p0','rematch').accepted,true);
  assert.equal(r.phase,'lobby');assert.notEqual(r.matchId,'match');assert.equal(snapshot(r,'p1').you.side,null);
  assert.equal(cmd(r,'p1','ready',{matchId:'match',value:true}).reason,'STALE_MATCH');
});
test('timeout, host absent, 60s reconnection grace and parity',()=>{
  let r=started();advance(r,T.match);assert.equal(r.reason,'timeout');
  r=started();advance(r,T.grace-1,['p0']);assert.equal(r.phase,'playing');
  advance(r,2);assert.equal(r.phase,'playing');
  advance(r,T.grace,['p0']);assert.equal(r.reason,'host_left');
  r=started(7);advance(r,T.grace,['p2','p3','p4']);assert.equal(r.reason,'parity');
});
test('meeting exclusion wins over same-tick timeout, final outcome immutable',()=>{
  const r=started();advance(r,T.match-T.intro-T.discuss-T.vote);cmd(r,'p3','meeting');
  advance(r,T.intro+T.discuss);cmd(r,'p4','vote',{target:'p0'});advance(r,T.vote);
  assert.equal(r.reason,'agents_excluded');advance(r,30000);assert.equal(r.reason,'agents_excluded');
});
