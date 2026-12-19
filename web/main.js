import './style.css';
import {createWorld,roomAt,rooms,stations} from './world.js';
const $=s=>document.querySelector(s), panel=$('#panel'), canvasRoot=$('#world');
const loadTicket=()=>{try{return JSON.parse(sessionStorage.getItem('false-order-session'));}catch{return null;}};
const world=createWorld(canvasRoot);
const player={x:0,z:3.47,yaw:0,pitch:0,crouch:false};
const keys=new Set();
let mode='menu', nearest=null, startAt=0, audio, torch=false, last=performance.now(), noticeTimer, view='', net=null, live=null, pending=false, stage=null;
const coarse=matchMedia('(pointer:coarse)').matches;
const training={done:new Set(),voted:false};
const track=[
 {id:'lab',title:'Калибровка',body:'На стенде мигает контрольный образец: круг → треугольник → ромб.',question:'Какая последовательность ему соответствует?',choices:['● → ▲ → ◆','▲ → ● → ◆','◆ → ● → ▲'],right:0},
 {id:'relay',title:'Проверка канала',body:'На обеих сторонах линии должен стоять один и тот же индекс. Передатчик: 071.',question:'К какому каналу подключиться?',choices:['017','071','701'],right:1},
 {id:'workshop',title:'Запуск контура',body:'Питание уже проведено. Контрольная панель показывает: контур 2 замкнут, контур 1 разомкнут.',question:'Какой контур принять в работу?',choices:['Контур 1','Ни один','Контур 2'],right:2}
];
const routes={
 atrium:['archive','lab','relay'],archive:['atrium','workshop'],lab:['atrium','workshop'],
 workshop:['archive','lab','dock'],relay:['atrium','dock'],dock:['relay','workshop']
};
function el(tag,txt){let e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;return e;}
function button(txt,fn,kind='line'){const x=el('button',txt);x.type='button';x.className=kind;x.addEventListener('click',fn);return x;}
function beep(freq=380){try{audio??=new AudioContext();if(audio.state==='suspended')audio.resume().catch(()=>{});const o=audio.createOscillator(),g=audio.createGain();o.type='triangle';o.frequency.setValueAtTime(freq,audio.currentTime);o.frequency.exponentialRampToValueAtTime(freq*.83,audio.currentTime+.12);g.gain.setValueAtTime(.052,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.15);o.connect(g).connect(audio.destination);o.start();o.stop(audio.currentTime+.17);}catch{}}
function notice(msg){clearTimeout(noticeTimer);$('#announce').textContent=msg;noticeTimer=setTimeout(()=>$('#announce').textContent='',3500);}
function close(){if(panel.open)panel.close();view='';}
function draw(tag,title){keys.clear();if(document.pointerLockElement)document.exitPointerLock();$('#modal-tag').textContent=tag;$('#modal-title').textContent=title;$('#modal-body').replaceChildren();$('#modal-actions').replaceChildren();if(!panel.open)panel.showModal();return [$('#modal-body'),$('#modal-actions')];}
function modal(id,tag,title,lines,actions){view=id;const [b,a]=draw(tag,title);for(const l of lines)b.append(el('p',l));for(const [txt,fn,cls] of actions)a.append(button(txt,fn,cls));return [b,a];}
function capture(){if(!coarse&&!panel.open&&mode!=='menu'&&world?.canvas.requestPointerLock)try{const p=world.canvas.requestPointerLock();p?.catch?.(()=>{});}catch{}}
function resume(){close();capture();}
function relocate(id){const r=rooms.find(x=>x.id===id)??rooms[4];player.x=r.x;player.z=r.z+2.94;player.yaw=0;player.pitch=0;}
function begin(which){mode=which;$('#menu').hidden=true;$('#hud').hidden=false;$('#mobile').hidden=false;startAt=performance.now();relocate('atrium');}
function stop(){sessionStorage.removeItem('false-order-session');world?.setCrew([],null);if(document.pointerLockElement)document.exitPointerLock();net=null;live=null;stage=null;pending=false;mode='menu';keys.clear();$('#menu').hidden=false;$('#hud').hidden=true;$('#mobile').hidden=true;$('#prompt').textContent='';close();}
function no3d(){modal('fallback','ОБЪЕКТ 07','WebGL недоступен',['В этом браузере не удалось запустить 3D. Включи аппаратное ускорение или открой игру в другом браузере.'],[['Закрыть',close]]);}
function beginSolo(){
 if(!world)return no3d();training.done.clear();training.voted=false;begin('solo');
 modal('brief','ИНСТРУКТАЖ · ОДИН ИГРОК','Восстанови контур',['Пройди лабораторию, связь и мастерскую. Подойди к терминалу и нажми E. Потом вернись к столу в атриуме и пройди учебное голосование.','WASD — движение. Мышь — обзор. F — фонарь. На телефоне: перетаскивай пальцем для обзора и используй кнопки движения.'],[['Войти в объект',()=>{beep();resume();},'primary'],['В меню',stop]]);
}
function useSolo(st){
 if(st.id==='dock'){
  if(training.done.size!==3||!training.voted){notice('Шлюз ждёт восстановление и решение собрания.');return;}
  beep(760);modal('end','СМЕНА ЗАВЕРШЕНА','Контур восстановлен',['Три узла в сети. Ложный приказ отклонён. Шлюз разблокирован.'],[['Ещё раз',beginSolo,'primary'],['В меню',stop]]);return;
 }
 if(st.id==='meeting'){
  if(training.done.size!==3){notice('Собрание станет доступно после трёх проверок.');return;}
  if(training.voted){notice('Приказ отклонён. Следующая точка: эвакуация.');return;}
  const [b]=modal('solo-meet','СОБРАНИЕ · УЧЕБНЫЙ СЛУЧАЙ','Ложный приказ',['Журнал: проверка узла связи завершена в 01:14. Лаборатория была исправна с 01:12.','Какую запись опровергает журнал?'],[['Назад',resume]]);
  const opts=el('div');opts.className='answers';for(const [i,t] of ['В 01:12 лаборатория была исправна.','В 01:15 узел связи ещё не проверили.','В 01:14 узел связи проверили.'].entries())opts.append(button(t,()=>{if(i!==1){beep(170);notice('Сверь время проверки связи с показанием.');return;}training.voted=true;beep(540);resume();notice('Решение принято. Иди к шлюзу эвакуации.');},'answer'));b.append(opts);return;
 }
 if(st.id==='archive'){modal('archive','АРХИВ / 03','Журнал доступа',['01:12 · Лаборатория исправна.','01:14 · Канал связи проверен.'],[['Закрыть',resume]]);return;}
 const t=track.find(x=>x.id===st.id);if(!t)return;
 if(training.done.has(t.id)){notice('Контур уже работает.');return;}
 const [b]=modal('solo-task','ОПЕРАЦИЯ · '+st.name.toUpperCase(),t.title,[t.body,t.question],[['Отойти',resume]]);
 const list=el('div');list.className='answers';for(const [i,name] of t.choices.entries())list.append(button(name,()=>{if(i!==t.right){beep(160);notice('Проверь показания. Можно попробовать ещё раз.');return;}training.done.add(t.id);beep(510);resume();notice('Узел подтверждён: '+training.done.size+'/3');},'answer'));b.append(list);
}
async function request(path,data,ticket=null){
 const hdr={};if(data!==undefined)hdr['Content-Type']='application/json';if(ticket?.token)hdr.Authorization='Bearer '+ticket.token;
 const r=await fetch(path,{method:data===undefined?'GET':'POST',headers:hdr,body:data===undefined?undefined:JSON.stringify(data),cache:'no-store'});
 if(!r.headers.get('content-type')?.includes('application/json'))throw Error('Сервер матча не подключён.');
 const d=await r.json();if(!r.ok)throw Error(d.message||d.error||'Сервер не принял запрос.');return d;
}
function startRoomForm(){
 const [b,a]=modal('online-form','СЕТЕВАЯ ИГРА','Комната',['5–10 игроков · Скрытые роли · Голосование'],[['Назад',close]]);
 const cached=loadTicket();
 if(cached?.code&&cached?.token)a.prepend(button('Вернуться · '+cached.code,async()=>{if(!world)return no3d();if(pending)return;pending=true;try{const x=await request('/api/rooms/'+cached.code+'/state',undefined,cached);net={...cached,seq:x.lastSeq??0};begin('online');await poll();}catch(e){notice('Не удалось вернуться: '+e.message);}finally{pending=false;}},'primary'));
 const f=el('form');const nl=el('label','Имя игрока');nl.htmlFor='player-name';const name=el('input');name.id='player-name';name.maxLength=24;name.required=true;
 const cl=el('label','Код комнаты · только для входа');cl.htmlFor='room-code';const code=el('input');code.id='room-code';code.maxLength=8;code.autocapitalize='characters';code.autocomplete='off';
 const err=el('p');err.setAttribute('role','status');
 const btn=button('Войти',()=>openSession(false),'primary');const create=button('Создать комнату',()=>openSession(true));f.append(nl,name,cl,code,err,btn,create);b.append(f);f.addEventListener('submit',e=>{e.preventDefault();openSession(!code.value.trim());});name.focus();
 async function openSession(make){
  if(!world)return no3d();if(!f.reportValidity()||pending)return;const roomCode=code.value.trim().toUpperCase();
  if(!make&&!roomCode){err.textContent='Введи код комнаты.';return;}
  pending=true;err.textContent='Соединение…';btn.disabled=create.disabled=true;
  try{
   const t=await request(make?'/api/rooms':'/api/rooms/'+encodeURIComponent(roomCode)+'/join',{name:name.value,version:1});
   net={...t,seq:0};sessionStorage.setItem('false-order-session',JSON.stringify(net));begin('online');await poll();
  }catch(e){err.textContent=e.message;}finally{pending=false;btn.disabled=create.disabled=false;}
 }
}
async function command(type,extra={}){
 if(!net||!live)return false;
 const ticket=net;const matchId=live.matchId;const seq=++ticket.seq;
 try{
  const a=await request('/api/rooms/'+ticket.code+'/command',{matchId,seq,type,...extra},ticket);
  if(net!==ticket)return false;
  if(!a.accepted){notice(rejectText(a.reason));return false;}
  await poll();return true;
 }catch(e){notice(e.message);return false;}
}
const rejectText=r=>({not_ready:'Дождись готовности игроков.',not_enough_players:'Нужно не меньше пяти игроков.',bad_answer:'Панель не приняла комбинацию.',wrong_answer:'Панель не приняла комбинацию.',wrong_station:'Перейди к нужной станции.',traveling:'Переход ещё не завершён.'}[r]??'Действие недоступно: '+(r||'проверь условия'));
let polling=false;
async function poll(){
 if(!net||polling)return;const ticket=net;polling=true;
 try{
  const x=await request('/api/rooms/'+ticket.code+'/state',undefined,ticket);
  if(net!==ticket)return;
  ticket.seq=Math.max(x.lastSeq??0,ticket.seq);ticket.matchId=x.matchId;live=x;
  world?.setCrew(x.players,x.you.id);
  const me=x.players.find(p=>p.id===x.you.id);if(me?.station&&me.station!==stage){stage=me.station;relocate(stage);}
  if(x.phase==='lobby'){if(view!=='lobby'||!panel.open)lobby();else fillLobby();}
  else if(x.phase==='playing'&&['lobby','online-form','meeting','extraction','result'].includes(view)){resume();notice(x.you.side==='agent'?'Твоя сторона: агент.':'Твоя сторона: сотрудник.');}
  else if(x.phase==='meeting'){if(view!=='meeting'||!panel.open)meeting();else fillMeeting();}
  else if(x.phase==='extraction'){if(view!=='extraction'||!panel.open)extraction();}
  else if(x.phase==='ended'&&(view!=='result'||!panel.open)){modal('result','СМЕНА ЗАВЕРШЕНА',x.result?.winner==='staff'?'Сотрудники победили':'Агенты победили',[x.result?.reason??'Матч завершён.'],[['Реванш',()=>command('rematch'),'primary'],['В меню',stop]]);}
 }catch(e){if(!panel.open||view!=='online-form')notice('Связь потеряна. '+e.message);}finally{polling=false;}
}
function lobby(){
 const [b]=modal('lobby','СЕТЕВАЯ КОМНАТА','Код '+live.code,['Передай код друзьям. Матч начинается после подключения пяти игроков.'],[['Я готов / не готов',()=>command('ready',{value:!live.players.find(p=>p.id===live.you.id)?.ready}),'primary'],['Начать',()=>command('start')],['Выйти',stop]]);
 const list=el('ul');list.id='room-list';b.append(list);b.append(button('Скопировать код',async()=>{try{await navigator.clipboard.writeText(live.code);notice('Код скопирован.');}catch{notice('Код комнаты: '+live.code);}}));fillLobby();
}
function fillLobby(){const u=$('#room-list');if(u)u.replaceChildren(...live.players.map(x=>el('li',x.name+(x.ready?' · готов':' · не готов'))));}
function meeting(){
 const [b]=modal('meeting','СОБРАНИЕ','Сверьте показания',[],[]);const out=el('div');out.id='meeting-dyn';const log=el('p');log.id='meeting-chat';const inp=el('input');inp.id='meeting-input';inp.placeholder='Короткое сообщение';inp.maxLength=240;const row=el('div');row.append(inp,button('Отправить',async()=>{if(inp.value.trim()&&await command('chat',{text:inp.value.trim()}))inp.value='';}));b.append(out,log,row);fillMeeting();
}
function fillMeeting(){
 let out=$('#meeting-dyn'), m=live.meeting;if(!out||!m)return;
 const sig=[m.stage,m.voted,...live.players.map(p=>[p.id,p.active])].join('|');if(out.dataset.sig!==sig){
  out.dataset.sig=sig;out.replaceChildren(el('p',({intro:'Собрание началось.',discussion:'Обсудите подозрения.',voting:m.voted?'Голос уже принят.':'Выбери игрока или пропусти.',result:'Итоги голосования.'}[m.stage]??m.stage)));
  if(m.stage==='voting'&&!m.voted)for(const p of [...live.players.filter(x=>x.active),{id:'skip',name:'Пропустить'}])out.append(button(p.name,()=>command('vote',{target:p.id})));
 }
 $('#meeting-chat').textContent=(m.chat??[]).slice(-5).map(x=>(live.players.find(p=>p.id===x.id)?.name??'Игрок')+': '+x.text).join(' · ');
}
function extraction(){modal('extraction','ЭВАКУАЦИЯ','Открыть шлюз?',['Подтверди выход после восстановления всех систем.'],[['Эвакуироваться',()=>command('evac_vote',{yes:true}),'primary'],['Не сейчас',()=>command('evac_vote',{yes:false})]]);}
function travelMenu(){
 if(live?.phase!=='playing'||!stage)return;
 const buttons=(routes[stage]??[]).map(id=>[rooms.find(r=>r.id===id).name,async()=>{if(await command('travel',{to:id})){resume();notice('Переход…');}}]);
 modal('travel','ПЕРЕХОД МЕЖДУ СЕКТОРАМИ','Куда идти?',[],[...buttons,['Назад',resume]]);
}
function useOnline(st){
 if(live?.phase!=='playing')return;
 if(st.id==='meeting'){command('meeting');return;}
 if(st.id==='dock'&&live.progress>=100){command('evacuate');return;}
 const t=live.you.tasks?.find(x=>x.station===stage&&!x.done&&x.prompt);
 if(!t){travelMenu();return;}
 taskOnline(t);
}
function taskOnline(t){
 const p=t.prompt;
 const messages={sort:'Для каждой карточки выбери контейнер с тем же символом.',pair:'Подбери правый символ для каждого символа слева.',sequence:'Повтори показанную последовательность.'};
 const [b,a]=modal('online-task','СЕТЕВАЯ ОПЕРАЦИЯ / '+t.id,'Ручная проверка',[messages[t.kind]??'Выполни проверку.'],[['Отойти',resume]]);
 const answer=[];
 if(t.kind==='sort'||t.kind==='pair'){
  const left=t.kind==='sort'?p.cards.map(c=>c.mark):p.left;const right=t.kind==='sort'?p.bins:p.right;
  for(const [i,m] of left.entries()){const label=el('label',m+' '),s=el('select');s.style.margin='7px';s.style.padding='5px';
   for(const [j,k] of right.entries()){const o=el('option',k);o.value=j;s.append(o);}answer[i]=0;s.addEventListener('change',()=>answer[i]=Number(s.value));label.append(s);b.append(label,el('br'));}
 }else if(t.kind==='sequence'){
  const seq=p.sequence.map(i=>p.symbols[i]).join(' → ');b.append(el('p',seq));const show=el('p','Пока ничего не введено');b.append(show);
  for(const [i,m] of p.symbols.entries())b.append(button(m,()=>{if(answer.length>=p.sequence.length)answer.length=0;answer.push(i);show.textContent=answer.map(ix=>p.symbols[ix]).join(' → ');}));
 }
 a.prepend(button('Подтвердить',async()=>{if(await command('task',{task:t.id,answer})){resume();notice('Операция завершена.');}},'primary'));
}
function use(){
 if(panel.open||mode==='menu')return;
 const active=stations.find(s=>s.room===roomAt(player.x,player.z).id&&Math.hypot(s.x-player.x,s.z-player.z)<1.86);
 if(active){beep(340);if(mode==='solo')useSolo(active);else useOnline(active);}
 else if(mode==='online')travelMenu();
}
$('#solo').addEventListener('click',beginSolo);$('#online').addEventListener('click',startRoomForm);
$('#touch-use').addEventListener('click',use);$('#touch-map').addEventListener('click',tablet);$('#touch-menu').addEventListener('click',pause);
for(const b of document.querySelectorAll('[data-move]')){
 const k=b.dataset.move;b.addEventListener('pointerdown',e=>{b.setPointerCapture(e.pointerId);keys.add(k);});
 for(const type of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(type,()=>keys.delete(k));
}
function tablet(){
 if(panel.open||mode==='menu')return;
 const [b]=modal('tablet','ПЛАНШЕТ / 07','План объекта',[mode==='solo'?'В инструктаже можно идти пешком или выбрать точку на плане.':'В сетевом режиме переход между секторами подтверждается сервером.'],[['Закрыть',resume,'primary']]);
 const map=el('div');map.className='map-grid';
 const room=roomAt(player.x,player.z).id;
 for(const r of rooms){
  const cell=mode==='solo'?button('',()=>{
   const spot=stations.find(s=>s.room===r.id);if(!spot)return;
   player.x=spot.x;player.z=spot.z+(r.id==='atrium'?-1.28:1.28);player.yaw=r.id==='atrium'?Math.PI:0;player.pitch=0;resume();
  },'map-cell'):el('div');cell.className='map-cell';if(r.id===room)cell.classList.add('current');
  const label=el('strong',r.name);cell.append(label);
  if(r.id===room)cell.append(el('span','Ты здесь'));
  else if(mode==='solo'&&track.some(t=>t.id===r.id))cell.append(el('span',training.done.has(r.id)?'Подтверждён':'Проверить'));
  else if(r.id==='dock')cell.append(el('span','Выход'));
  map.append(cell);
 }
 b.append(map);
}
function pause(){
 if(mode==='menu'||panel.open)return;
 modal('pause','ОБЪЕКТ 07','Пауза',mode==='online'?['Матч продолжается на сервере.']:['Инструктаж на паузе.'],[['Продолжить',resume,'primary'],['В меню',stop]]);
}
panel.addEventListener('cancel',e=>{e.preventDefault();if(mode==='menu')close();else if(!['lobby','meeting','extraction','result','end'].includes(view))resume();});
canvasRoot.addEventListener('click',capture);
let drag=null, ignoreLookUntil=0;
document.addEventListener('pointerlockchange',()=>ignoreLookUntil=performance.now()+155);
canvasRoot.addEventListener('pointerdown',e=>{if(e.pointerType==='touch'||!document.pointerLockElement){drag=[e.clientX,e.clientY];canvasRoot.setPointerCapture(e.pointerId);}});
for(const type of ['pointerup','pointercancel','lostpointercapture'])canvasRoot.addEventListener(type,()=>drag=null);
function look(x,y){player.yaw-=x*.0022;player.pitch=Math.max(-1.25,Math.min(1.25,player.pitch-y*.0022));}
document.addEventListener('pointermove',e=>{if(mode==='menu'||panel.open)return;if(document.pointerLockElement===world?.canvas){if(performance.now()>ignoreLookUntil&&Math.abs(e.movementX)<240&&Math.abs(e.movementY)<240)look(e.movementX,e.movementY);}else if(drag){look(e.clientX-drag[0],e.clientY-drag[1]);drag=[e.clientX,e.clientY];}});
const arrows={ArrowUp:'w',ArrowDown:'s',ArrowLeft:'a',ArrowRight:'d'},codes={KeyW:'w',KeyA:'a',KeyS:'s',KeyD:'d',KeyE:'e',KeyF:'f',KeyG:'g',ShiftLeft:'shift',ShiftRight:'shift',ControlLeft:'ctrl',ControlRight:'ctrl'};
document.addEventListener('keydown',e=>{
 if(mode==='menu'||panel.open)return;const k=codes[e.code]??arrows[e.code];
 if(k){e.preventDefault();keys.add(k);}if(e.repeat)return;
 if(k==='e')use();if(k==='f'&&world){torch=!torch;world.setLamp(torch);beep(330);}
 if(k==='g'&&mode==='online'&&live?.you.side==='agent')command('disrupt',{kind:'signal'});
 if(e.code==='Tab'){e.preventDefault();tablet();}if(e.code==='Escape'){e.preventDefault();pause();}
});
document.addEventListener('keyup',e=>keys.delete(codes[e.code]??arrows[e.code]));window.addEventListener('blur',()=>keys.clear());
function frame(t){
 requestAnimationFrame(frame);const dt=Math.min(.10,Math.max(0,(t-last)/1000));last=t;
 if(mode!=='menu'){
  if(!panel.open){
   let a=(keys.has('d')?1:0)-(keys.has('a')?1:0),b=(keys.has('w')?1:0)-(keys.has('s')?1:0);
   player.crouch=keys.has('ctrl');const speed=(player.crouch?1.8:keys.has('shift')?5.2:3.5)*dt/(Math.hypot(a,b)||1);const c=Math.cos(player.yaw),s=Math.sin(player.yaw);
   const x=player.x+(a*c-b*s)*speed,z=player.z+(-b*c-a*s)*speed;
   const inStation=(xx,zz)=>mode!=='online'||!stage||roomAt(xx,zz).id===stage;
   if(!world?.collides(x,player.z)&&inStation(x,player.z))player.x=x;
   if(!world?.collides(player.x,z)&&inStation(player.x,z))player.z=z;
  }
  const r=roomAt(player.x,player.z);$('#zone').textContent=r.name;
  nearest=stations.find(s=>s.room===r.id&&Math.hypot(s.x-player.x,s.z-player.z)<1.86)??null;
  $('#prompt').textContent=nearest?'[ E ]  '+nearest.name:mode==='online'?'[ E ]  Маршрут':'';
  $('#objective').textContent=mode==='online'?('КОНТУР '+(live?.progress??0)+'%'):training.done.size<3?'ВОССТАНОВЛЕНИЕ '+training.done.size+'/3':training.voted?'ЭВАКУАЦИЯ':'СОБРАНИЕ В АТРИУМЕ';
  $('#role').textContent=mode==='solo'?'УЧЕБНАЯ СМЕНА':live?.you.side==='agent'?'АГЕНТ · G ЛОЖНЫЙ СИГНАЛ':'СОТРУДНИК';
  const elapsed=Math.max(0,Math.floor((mode==='online'&&live?.endAt?(live.endAt-Date.now()):(t-startAt))/1000));
  $('#clock').textContent=String(Math.floor(elapsed/60)).padStart(2,'0')+':'+String(elapsed%60).padStart(2,'0');
 }
 world?.render(player,mode==='menu',dt);
}
requestAnimationFrame(frame);setInterval(()=>{if(net)poll();},530);
