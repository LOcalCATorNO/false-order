/** Authoritative model. All time values are server milliseconds; randomness is injected. */
export const VERSION = 1;
export const T = Object.freeze({match:1800000, intro:10000, discuss:45000, vote:25000,
  result:5000, call:90000, progress:5000, grace:60000, disrupt:45000, jam:12000, evac:25000, travel:1200});
export const STATIONS = Object.freeze({
  atrium:['archive','lab','relay'], archive:['atrium','workshop'],
  lab:['atrium','workshop'], workshop:['archive','lab','dock'], relay:['atrium','dock'], dock:['relay','workshop']
});
const professions=['Оператор','Инженер','Медик','Наблюдатель','Логист','Связист'];
const marks=['△','◇','○','□','☆','⬡'];
const need=(v,code)=>{if(!v) throw new Error(code)};
const active=r=>r.players.filter(p=>p.active);
const find=(r,id)=>r.players.find(p=>p.id===id);
const shuffled=(items,rng)=>{const a=[...items];for(let i=a.length-1;i>0;i--){let j=rng(i+1);[a[i],a[j]]=[a[j],a[i]]}return a};
const note=(r,kind,data={})=>{r.log.push({kind,...data,at:r.now});if(r.log.length>30)r.log.shift()};
function newPlayer(id,name,now){return {id,name,ready:false,active:true,seen:now,side:null,
  job:null,station:'atrium',arrive:null,calls:2,abilityAt:0,sim:new Set(),inbox:[]}}
