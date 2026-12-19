import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
export const rooms=[
 {id:'archive',name:'АРХИВ',x:-10,z:-9,tone:0x9a6f42},
 {id:'workshop',name:'МАСТЕРСКАЯ',x:0,z:-9,tone:0x97b86b},
 {id:'dock',name:'ЭВАКУАЦИЯ',x:10,z:-9,tone:0x9f542d},
 {id:'lab',name:'ЛАБОРАТОРИЯ',x:-10,z:0,tone:0x5d8793},
 {id:'atrium',name:'АТРИУМ',x:0,z:0,tone:0xbba96b},
 {id:'relay',name:'СВЯЗЬ',x:10,z:0,tone:0x76a089},
];
export const stations=[
 {room:'atrium',id:'meeting',x:1.75,z:2.55,name:'Стол собрания'},
 {room:'archive',id:'archive',x:-11.6,z:-10.85,name:'Журнал доступа'},
 {room:'lab',id:'lab',x:-11.6,z:-1.85,name:'Калибровочный стенд'},
 {room:'workshop',id:'workshop',x:-1.6,z:-10.85,name:'Механический контур'},
 {room:'relay',id:'relay',x:8.4,z:-1.85,name:'Терминал связи'},
 {room:'dock',id:'dock',x:8.4,z:-10.85,name:'Панель шлюза'},
];
const M = (color,roughness=.76,metalness=.1)=>new T.MeshStandardMaterial({color,roughness,metalness});
const paint=M(0x5a6b60), steel=M(0x23302c,.45,.48), dark=M(0x101915), glass=M(0x39463d,.22,.3), silver=M(0x87958a,.52,.45), hazard=M(0xdaa54d), rubber=M(0x16201a), wood=M(0x665734);
function tex(color,kind){
 const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d');x.fillStyle=color;x.fillRect(0,0,256,256);
 let s=229;const random=()=>((s=(Math.imul(s,1664525)+1013904223)|0)>>>0)/4294967296;
 for(let i=0;i<11000;i++){let p=random();x.fillStyle=p>.5?'rgba(230,232,196,.08)':'rgba(0,0,0,.13)';x.fillRect(random()*256,random()*256,1+p*2,1);}
 if(kind==='floor'){x.strokeStyle='#242b26';x.lineWidth=2;x.strokeRect(1,1,254,254);x.strokeStyle='rgba(190,205,185,.08)';x.strokeRect(4,4,247,247);}
 else {x.fillStyle='#19241b';x.fillRect(0,0,4,256);x.fillRect(252,0,4,256);x.fillStyle='#abb9a630';for(const a of [9,245])for(const b of [8,248]){x.beginPath();x.arc(a,b,3,0,Math.PI*2);x.fill();}}
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;return t;
}
const floorMat=new T.MeshStandardMaterial({map:tex('#636e62','floor'),roughness:.94});
const wallMat=new T.MeshStandardMaterial({map:tex('#7b8879','wall'),roughness:.83});
const boxGeo=new T.BoxGeometry(1,1,1);
function box(g,m,x,y,z,w,h,d){const o=new T.Mesh(boxGeo,m);o.position.set(x,y,z);o.scale.set(w,h,d);g.add(o);return o}
function cyl(g,m,x,y,z,r,h,n=12){const o=new T.Mesh(new T.CylinderGeometry(r,r,h,n),m);o.position.set(x,y,z);g.add(o);return o}
function prism(g,m,shape,depth,x,y,z){const g2=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSize:.045,bevelThickness:.045,bevelSegments:2,steps:1});const o=new T.Mesh(g2,m);o.position.set(x,y,z);g.add(o);return o}
function poly(points){const s=new T.Shape();points.forEach(([x,y],i)=>i?s.lineTo(x,y):s.moveTo(x,y));s.closePath();return s}
function decal(g,title,sub,w,h,x,y,z,rot=0){
 const c=document.createElement('canvas');c.width=768;c.height=256;const p=c.getContext('2d');p.fillStyle='#19241e';p.fillRect(0,0,768,256);p.strokeStyle='#86957d';p.lineWidth=8;p.strokeRect(8,8,752,240);
 p.fillStyle='#b9cc9d';p.fillRect(24,22,10,212);p.font='800 61px Arial';p.fillText(title,62,132,665);p.font='28px monospace';p.fillStyle='#91a787';p.fillText(sub,64,192,665);
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;
 const o=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:t}));o.rotation.y=rot;o.position.set(x,y,z);g.add(o);
}
function monitor(g,x,z,label,accent){
 const o=new T.Group();g.add(o);o.position.set(x,0,z);
 const shell=poly([[-1,-.03],[1,-.03],[.96,.21],[.64,.72],[-.64,.72],[-.96,.21]]);
 prism(o,steel,shell,.63,0,.94,-.35);
 prism(o,paint,poly([[-.88,0],[.88,0],[.68,.54],[-.68,.54]]),.08,0,1.0,.29);
 decal(o,label,'07 / ПАНЕЛЬ ДОСТУПА',1.31,.43,0,1.36,.41);
 for(let i=0;i<9;i++)box(o,i===0?accent:dark,(i-4)*.13,1.1,.42,.09,.04,.05);
 for(const a of [-.57,.57]){box(o,steel,a,.48,0,.20,.96,.48);box(o,dark,a,.06,0,.43,.12,.66);}
 for(let i=0;i<11;i++)box(o,rubber,-.58+i*.115,1.0,-.415,.055,.15,.035);
}
function centrifuge(g,x,z){
 const o=new T.Group();o.position.set(x,0,z);g.add(o);
 const profile=[[0,0],[.5,0],[.63,.15],[.64,.85],[.82,1],[.89,1.22],[.88,1.4],[.63,1.53],[.2,1.57],[0,1.57]].map(a=>new T.Vector2(...a));
 o.add(new T.Mesh(new T.LatheGeometry(profile,24),paint));
 cyl(o,steel,0,1.45,0,.73,.11,24);cyl(o,glass,0,1.55,0,.49,.11,20);
 for(let i=0;i<8;i++){const a=i*Math.PI/4;cyl(o,hazard,Math.cos(a)*.56,1.55,Math.sin(a)*.56,.027,.05,8);}
 for(const a of [-.43,.43])box(o,steel,a,.065,0,.24,.13,.86);
}
function rack(g,x,z,kind,variant){
 const o=new T.Group();o.position.set(x,0,z);g.add(o);
 for(let i=0;i<4;i++){const y=.12+i*.57;box(o,steel,0,y,0,1.72,.055,.67);
 for(let j=0;j<4;j++){const h=kind==='files'?.31:.21+((i*3+j+variant)%4)*.07;const xx=-.62+j*.40;box(o,kind==='files'?(j%3===0?wood:paint):(j%2?paint:steel),xx,y+h/2+.055,0,.32,h,.45);box(o,silver,xx,y+h*.65,.236,.13,.035,.01);}}
 for(const a of [-.79,.79])for(const b of [-.27,.27])box(o,steel,a,1.08,b,.08,2.13,.08);
}
function sealDoor(g,z){
 const arch=poly([[-1.42,0],[-1.42,1.95],[-1.06,2.45],[1.06,2.45],[1.42,1.95],[1.42,0]]);
 prism(g,steel,arch,.18,0,0,z);
 prism(g,paint,poly([[-1.15,.12],[-1.15,1.91],[-.92,2.18],[.92,2.18],[1.15,1.91],[1.15,.12]]),.13,0,0,z+.18);
 box(g,dark,0,1.07,z+.34,.06,2.16,.045);decal(g,'ШЛЮЗ','07 / ВЫХОД',1.52,.46,0,1.73,z+.371);
 for(const x of [-.82,.82]){box(g,hazard,x,1.05,z+.36,.18,.12,.055);for(let i=0;i<4;i++)box(g,dark,x,.35+i*.13,z+.357,.41,.035,.04);}
}
function transformer(g,x,z,accent){
 const o=new T.Group();o.position.set(x,0,z);g.add(o);
 box(o,steel,0,.84,0,1.8,1.68,.73);
 for(const a of [-.68,.68]){
  cyl(o,silver,a,1.78,0,.09,.37,12);for(let i=0;i<5;i++)cyl(o,dark,a,1.67+i*.064,0,.145,.025,12);
 }
 for(let i=0;i<12;i++)box(o,paint,0,.24+i*.069,.43,1.43,.025,.17);
 decal(o,'КОНТУР','ОП-07',1.10,.36,0,1.26,.431);
 box(o,accent,.65,1.42,.451,.08,.08,.08);
}
function table(g){
 const o=new T.Group();o.position.set(1.75,0,2.65);g.add(o);
 const p=poly([[-1.49,-.40],[-1.20,-.77],[1.21,-.77],[1.49,-.40],[1.49,.40],[1.20,.77],[-1.20,.77],[-1.49,.40]]);
 const top=prism(o,steel,p,.11,0,.97,0);top.rotation.x=-Math.PI/2;
 for(const x of [-.83,.83]){box(o,paint,x,.46,0,.15,.93,.8);box(o,dark,x,.045,0,.5,.09,1.05);}
 cyl(o,hazard,0,1.14,0,.26,.09,16);cyl(o,new T.MeshBasicMaterial({color:0xe9a359}),0,1.2,0,.16,.05,16);
 for(const x of [-1.12,1.06])box(o,wood,x,1.11,.25,.23,.04,.34);
}
const wallSegments=[];
function boundary(parent,axis,fixed,min,max,gap){
 const intervals=gap?[[min,gap[0]],[gap[1],max]]:[[min,max]];
 for(const [a,b] of intervals){const len=b-a;const half=(a+b)/2;if(len<.1)continue;
  const x=axis==='x'?half:fixed,z=axis==='x'?fixed:half;const w=axis==='x'?len:.22,d=axis==='x'?.22:len;
  box(parent,wallMat,x,1.57,z,w,3.14,d);
  box(parent,steel,x,.22,z,w+.02,.44,d+.06);box(parent,paint,x,1.13,z,w+.02,.10,d+.05);box(parent,steel,x,2.91,z,w+.02,.20,d+.04);
  wallSegments.push({x,z,w,d});
 }
 if(gap){
  const half=(gap[0]+gap[1])/2,len=gap[1]-gap[0];
  const x=axis==='x'?half:fixed,z=axis==='x'?fixed:half;
  box(parent,steel,x,2.68,z,axis==='x'?len:.34,.17,axis==='x'?.34:len);
  for(const a of gap)box(parent,steel,axis==='x'?a:fixed,1.37,axis==='x'?fixed:a,.18,2.74,.22);
  box(parent,hazard,x,.01,z,axis==='x'?len:.24,.018,axis==='x'?.24:len);
 }
}
export function roomAt(x,z){return rooms.find(r=>Math.abs(x-r.x)<=5&&Math.abs(z-r.z)<=4.5)??rooms[4]}
export function createWorld(mount){
 let renderer;try{renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});}catch{return null;}
 renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.35));renderer.setClearColor(0x152019);renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.28;mount.append(renderer.domElement);
 const scene=new T.Scene();scene.fog=new T.FogExp2(0x24352c,.049);
 scene.add(new T.HemisphereLight(0xd0e7ce,0x354335,1.58));
 const beam=new T.DirectionalLight(0xbdcfaa,1.1);beam.position.set(2,5,-4);scene.add(beam);
 const camera=new T.PerspectiveCamera(76,1,.072,52);camera.rotation.order='YXZ';scene.add(camera);
 const lamp=new T.SpotLight(0xe4f6b8,15,12,.37,.45,1.55);lamp.target.position.set(0,0,-1);camera.add(lamp,lamp.target);lamp.visible=false;
 const floor=new T.Group(),decor=new T.Group(),lights=[];scene.add(floor,decor);wallSegments.length=0;
 boundary(floor,'x',4.5,-15,15);boundary(floor,'x',-13.5,-15,15);
 boundary(floor,'z',-15,-13.5,4.5);boundary(floor,'z',15,-13.5,4.5);
 for(const x of [-10,0,10])boundary(floor,'x',-4.5,x-5,x+5,[x-1.10,x+1.10]);
 for(const x of [-5,5])for(const z of [-9,0])boundary(floor,'z',x,z-4.5,z+4.5,[z-1.05,z+1.05]);
 for(const [i,r] of rooms.entries()){
  const g=new T.Group();g.position.set(r.x,0,r.z);decor.add(g);
  const accent=new T.MeshBasicMaterial({color:r.tone});
  const ground=floorMat.clone();ground.map=ground.map.clone();ground.map.repeat.set(5,4.5);
  box(g,ground,0,-.10,0,9.99,.18,8.99);box(g,dark,0,3.2,0,9.99,.14,8.99);
  box(g,steel,0,2.95,0,9.8,.15,.13);box(g,steel,0,2.95,0,.13,.15,8.8);
  for(const x of [-2.4,2.4]){box(g,steel,x,2.97,-.62,1.8,.10,.34);box(g,accent,x,2.904,-.62,1.65,.037,.24);}
  const l=new T.PointLight(r.tone,18,8.5,2);l.position.set(r.x,2.68,r.z-1);scene.add(l);lights.push(l);
  for(const x of [-4.56,4.56]){box(g,paint,x,.008,0,.12,.012,8.64);for(let j=0;j<4;j++)box(g,steel,x,.009,j*1.6-2.4,.30,.013,.045);}
  decal(g,r.name,'ОБЪЕКТ 07  /  '+String(i+1).padStart(2,'0'),2.6,.68,0,2.34,-4.36);
  if(r.id==='atrium'){
   table(g);for(const x of [-3.35,3.35]){cyl(g,steel,x,1.4,-2.62,.26,2.8,12);cyl(g,paint,x,.24,-2.62,.35,.46,12);}
   decal(g,'ОБЪЕКТ 07','ПРОТОКОЛ ВОССТАНОВЛЕНИЯ',3.3,.96,2.81,1.85,-4.33);
  }else{
   const st=stations.find(s=>s.room===r.id);monitor(g,st.x-r.x,st.z-r.z,r.id==='dock'?'ЭВАКУАЦИЯ':'КОНТУР '+String(i+1).padStart(2,'0'),accent);
   if(r.id==='lab'){centrifuge(g,2.88,-1.92);centrifuge(g,2.88,1.76);}
   if(r.id==='relay'||r.id==='workshop'){transformer(g,2.7,-2.3,accent);transformer(g,2.7,1.84,accent);}
   if(r.id==='archive'){rack(g,2.62,-2.24,'files',i);rack(g,2.62,2.5,'files',i+1);}
   if(r.id==='dock'){sealDoor(g,-3.45);rack(g,3.2,2.35,'cases',i);}
  }
 }
 mergeStatic(floor);mergeStatic(decor);
 const observer=new T.Vector3(1.46,1.64,3.8);
 const staffGroup=new T.Group();scene.add(staffGroup);
 const titleTech=technician(0xa6a27f);titleTech.position.set(3.21,0,.37);titleTech.rotation.y=.35;scene.add(titleTech);
 const roster=new Map();
 function setCrew(rows,self){
  const keep=new Set();
  for(const [i,p] of rows.entries()){
   if(p.id===self||!p.active||!p.station)continue;
   keep.add(p.id);
   let ch=roster.get(p.id);
   if(!ch){ch=technician([0x6d929c,0xa88456,0x899866,0x969b8f,0x8c7188][i%5]);roster.set(p.id,ch);staffGroup.add(ch);}
   const r=rooms.find(r=>r.id===p.station);if(!r)continue;
   const a=(i%10)*2.39996;ch.position.set(r.x+Math.sin(a)*2.1,0,r.z+Math.cos(a)*2.1);ch.rotation.y=a+Math.PI;ch.visible=!p.travel;
  }
  for(const [id,ch] of roster)if(!keep.has(id)){staffGroup.remove(ch);roster.delete(id);}
 }
 function technician(color){
  const group=new T.Group(),suit=M(color),seam=M(0x454947),boot=M(0x222a26),mask=M(0x242e29);
  const piece=(geo,mat,x,y,z)=>{const mesh=new T.Mesh(geo,mat);mesh.position.set(x,y,z);group.add(mesh);return mesh;};
  const pill=(r,len)=>new T.CapsuleGeometry(r,len,4,9);
  const torso=piece(new T.LatheGeometry([[0,0],[.21,0],[.24,.11],[.22,.25],[.28,.44],[.28,.49],[.17,.54],[0,.54]].map(p=>new T.Vector2(...p)),16),suit,0,.81,0);torso.scale.z=.64;
  const hood=piece(pill(.144,.10),suit,0,1.53,0);hood.scale.z=.95;
  const visor=piece(new T.SphereGeometry(.123,12,8),mask,0,1.57,.087);visor.scale.set(1,.62,.56);
  piece(new T.SphereGeometry(.032,8,6),silver,.032,1.59,.145).scale.set(1.2,.65,.25);
  piece(new T.CylinderGeometry(.062,.074,.05,12),steel,0,1.49,.148).rotation.x=Math.PI/2;
  for(const x of [-.135,.135])piece(new T.CylinderGeometry(.038,.038,.044,10),dark,x,1.58,0).rotation.z=Math.PI/2;
  for(const side of [-1,1]){
   const x=side*.135;piece(pill(.104,.49),suit,x,.47,0);
   piece(pill(.082,.27),seam,x,.25,0);
   const shoe=piece(pill(.085,.12),boot,x,.092,.057);shoe.rotation.x=Math.PI/2;
   let a=piece(pill(.082,.38),suit,side*.305,1.00,0);a.rotation.z=side*.16;
   piece(pill(.061,.08),boot,side*.339,.725,0);box(group,silver,side*.307,1.20,.069,.061,.041,.018);
  }
  box(group,seam,0,.86,0,.47,.050,.34);box(group,steel,-.14,1.285,.148,.085,.055,.018);
  box(group,steel,.14,.959,-.174,.18,.27,.12);
  return group;
 }
 function resize(){const w=mount.clientWidth,h=mount.clientHeight||1;camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);}
 resize();window.addEventListener('resize',resize);
 return {render,collides,setCrew,setLamp:v=>lamp.visible=v,canvas:renderer.domElement};
 function render(player,menu=false,dt=0){
  titleTech.visible=menu;staffGroup.visible=!menu;
  for(const ch of roster.values())ch.position.y=.008*Math.sin(performance.now()/470+ch.position.x);
  if(menu){const t=performance.now()/4500;camera.position.copy(observer);camera.position.x+=Math.sin(t)*.20;camera.rotation.set(-.105,-.30+Math.sin(t)*.045,0);}
  else{camera.position.set(player.x,player.crouch?1.18:1.62,player.z);camera.rotation.set(player.pitch,player.yaw,0);}
  const nearest=lights.slice().sort((a,b)=>a.position.distanceToSquared(camera.position)-b.position.distanceToSquared(camera.position)).slice(0,3);
  for(const light of lights)light.visible=nearest.includes(light);
  renderer.render(scene,camera);
 }
 function mergeStatic(group){
  group.updateMatrixWorld(true);const buckets=new Map();const old=[];
  group.traverse(mesh=>{if(!mesh.isMesh||Array.isArray(mesh.material))return;let g=mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);if(g.index){const ix=g;g=g.toNonIndexed();ix.dispose();}const id=mesh.material.uuid;let bucket=buckets.get(id);if(!bucket){bucket={material:mesh.material,geometries:[]};buckets.set(id,bucket);}bucket.geometries.push(g);old.push(mesh);});
  for(const item of old)item.removeFromParent();
  for(const b of buckets.values()){const mesh=new T.Mesh(mergeGeometries(b.geometries),b.material);scene.add(mesh);for(const g of b.geometries)g.dispose();}
 }
 function collides(x,z){const r=.31;return wallSegments.some(s=>Math.abs(s.x-x)<s.w/2+r&&Math.abs(s.z-z)<s.d/2+r)||stations.some(s=>Math.abs(s.x-x)<(s.id==='meeting'?1.5:1.0)+r&&Math.abs(s.z-z)<.48+r);}
}