export function createRoom(code,matchId,id,name,now){
  const r={code,matchId,host:id,phase:'lobby',now,rev:0,players:[],log:[]};
  join(r,id,name);return r;
}
export function join(r,id,name){
  need(r.phase==='lobby','NOT_LOBBY');need(r.players.length<10,'ROOM_FULL');
  need(typeof name==='string' && name.trim().length>0 && [...name.trim()].length<=24 &&
    !/[\u0000-\u001f\u007f]/u.test(name),'BAD_NAME');
  r.players.push(newPlayer(id,name.trim(),r.now));r.rev++;
}
function makeTasks(rng){
  const locations=['archive','lab','relay','workshop','dock'];
  return Array.from({length:12},(_,i)=>{
    const kind=['sort','pair','sequence'][i%3],symbols=shuffled(marks,rng);
    const id='T'+String(i+1).padStart(2,'0'),station=locations[i%5];
    if(kind==='sort'){
      const cards=shuffled([0,1,2,3,4,5],rng).map(n=>({id:'c'+n,mark:symbols[n%3]}));
      return {id,kind,station,value:10,prompt:{cards,bins:symbols.slice(0,3)},answer:cards.map(c=>symbols.indexOf(c.mark))};
    }
    if(kind==='pair'){
      const left=symbols.slice(0,5),right=shuffled(left,rng);
      return {id,kind,station,value:15,prompt:{left,right},answer:left.map(s=>right.indexOf(s))};
    }
    const sequence=Array.from({length:4+rng(4)},()=>rng(4));
    return {id,kind,station,value:5,prompt:{symbols:symbols.slice(0,4),sequence},answer:sequence};
  });
}
function start(r,rng){
  const order=shuffled(r.players,rng), agents=order.length>=7?2:1, jobs=shuffled(r.players,rng);
  order.forEach((p,i)=>{p.side=i<agents?'agent':'staff'});
  jobs.forEach((p,i)=>{p.job=professions[i%6]});
  Object.assign(r,{phase:'playing',endAt:r.now+T.match,tasks:makeTasks(rng),done:new Set(),score:0,
    displayed:0,progressQueue:[],effect:null,meeting:null,extraction:null,callAt:r.now,evacAt:r.now,
    winner:null,reason:null,log:[],chat:[]});
  note(r,'start');
}
function finish(r,winner,reason){if(r.phase==='ended')return;
  Object.assign(r,{phase:'ended',winner,reason});note(r,'ended',{winner,reason});
}
function endMotion(r){for(const p of r.players)p.arrive=null}
function winner(r){
  if(r.phase==='ended'||r.phase==='lobby')return;
  const a=active(r),n=a.filter(p=>p.side==='agent').length;
  if(r.extraction?.passed)finish(r,'staff','evacuated');
  else if(!n)finish(r,'staff','agents_excluded');
  else if(n>=a.length-n)finish(r,'agent','parity');
  else if(r.now>=r.endAt)finish(r,'agent','timeout');
}
function resolveMeeting(r){
  const m=r.meeting,alive=new Set(active(r).map(p=>p.id)),counts=new Map();
  for(const [id,target] of m.votes)if(alive.has(id)&&(target==='skip'||alive.has(target)))counts.set(target,(counts.get(target)??0)+1);
  const rank=[...counts].sort((a,b)=>b[1]-a[1]);
  m.excluded=rank[0]&&rank[0][0]!=='skip'&&rank[0][1]>(rank[1]?.[1]??0)?rank[0][0]:null;
  if(m.excluded)find(r,m.excluded).active=false;
  m.stage='result';note(r,'ballot',{excluded:m.excluded});
}
function timers(r){
  if(r.phase==='ended')return;
  const lost=r.players.filter(p=>p.active && r.now-p.seen>=T.grace);
  if(lost.some(p=>p.id===r.host)){finish(r,null,'host_left');return}
  if(r.phase==='lobby'){if(lost.length){r.players=r.players.filter(p=>!lost.includes(p));r.rev++}return}
  for(const p of lost){p.active=false;p.arrive=null;note(r,'disconnected',{id:p.id})}
  // A host who is observing still owns the room.
  if(r.now-find(r,r.host).seen>=T.grace){finish(r,null,'host_left');return}
  for(const p of active(r)){if(p.arrive && p.arrive.at<=r.now){p.station=p.arrive.to;p.arrive=null;r.rev++}}
  while(r.progressQueue.length && r.progressQueue[0].at<=r.now){r.displayed=r.progressQueue.shift().score;r.rev++}
  if(r.effect && r.effect.until<=r.now){r.effect=null;r.rev++}
  if(r.phase==='meeting'){
    const m=r.meeting,elapsed=r.now-m.at;
    if(elapsed>=T.intro+T.discuss+T.vote&&m.stage!=='result'){resolveMeeting(r);r.rev++}
    else if(elapsed>=T.intro+T.discuss && ['intro','discussion'].includes(m.stage)){m.stage='voting';r.rev++}
    else if(elapsed>=T.intro && m.stage==='intro'){m.stage='discussion';r.rev++}
    if(elapsed>=T.intro+T.discuss+T.vote+T.result){r.meeting=null;r.phase='playing';r.rev++}
  }
  if(r.phase==='extraction'){
    const alive=active(r),count=alive.filter(p=>r.extraction.votes.get(p.id)===true).length;
    if(count>alive.length/2)r.extraction.passed=true;
    else if(r.now>=r.extraction.until || alive.every(p=>r.extraction.votes.has(p.id))){
      r.extraction=null;r.phase='playing';r.evacAt=r.now+15000;r.rev++;note(r,'evac_failed');
    }
  }
  if(lost.length)r.rev++;
}
export function apply(r,id,c,rng){
  const p=find(r,id);need(p,'NOT_MEMBER');need(c.matchId===r.matchId,'STALE_MATCH');
  if(c.type==='rematch'){
    need(r.phase==='ended' && p.id===r.host,'NOT_ALLOWED');
    const keep=r.players.filter(q=>r.now-q.seen<T.grace).map(q=>newPlayer(q.id,q.name,r.now));
    const [base,round]=r.matchId.split('.');
    Object.assign(r,{matchId:base+'.'+(Number(round||1)+1),phase:'lobby',players:keep,log:[],
      meeting:null,extraction:null,effect:null,score:0,displayed:0,winner:null,reason:null,chat:[],endAt:null});
  }else if(c.type==='ready'){
    need(r.phase==='lobby'&&typeof c.value==='boolean','BAD_READY');p.ready=c.value;
  }else if(c.type==='start'){
    need(r.phase==='lobby'&&id===r.host,'NOT_ALLOWED');
    need(r.players.length>=5&&r.players.length<=10&&r.players.every(q=>q.ready),'NOT_READY');start(r,rng);
  }else{
    need(r.phase!=='lobby'&&r.phase!=='ended'&&p.active,'NOT_ACTIVE');
    if(c.type==='chat'){
      need(r.phase==='meeting'&&r.meeting.stage==='discussion','NOT_DISCUSSION');
      need(typeof c.text==='string'&&c.text.trim().length>0&&c.text.length<=240,'BAD_MESSAGE');
      r.chat.push({id,text:c.text.trim(),at:r.now});if(r.chat.length>60)r.chat.shift();
    }else if(c.type==='vote'){
      need(r.phase==='meeting' && r.meeting.stage==='voting','NOT_VOTING');
      need(c.target==='skip'||active(r).some(q=>q.id===c.target),'BAD_TARGET');
      need(!r.meeting.votes.has(id),'ALREADY_VOTED');r.meeting.votes.set(id,c.target);
    }else if(c.type==='evac_vote'){
      need(r.phase==='extraction'&&typeof c.yes==='boolean','NOT_EVAC_VOTE');
      need(!r.extraction.votes.has(id),'ALREADY_VOTED');r.extraction.votes.set(id,c.yes);
    }else{
      need(r.phase==='playing'&&!p.arrive,'NOT_AT_STATION');
      switch(c.type){
        case 'travel':
          need(STATIONS[p.station].includes(c.to),'NOT_CONNECTED');
          p.arrive={to:c.to,at:r.now+T.travel};break;
        case 'task':{
          const task=r.tasks.find(t=>t.id===c.task);need(task&&task.station===p.station,'WRONG_STATION');
          need(!(r.effect?.kind==='lock' && r.effect.station===p.station),'LOCKED');
          const done=p.side==='agent'?p.sim:r.done;
          need(!done.has(task.id),'ALREADY_DONE');
          need(Array.isArray(c.answer)&&c.answer.length===task.answer.length&&task.answer.every((n,i)=>n===c.answer[i]),'WRONG_ANSWER');
          done.add(task.id);
          if(p.side==='staff'){r.score=Math.min(100,r.score+task.value);r.progressQueue.push({at:r.now+T.progress,score:r.score})}
          break;}
        case 'disrupt':
          need(p.side==='agent'&&r.now>=p.abilityAt&&!r.effect,'ABILITY_UNAVAILABLE');
          need(['lock','signal','mark'].includes(c.kind),'BAD_EFFECT');
          r.effect={kind:c.kind,station:p.station,until:r.now+T.jam};p.abilityAt=r.now+T.disrupt;break;
        case 'clear_effect':
          need(r.effect?.station===p.station,'NO_LOCAL_EFFECT');r.effect=null;break;
        case 'meeting':
          need(p.station==='atrium'&&r.now>=r.callAt&&p.calls>0,'CANNOT_CALL');
          p.calls--;r.callAt=r.now+T.call;r.meeting={at:r.now,caller:id,stage:'intro',votes:new Map(),excluded:null};
          endMotion(r);r.chat=[];r.phase='meeting';note(r,'meeting',{id});break;
        case 'evacuate':
          need(p.station==='dock'&&r.displayed>=100&&r.now>=r.evacAt,'EVAC_UNAVAILABLE');
          endMotion(r);r.phase='extraction';r.extraction={until:r.now+T.evac,votes:new Map(),passed:false};
          note(r,'evac_open',{id});break;
        default:throw new Error('UNKNOWN_COMMAND');
      }
    }
  }
  r.rev++;
}
function nextBoundary(r,after,before){
  const ds=[];
  if(r.phase==='lobby')ds.push(...r.players.map(p=>p.seen+T.grace));
  else if(r.phase!=='ended'){
    ds.push(r.endAt,...r.players.filter(p=>p.active||p.id===r.host).map(p=>p.seen+T.grace));
    if(r.phase==='meeting'){let n=r.meeting.at;for(const d of [T.intro,T.discuss,T.vote,T.result])ds.push(n+=d)}
    if(r.phase==='extraction')ds.push(r.extraction.until);
    if(r.progressQueue.length)ds.push(r.progressQueue[0].at);
    if(r.effect)ds.push(r.effect.until);
    for(const p of r.players)if(p.arrive)ds.push(p.arrive.at);
  }
  return ds.filter(x=>x>after&&x<before).reduce((a,b)=>Math.min(a,b),before);
}
/** At a deadline tick accepted inputs finish before final exclusions and winner evaluation.
 * Meeting ballot is open on [voteStart,voteEnd]; transitions are applied after queued inputs.
 * No event arriving on a later tick may preempt an elapsed deadline. */
export function tick(r,now,actions=[],rng=()=>{throw new Error('RNG_REQUIRED')}){
  need(Number.isFinite(now)&&now>=r.now,'CLOCK');
  let next;while((next=nextBoundary(r,r.now,now))<now){r.now=next;timers(r);winner(r)}
  r.now=now;
  const results=actions.map(({id,command})=>{
    try{apply(r,id,command,rng);return {accepted:true,reason:null}}
    catch(err){return {accepted:false,reason:err.message}}
  });
  const phase=r.phase;timers(r);winner(r);if(r.phase!==phase)r.rev++;
  return results;
}
export function snapshot(r,id){
  const me=find(r,id);need(me,'NOT_MEMBER');
  const ended=r.phase==='ended', lobby=r.phase==='lobby', m=r.meeting, e=r.extraction;
  return {version:VERSION,code:r.code,matchId:r.matchId,revision:r.rev,serverTime:r.now,host:r.host,phase:r.phase,
    endAt:lobby?null:r.endAt??null,progress:lobby?0:r.displayed??0,callAt:r.callAt??null,evacAt:r.evacAt??null,
    players:r.players.map(p=>({id:p.id,name:p.name,ready:p.ready,active:p.active,
      station:p.station,travel:p.arrive,job:p.job,...(ended?{side:p.side}:{})})),
    you:{id,side:me.side,job:me.job,calls:me.calls,abilityAt:me.abilityAt,
      tasks:lobby||ended||!me.active?[]:r.tasks.map(t=>({id:t.id,station:t.station,value:t.value,kind:t.kind,
        done:(me.side==='agent'?me.sim:r.done).has(t.id),...(t.station===me.station&&!me.arrive?{prompt:t.prompt}:{})}))},
    effect:r.effect??null, meeting:m?{at:m.at,caller:m.caller,stage:m.stage,voted:m.votes.has(id),
      cast:m.votes.size,excluded:m.stage==='result'?m.excluded:null,chat:r.chat}:null,
    extraction:e?{until:e.until,voted:e.votes.has(id),cast:e.votes.size}:null,
    result:ended?{winner:r.winner,reason:r.reason}:null,log:r.log};
}
