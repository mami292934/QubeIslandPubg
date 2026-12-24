import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
import * as SFX from './sound.js';
import * as FX from './fx.js';
const $ = id => document.getElementById(id);
const V = (x=0,y=0,z=0) => new THREE.Vector3(x,y,z);
const HALF = 400;
const GUNS = [ // ad, hasar, atış arası, şarjör, sapma, saçma, menzil, renk
  ['Tabanca',22,.35,12,.015,1,90,0x555555],['SMG',16,.09,30,.035,1,80,0x2d6cdf],
  ['Tüfek',30,.13,30,.018,1,200,0x6b4a2b],['Pompalı',12,.9,6,.07,8,35,0xb03a2e],
  ['Keskin Nişancı',85,1.5,5,.001,1,500,0x2e5e3a]];

let isHost=true, peer, conns=[], hostConn, myId='p0', names={p0:'Sen'}, started=false;
const myName = () => $('name').value.trim() || 'Oyuncu';
const eyeH=e=>e.pr?.6:e.cr?1.35:2;

/* ---------- ağ: oda sahibi (host) her mesajı diğerlerine aktarır ---------- */
function send(m, except){ (isHost?conns:[hostConn]).forEach(c=>c && c!==except && c.open && c.send(m)); }
function peerError(e){ $('info').textContent='Bağlantı kurulamadı: '+e.type+'. Sayfayı yenileyip tekrar dene.'; }
$('host').onclick = () => {
  const code = Math.random().toString(36).slice(2,7).toUpperCase();
  $('host').disabled=$('join').disabled=$('solo').disabled=true;
  names={p0:myName()};
  peer = new Peer('kupadasi-'+code); peer.on('error',peerError);
  peer.on('open',()=>{ $('info').textContent=`Oda kodu: ${code} (1 oyuncu)`; $('start').hidden=false; });
  let n=0;
  peer.on('connection',c=>{
    const id='p'+(++n);
    c.on('open',()=>{ if(started) return c.close(); conns.push(c); c.send({t:'id',id}); });
    c.on('data',m=>{
      if(m.t==='join'){ names[id]=String(m.name).slice(0,14); $('info').textContent=`Oda kodu: ${code} (${Object.keys(names).length} oyuncu)`; }
      else { onMsg(m); send(m,c); }
    });
    c.on('close',()=>{ conns=conns.filter(x=>x!==c); delete names[id]; if(started){ const m={t:'dead',id}; onMsg(m); send(m); } });
  });
};
$('join').onclick = () => {
  const code=$('code').value.trim().toUpperCase(); if(!code) return;
  isHost=false; peer=new Peer(); peer.on('error',peerError);
  $('info').textContent='Bağlanılıyor…';
  peer.on('open',()=>{
    hostConn=peer.connect('kupadasi-'+code,{reliable:true});
    hostConn.on('data',onMsg);
    hostConn.on('close',()=>{ $('msg').textContent='Oda sahibinin bağlantısı koptu'; $('again').hidden=false; });
  });
};
$('solo').onclick = () => { names={p0:myName()}; begin(); };
$('start').onclick = () => begin();
document.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{ SFX.init(); SFX.play('click'); }));
$('again').onclick = () => location.reload();
function begin(){
  const n=Math.max(0,Math.min(60,+$('bots').value||0));
  const m={t:'start',seed:Math.random()*1e9|0,names,bots:n};
  send(m); onMsg(m);
}

/* ---------- sahne ---------- */
const renderer=new THREE.WebGLRenderer({antialias:true}); renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=1.15; renderer.setPixelRatio(Math.min(devicePixelRatio,1.25)); renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);
const scene=new THREE.Scene(); scene.background=new THREE.Color(0xa8bfd0); scene.fog=new THREE.Fog(0xa8bfd0,120,480);
const cam=new THREE.PerspectiveCamera(75,1,.1,900); cam.rotation.order='YXZ';
const resize=()=>{ renderer.setSize(innerWidth,innerHeight); cam.aspect=innerWidth/innerHeight; cam.updateProjectionMatrix(); };
addEventListener('resize',resize); resize();
scene.add(new THREE.HemisphereLight(0xcfe8ff,0x556644,1.7));
const sun=new THREE.DirectionalLight(0xffe2b0,2); sun.castShadow=true; sun.shadow.mapSize.set(2048,2048); sun.shadow.bias=-.0005; sun.shadow.normalBias=.05;
Object.assign(sun.shadow.camera,{left:-60,right:60,top:60,bottom:-60,far:250}); scene.add(sun,sun.target); FX.initParticles(scene);
const sky=new THREE.Mesh(new THREE.SphereGeometry(800,16,12),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,vertexShader:'varying float h;void main(){h=normalize(position).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying float h;void main(){gl_FragColor=vec4(mix(vec3(.66,.75,.82),vec3(.22,.42,.72),clamp(h*2.,0.,1.)),1.);}'})); scene.add(sky);
const geo=new THREE.BoxGeometry(1,1,1), mats={};
const mat=c=>mats[c]||(mats[c]=new THREE.MeshLambertMaterial({color:c}));
function box(w,h,d,c,x,y,z,parent=scene){ const m=new THREE.Mesh(geo,mat(c)); m.scale.set(w,h,d); m.position.set(x,y,z); m.castShadow=m.receiveShadow=true; parent.add(m); return m; }
const batch={}, houses=[], nades=[], clouds=[];
const put=(w,h,d,c,x,y,z)=>(batch[c]||=[]).push([x,y,z,w,h,d]);
function flush(){ const o=new THREE.Object3D(); for(const c in batch){ const im=new THREE.InstancedMesh(geo,mat(+c),batch[c].length);
  batch[c].forEach(([x,y,z,w,h,d],i)=>{ o.position.set(x,y,z); o.scale.set(w,h,d); o.updateMatrix(); im.setMatrixAt(i,o.matrix); });
  im.castShadow=im.receiveShadow=true; scene.add(im); } }

/* ---------- dünya ---------- */
const pads=[], pines=[], roofs=[], TOWNS=[['Liman',-220,-180],['Okul',180,-200],['Askeri Üs',200,170],['Değirmen',-190,200],['Merkez',10,-10]];
function inst(gm,c,list){ const o=new THREE.Object3D(), im=new THREE.InstancedMesh(gm,mat(c),list.length); list.forEach(([x,y,z,w,h,d],i)=>{ o.position.set(x,y,z); o.scale.set(w,h,d); o.updateMatrix(); im.setMatrixAt(i,o.matrix); }); im.castShadow=im.receiveShadow=true; scene.add(im); }
function H(x,z){ let h=8+5*Math.sin(x/47)*Math.cos(z/61)+3*Math.sin((x+z)/29);
  for(const p of pads){ const d=Math.hypot(x-p[0],z-p[1]); if(d<18) h+=(p[2]-h)*Math.min(1,(18-d)/8); } return h; }
let base=0; let rnd; const R=(a,b)=>a+rnd()*(b-a);
const wheelGeo=new THREE.CylinderGeometry(.58,.58,.45,18);
const walls=[], solids=[], loot=[], cars=[];
function solid(w,h,d,c,x,y,z,block=true){
  y+=base; put(w,h,d,c,x,y,z);
  solids.push(new THREE.Box3(V(x-w/2,y-h/2,z-d/2),V(x+w/2,y+h/2,z+d/2)));
  if(block) walls.push([x-w/2,x+w/2,z-d/2,z+d/2]);
}
function addLoot(x,z,type,g,lv){
  if(!type){ const r=rnd(); type=r<.42?'gun':r<.55?'med':r<.66?'drink':r<.76?'vest':r<.86?'helm':r<.93?'scope':'ammo'; g=rnd()*5|0; lv=1+(rnd()<.35)+(rnd()<.1); }
  const color={med:0xffffff,drink:0xffd21f,vest:[0,0x9a9a9a,0x4d6a8a,0x20242a][lv],helm:[0,0xb0a58a,0x5d7046,0x2b2b2b][lv],ammo:0x7a8b3a,scope:0x101010}[type]??GUNS[g][7];
  const m=type==='gun'?gunModel(g):box(.5,.5,.5,color,0,0,0);
  if(type==='gun'){ m.scale.setScalar(1.4); scene.add(m); } m.position.set(x,H(x,z)+.6,z);
  if(type==='med') box(.55,.15,.55,0xd62828,0,0,0,m).scale.set(1.1,.3,1.1);
  loot.push({type,g,lv,x,z,m,y:m.position.y});
}
function buildWorld(seed){
  let s=seed; rnd=()=>(s=(s*16807)%2147483647)/2147483647; s=s%2147483646+1;
  const cv=document.createElement('canvas'); cv.width=cv.height=32; const cx=cv.getContext('2d');
  for(let i=0;i<1024;i++){ cx.fillStyle=`hsl(${95+Math.random()*15},45%,${32+Math.random()*12}%)`; cx.fillRect(i%32,i/32|0,1,1); }
  const tex=new THREE.CanvasTexture(cv); tex.magFilter=THREE.NearestFilter; tex.wrapS=tex.wrapT=THREE.RepeatWrapping; tex.repeat.set(50,50); tex.colorSpace=THREE.SRGBColorSpace;
    const sea=new THREE.Mesh(new THREE.PlaneGeometry(2000,2000),mat(0x2a7ab8)); sea.rotation.x=-Math.PI/2; sea.position.y=-.8; scene.add(sea);
  const spots=[];
  const free=(x,z,r)=>spots.every(p=>Math.hypot(p[0]-x,p[1]-z)>r+p[2]);
  for(let i=0;i<600 && spots.length<60;i++){
    const t=TOWNS[i%5], city=i%4>0, x=city?t[1]+R(-60,60):R(-360,360), z=city?t[2]+R(-60,60):R(-360,360); if(!free(x,z,15)) continue; spots.push([x,z,11]); houses.push([x,z]); base=H(x,z); pads.push([x,z,base]);
    const c=[0xc9a26b,0x9b9b9b,0xb5563c,0xe0d6c2][rnd()*4|0];
    solid(12,4,.6,c,x,2,z-5); solid(.6,4,10,c,x-6,2,z); solid(.6,4,10,c,x+6,2,z);
    solid(4.5,4,.6,c,x-3.75,2,z+5); solid(4.5,4,.6,c,x+3.75,2,z+5);
    solid(13,.5,11,0x6e3b2a,x,4.25,z,false); roofs.push([x,base+6,z,13,3,11]);
    for(const i of [-3.5,3.5]) put(2,1.3,.7,0x26333f,x+i,base+2.4,z-5);
    for(const i of [-6,6]) put(.7,1.3,2.4,0x26333f,x+i,base+2.4,z);
    for(let k=0;k<3;k++) addLoot(x-4+k*4,z+R(-3,2));
  }
  const pg=new THREE.PlaneGeometry(HALF*2,HALF*2,200,200); pg.rotateX(-Math.PI/2);
  const a=pg.attributes.position; for(let i=0;i<a.count;i++) a.setY(i,H(a.getX(i),a.getZ(i))); pg.computeVertexNormals();
  const cols=[]; for(let i=0;i<a.count;i++){ const h=a.getY(i); cols.push(...(h<3.5?[2.6,1.7,1.1]:h>13?[1.3,1.1,1.4]:[1,1,1])); }
  pg.setAttribute('color',new THREE.Float32BufferAttribute(cols,3));
  scene.add(new THREE.Mesh(pg,new THREE.MeshLambertMaterial({map:tex,flatShading:true,vertexColors:true}))); scene.children.at(-1).receiveShadow=true;
  for(let i=0;i<500;i++){
    const x=R(-390,390), z=R(-390,390); if(!free(x,z,2)) continue;
    base=H(x,z); solid(1,4,1,0x6b4a2b,x,2,z); for(let k=0;k<3;k++) pines.push([x,base+4.5+k*1.6,z,3-k*.7,3,3-k*.7]);
  }
  for(let i=0;i<220;i++){ const x=R(-370,370), z=R(-370,370); if(!free(x,z,3)) continue; base=H(x,z);
    if(i%3) { const s=R(1.5,3.5); solid(s,s*.8,s,0x7d8288,x,s*.3,z); } else { solid(1.6,1.6,1.6,0xa9743a,x,.8,z); if(i%2) addLoot(x+1.8,z); } }
  for(let i=0;i<40;i++){ const c=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.8}));
    c.scale.set(R(15,40),R(3,6),R(10,25)); c.position.set(R(-500,500),R(140,175),R(-500,500)); scene.add(c); clouds.push(c); }
  for(let i=0;i<14000;i++){ const x=(Math.random()-.5)*780, z=(Math.random()-.5)*780, y=H(x,z);
    if(y>3.5 && houses.every(h=>Math.abs(h[0]-x)>7||Math.abs(h[1]-z)>6)) put(.09,.3+Math.random()*.4,.09,i%2?0x6f9440:0x87a24c,x,y+.2,z); }
  flush(); inst(new THREE.ConeGeometry(1,1,7),0x2f6b35,pines); inst(new THREE.ConeGeometry(.7071,1,4).rotateY(Math.PI/4),0x7a4030,roofs);
  for(let i=0;i<300 && cars.length<25;i++){
    const x=R(-350,350), z=R(-350,350); if(!free(x,z,4)) continue;
    const m=new THREE.Group(), wheels=[]; m.rotation.order='YXZ'; const c=[0xd62828,0x1d4ed8,0xf2b632,0x222222][rnd()*4|0];
    box(2.4,.8,4.4,c,0,1,0,m); box(2.2,.9,2,0x9fd3e8,0,1.85,.3,m);
    for(const a of [-1.2,1.2]) for(const b of [-1.5,1.5]) { const w=new THREE.Group(), tyre=new THREE.Mesh(wheelGeo,mat(0x111111)), rim=new THREE.Mesh(wheelGeo,mat(0xaaaaaa));
      tyre.rotation.z=rim.rotation.z=Math.PI/2; rim.scale.set(.5,1.08,.5); w.add(tyre,rim); box(.56,.42,.09,0x333333,0,0,0,w);
      w.position.set(a,.55,b); m.add(w); wheels.push(w); }
    m.position.set(x,H(x,z),z); m.rotation.y=R(0,6.28); scene.add(m); cars.push({m,wheels,driver:null,px:x,pz:z});
  }
}
const hits=(x,z,r)=>Math.abs(x)>HALF||Math.abs(z)>HALF||walls.some(w=>x>w[0]-r&&x<w[1]+r&&z>w[2]-r&&z<w[3]+r);
function move(p,dx,dz,r){ let ok=true; if(!hits(p.x+dx,p.z,r)) p.x+=dx; else ok=false; if(!hits(p.x,p.z+dz,r)) p.z+=dz; else ok=false; return ok; }

/* ---------- silah modelleri ve karakterler ---------- */
function gunModel(i){
  const g=new THREE.Group(), c=GUNS[i][7], L=[.45,.7,1.1,1,1.4][i], k=0x1a1a1a;
  box(.12,.16,L*.6,c,0,0,0,g); box(.07,.07,L*.6,k,0,.03,-L*.55,g); box(.1,.22,.12,k,0,-.17,.1,g);
  if(i) box(.1,.14,.3,c,0,-.03,L*.42,g);
  if(i===1||i===2) box(.09,.28,.13,k,0,-.2,-.12,g);
  if(i===2){ for(const x of [-.05,.05]) box(.012,.1,.02,k,x,.14,0,g); box(.11,.012,.02,k,0,.19,0,g); box(.012,.012,.012,0xff2020,0,.14,0,g); }
  else if(i===4){ box(.1,.1,.4,k,0,.15,0,g); }
  else { for(const x of [-.035,.035]) box(.025,.07,.03,k,x,.11,.1,g); box(.018,.07,.03,k,0,.11,-L*.7,g); }
  g.userData={sight:i===4?.15:.14,len:L};
  return g;
}
const ents={}; let me, bots=[];
function makeEnt(id,name,color){
  const m=new THREE.Group(), body=new THREE.Group(); m.rotation.order='YXZ'; m.add(body);
  const limb=(x,y,w,h,c,parent)=>{ const p=new THREE.Group(); p.position.set(x,y,0); box(w,h,w,c,0,-h/2,0,p); parent.add(p); return p; };
  box(.7,.8,.4,color,0,1.15,0,body); box(.55,.55,.55,0xe0ac7e,0,1.83,0,body); box(.6,.18,.6,0x3b2a1a,0,2.16,0,body); box(.5,.6,.25,0x5a5535,0,1.2,.32,body);
  const legs=[limb(-.18,.75,.3,.75,0x2b2b40,m),limb(.18,.75,.3,.75,0x2b2b40,m)];
  const arms=[limb(-.48,1.5,.24,.7,color,body),limb(.48,1.5,.24,.7,color,body)];
  const holder=new THREE.Group(); holder.position.set(.3,1.25,-.55); body.add(holder);
  const chute=box(4,.3,3,0xf2b632,0,5,0,m); chute.visible=false;
  scene.add(m);
  return ents[id]={id,name,m,body,legs,arms,holder,chute,shown:-1,walk:0,px:0,pz:0,g:-1,cr:false,pr:false,x:0,y:120,z:0,ry:0,hp:100,alive:true,air:true,chuting:false,car:-1};
}
function animate(e,dt){
  if(e.shown!==e.g){ e.shown=e.g; e.holder.clear(); if(e.g>=0) e.holder.add(gunModel(e.g)); }
  const sp=Math.hypot(e.x-e.px,e.z-e.pz)/Math.max(dt,.001); e.px=e.x; e.pz=e.z;
  const moving=sp>.5&&!e.air&&e.car<0, pos=[e.x,e.y+.2,e.z], beat=Math.floor(e.walk/Math.PI); e.walk+=dt*Math.min(sp,11)*1.5;
  if(e.alive){
    if(moving&&Math.floor(e.walk/Math.PI)!==beat) SFX.play(e.cr||e.pr?'sneak':'step',pos);
    if(e.wasAir&&!e.air) SFX.play('land',pos);
    if(e.chuting&&!e.wasChute) SFX.play('chute',pos);
    e.wasAir=e.air; e.wasChute=e.chuting;
  }
  const sw=moving?Math.sin(e.walk)*Math.min(.9,sp/9):0, jump=!e.air&&e.y>H(e.x,e.z)+.15;
  e.legs.forEach((l,i)=>{ l.rotation.x=e.pr?0:jump?.8-i*.5:e.cr?1.1-i*1.6+sw*.5:sw*(i?-1:1); l.position.y=e.cr?.55:.75; });
  e.body.position.y+=((e.cr?-.45:Math.abs(sw)*.08)-e.body.position.y)*Math.min(1,dt*12);
  e.arms.forEach((a,i)=>{ a.rotation.x=e.air?0:e.pr?2.9:e.g>=0?1.35:-sw*(i?-1:1); a.rotation.z=e.air?(i?1.3:-1.3):0; });
  e.holder.position.set(.3,e.pr?2:1.25,e.pr?.1:-.55); e.holder.rotation.x=e.pr?1.45:0;
  e.m.rotation.x+=((e.alive?(e.pr?-1.45:0):-1.55)-e.m.rotation.x)*Math.min(1,dt*6);
  e.m.rotation.z=e.chuting?Math.sin(time*2)*.12:0;
}
let plane, time=0, kills=0, over=false, rank=0, auto=true, bigMap=false, hitDir=0, hitT=0, dealt=0, endT=0;
const inv={guns:[null,null],cur:0,med:0,drink:0,vest:0,helm:0,nade:3,smoke:2,boost:0,heal:0};
function start(m){
  started=true; names=m.names; seed=m.seed; makeCircles(seed); buildWorld(seed);
  for(const id in names) makeEnt(id,names[id],id===myId?0x2a9d8f:0xc0392b);
  for(let i=0;i<m.bots;i++){
    const e=makeEnt('b'+i,'Bot '+(i+1),[0x6b5b45,0x4a5d3a,0x7d2f2f,0x2f4a6b,0x555555][i%5]);
    e.g=Math.random()*4|0; bots.push({e,jump:R(1,18),tx:R(-300,300),tz:R(-300,300),cool:2});
  }
  me=ents[myId];
  plane=new THREE.Group(); box(4,4,18,0xdddddd,0,0,0,plane); box(26,.6,4,0xbbbbbb,0,0,0,plane); box(.6,5,3,0xd62828,0,3,8,plane);
  plane.rotation.y=-Math.PI/2; scene.add(plane);
  $('lobby').hidden=true; $('hud').hidden=false;
}
function onMsg(m){
  if(m.t==='id'){ myId=m.id; hostConn.send({t:'join',name:myName()}); $('info').textContent='Odaya girdin. Oda sahibinin başlatması bekleniyor.'; return; }
  if(m.t==='start') return start(m);
  if(!started) return;
  const e=ents[m.id];
  if(m.t==='s' && e){ Object.assign(e,m.s); if(m.s.car>=0){ const c=cars[m.s.car]; placeCar(c,e); } }
  if(m.t==='car') cars[m.i].driver=m.d;
  if(m.t==='hit') applyHit(m.to,m.d,m.from,m.head);
  if(m.t==='loot') takeLoot(m.i);
  if(m.t==='nade') nades.push({id:m.id,p:V(...m.p),v:V(...m.v),t:2.5,sm:m.sm,m:box(.3,.3,.3,0x2e4a2e,...m.p)});
  if(m.t==='shot'){ tracer(V(...m.a),V(...m.b));
    if(m.g>=0){ const mine=m.id===myId, d=mine?0:cam.position.distanceTo(V(...m.a)); SFX.shot(m.g,m.a,d); } }
  if(m.t==='dead' && e && e.alive){ SFX.play('die',[e.x,e.y+1,e.z]); e.alive=false; e.hp=0; FX.burst(V(e.x,e.y+1.2,e.z),0xc1121f,30,7,.2); FX.feed(m.by&&names_(m.by)?`${names_(m.by)} ➜ ${e.name}`:`${e.name} elendi`); if(m.by===myId&&m.id!==myId) SFX.play('kill'); e.air=false; e.y=H(e.x,e.z); if(m.by===myId) kills++; cars.forEach(c=>{ if(c.driver===m.id) c.driver=null; }); }
}
const names_=id=>ents[id]?.name;
function emit(m){ onMsg(m); send(m); }
function applyHit(to,d,from,head){
  const e=ents[to]; if(!e||!e.alive||e.air) return;
  if(!(to===myId || (isHost && to[0]==='b'))) return;
  if(to===myId){ SFX.play('hurt'); const by=ents[from]; if(by&&by!==me){ hitDir=Math.atan2(me.x-by.x,me.z-by.z); hitT=1.5; } d*=1-[0,.3,.4,.55][head?inv.helm:inv.vest]; flash=.5; shake=Math.max(shake,.35); }
  e.hp-=d; if(e.hp<=0) emit({t:'dead',id:to,by:from});
}
const hit=(to,d,from,head)=>{ if(from===myId){ SFX.play('mark'); dealt+=d; } emit({t:'hit',to,d,from,head}); };
function explode(n){
  FX.burst(n.p,0xff8c1a,50,18,.35); FX.burst(n.p,0x444444,30,9,.6); SFX.play('boom',n.p.toArray());
  const near=n.p.distanceTo(cam.position); if(near<30) shake=Math.max(shake,1-near/30);
  for(const e of Object.values(ents)){ const d=Math.hypot(e.x-n.p.x,e.y+1-n.p.y,e.z-n.p.z);
    if(e.alive && d<9 && (e.id===n.id||cast(n.p.clone().add(V(0,.5,0)),V(e.x,e.y+1,e.z).sub(n.p).normalize(),d,null).dist>=d-1.5)) applyHit(e.id,110*(1-d/9),n.id); }
}
const smokes=[], puff=new THREE.SphereGeometry(1,8,6), smokeMat=new THREE.MeshLambertMaterial({color:0xcfd2d4,transparent:true,opacity:.92,side:THREE.DoubleSide});
function addSmoke(p){ const g=new THREE.Group(); for(let i=0;i<14;i++){ const m=new THREE.Mesh(puff,smokeMat); m.position.set(Math.random()*6-3,Math.random()*2.5,Math.random()*6-3); m.scale.setScalar(1.5+Math.random()); g.add(m); } g.position.copy(p); g.scale.setScalar(0); scene.add(g); smokes.push({g,p:p.clone(),t:18}); }
const blind=(a,b)=>smokes.some(s=>new THREE.Line3(a,b).closestPointToPoint(s.p,true,V()).distanceTo(s.p)<4);
function updateNades(dt){
  for(let i=smokes.length-1;i>=0;i--){ const s=smokes[i]; s.t-=dt; s.g.scale.setScalar(Math.max(0,Math.min(1,(18-s.t)*.7,s.t/3))); if(s.t<=0){ scene.remove(s.g); smokes.splice(i,1); } }
  for(let i=nades.length-1;i>=0;i--){ const n=nades[i]; n.t-=dt; n.v.y-=20*dt;
    const q=n.p.clone().addScaledVector(n.v,dt), g=H(q.x,q.z)+.2;
    if(solids.some(b=>b.containsPoint(q))){ n.v.x*=-.4; n.v.z*=-.4; q.copy(n.p); }
    if(q.y<g){ q.y=g; n.v.y=Math.abs(n.v.y)*.4; n.v.x*=.7; n.v.z*=.7; }
    n.p.copy(q); n.m.position.copy(q); n.m.rotation.x+=dt*8;
    if(n.t<=0){ scene.remove(n.m); nades.splice(i,1); n.sm?addSmoke(n.p):explode(n); } }
}
function takeLoot(i){ const l=loot[i]; if(l){ l.taken=true; l.m.visible=false; } }

/* ---------- ateş ---------- */
const tracers=[];
function tracer(a,b){ const l=new THREE.Line(new THREE.BufferGeometry().setFromPoints([a,b]),new THREE.LineBasicMaterial({color:0xfff2a0})); scene.add(l); tracers.push({l,t:.07}); }
function cast(o,dir,max,self){
  const ray=new THREE.Ray(o,dir), p=V(); let dist=max, who=null, head=false;
  for(const b of solids) if(ray.intersectBox(b,p)) dist=Math.min(dist,p.distanceTo(o));
  for(let t=1;t<dist;t+=1.5){ ray.at(t,p); if(p.y<H(p.x,p.z)){ dist=t; break; } }
  for(const e of Object.values(ents)){
    if(e===self||!e.alive||e.air) continue;
    const b=new THREE.Box3(V(e.x-.6,e.y,e.z-.6),V(e.x+.6,e.y+(e.pr?.9:e.cr?1.8:2.3),e.z+.6));
    if(ray.intersectBox(b,p) && p.distanceTo(o)<dist){ dist=p.distanceTo(o); who=e; head=!e.pr&&p.y>e.y+(e.cr?1.15:1.6); }
  }
  return {dist,who,head,end:ray.at(dist,V())};
}
let cool=0, reloading=0, using=null;
function shoot(){
  const w=inv.guns[inv.cur];
  if(!w||cool>0||reloading>0||me.air||me.car>=0) return;
  if(!w.mag){ if(!w.res){ SFX.play('empty'); cool=.4; } return reload(); }
  const [,dmg,rate,,spread,pellets,range]=GUNS[w.g]; cool=rate; w.mag--; using=null;
  const aim=cast(cam.position,cam.getWorldDirection(V()),600,me).end;
  const from=V(me.x,me.y+eyeH(me),me.z), total={}, heads={};
  kick=1; pitch=Math.min(1.45,pitch+(ads>.5?.008:.018)*(w.g===4||w.g===3?3:1));
  for(let i=0;i<pellets;i++){
    const dir=aim.clone().sub(from).normalize(); const j=()=>(Math.random()-.5)*2*spread*(ads>.5?.35:1)*(me.pr?.4:me.cr?.6:1);
    dir.add(V(j(),j(),j())).normalize();
    const r=cast(from,dir,range,me);
    if(r.who){ FX.burst(r.end,0xc1121f,6); FX.hitmark(r.head); if(r.head) SFX.play('head'); } else if(r.dist<range) FX.burst(r.end,0xbfa77a,4,3,.1);
    if(r.who){ total[r.who.id]=(total[r.who.id]||0)+dmg*(r.head?2:1); if(r.head) heads[r.who.id]=1; }
    emit({t:'shot',a:from.toArray(),b:r.end.toArray(),g:i?-1:w.g,id:myId});
  }
  for(const id in total) hit(id,total[id],myId,heads[id]);
  if(!w.mag) reload();
}
function reload(){ const w=inv.guns[inv.cur]; if(w&&w.res&&w.mag<GUNS[w.g][3]&&!reloading){ reloading=1.8; SFX.play('reload'); } }

let ads=0, kick=0, flash=0, bob=0, vy=0, stamina=100, tired=false, birdT=3, wasOut=false, shake=0, beatT=0;
const view=new THREE.Group(); cam.add(view); scene.add(cam); let viewG=-2;
const muzzle=box(.14,.14,.14,0xffe066,0,0,0,cam); muzzle.visible=false;

/* ---------- girdi ---------- */
const keys={}; let yaw=0, pitch=0, firing=false, scope=false, fps=true;
addEventListener('mousemove',e=>{ if(!document.pointerLockElement) return; const w=inv.guns[inv.cur], mg=w?.scope||(w?.g===4?4:0), s=scope?(mg?.002/mg:.0012):.0024; yaw-=e.movementX*s; pitch=Math.max(-1.45,Math.min(1.45,pitch-e.movementY*s)); });
renderer.domElement.addEventListener('mousedown',e=>{ if(!document.pointerLockElement) return renderer.domElement.requestPointerLock(); if(e.button===0) firing=true; if(e.button===2) scope=true; });
addEventListener('mouseup',e=>{ if(e.button===0) firing=false; if(e.button===2) scope=false; });
addEventListener('wheel',()=>{ if(document.pointerLockElement){ inv.cur^=1; reloading=0; } });
addEventListener('contextmenu',e=>e.preventDefault());
addEventListener('keyup',e=>keys[e.code]=false);
addEventListener('keydown',e=>{
  keys[e.code]=true;
  if(!started||!me.alive||e.repeat) return;
  const k=e.code;
  if(k==='KeyF' && me.air && plane.visible && me.onPlane!==false) me.onPlane=false;
  if(k==='Digit1'||k==='Digit2'){ inv.cur=k==='Digit1'?0:1; reloading=0; }
  if(k==='KeyR') reload();
  if(k==='Space'&&!me.air&&me.car<0&&stamina>=12&&me.y<=H(me.x,me.z)+.05){ vy=7; SFX.play('jump'); stamina-=12; me.cr=false; me.pr=false; }
  if(k==='KeyC'&&!me.air){ me.cr=!me.cr; me.pr=false; }
  if(k==='KeyV') fps=!fps;
  if(k==='KeyZ'&&!me.air&&me.car<0){ me.pr=!me.pr; me.cr=false; }
  if(k==='KeyM') bigMap=!bigMap;
  if(k==='KeyB') auto=!auto;
  if(k==='KeyH' && inv.med && me.hp<100) using={k:'med',t:4};
  if(k==='KeyJ' && inv.drink) using={k:'drink',t:2.5};
  if(k==='KeyE') interact();
  if((k==='KeyG'&&inv.nade>0||k==='KeyQ'&&inv.smoke>0)&&!me.air&&me.car<0){ const sm=k==='KeyQ'; inv[sm?'smoke':'nade']--; SFX.play('jump'); const d=cam.getWorldDirection(V()).multiplyScalar(22); d.y+=5;
    emit({t:'nade',id:myId,p:[me.x,me.y+2,me.z],v:d.toArray(),sm}); }
});
const usable=l=>!l.taken && (l.type!=='scope'||[1,2,4].includes(inv.guns[inv.cur]?.g)) && (!(l.type==='vest'||l.type==='helm')||l.lv>inv[l.type]) && Math.hypot(l.x-me.x,l.z-me.z)<2.5;
function interact(){
  if(me.air) return;
  if(me.car>=0){ SFX.play('door'); emit({t:'car',i:me.car,d:null}); me.x+=Math.cos(me.ry)*2.5; me.z-=Math.sin(me.ry)*2.5; if(hits(me.x,me.z,.5)){ me.x-=Math.cos(me.ry)*2.5; me.z+=Math.sin(me.ry)*2.5; } me.y=H(me.x,me.z); me.car=-1; speed=0; return; }
  const i=loot.findIndex(usable);
  if(i>=0){
    const l=loot[i];
    if(l.type==='gun'){ let s=inv.guns.indexOf(null); if(s<0) s=inv.cur; inv.guns[s]={g:l.g,mag:GUNS[l.g][3],res:GUNS[l.g][3]*3}; inv.cur=s; reloading=0; }
    else if(l.type==='ammo') { inv.nade++; inv.guns.forEach(w=>w&&(w.res+=GUNS[w.g][3]*2)); }
    else if(l.type==='scope') inv.guns[inv.cur].scope=[0,2,4,8][l.lv];
    else if(l.type==='vest'||l.type==='helm') inv[l.type]=l.lv; else inv[l.type]++;
    SFX.play('pickup'); return emit({t:'loot',i});
  }
  const c=cars.findIndex(c=>!c.driver && Math.hypot(c.m.position.x-me.x,c.m.position.z-me.z)<4);
  if(c>=0){ SFX.play('door'); emit({t:'car',i:c,d:myId}); me.pr=me.cr=false; me.car=c; me.x=cars[c].m.position.x; me.z=cars[c].m.position.z; me.ry=cars[c].m.rotation.y; }
}

/* ---------- güncelleme ---------- */
let speed=0, netT=0, ramT=0;
let circles=[], Z, red=null, drop=null, drops=0, bombN=-1, seed=0;
const PHASE=[[60,45,1],[45,35,2],[35,30,4],[30,25,6],[25,20,9],[20,20,14]]; // bekleme, daralma, hasar
function makeCircles(sd){ let s=sd%2147483646+1; const q=()=>(s=(s*48271)%2147483647)/2147483647;
  circles=[{x:0,z:0,r:560}];
  [230,135,80,42,18,2].forEach(n=>{ const p=circles.at(-1), a=q()*6.28, d=q()*(Math.min(p.r,300)-n)*.8; circles.push({x:p.x+Math.cos(a)*d,z:p.z+Math.sin(a)*d,r:n}); }); }
function zoneAt(t){ for(let i=0;i<PHASE.length;i++){ const [wait,dur,dmg]=PHASE[i], a=circles[i], n=circles[i+1];
    if(t<wait) return {...a,n,dmg,left:wait-t,phase:i+1};
    t-=wait; if(t<dur){ const k=t/dur; return {x:a.x+(n.x-a.x)*k,z:a.z+(n.z-a.z)*k,r:a.r+(n.r-a.r)*k,n,dmg,left:dur-t,shrink:true,phase:i+1}; } t-=dur; }
  return {...circles.at(-1),n:circles.at(-1),dmg:14,left:0,phase:6}; }
const outZone=e=>Math.hypot(e.x-Z.x,e.z-Z.z)>Z.r;
const hash=k=>{ const v=Math.sin(k*12.9898+seed%1000)*43758.5453; return v-Math.floor(v); };
function updateRed(){ const k=Math.floor((time-40)/70), t=(time-40)%70; red=null;
  if(k<0||t>14) return;
  const c=circles[Math.min(k+1,5)]; red={x:c.x+(hash(k)-.5)*c.r,z:c.z+(hash(k+9)-.5)*c.r,r:30};
  const id=k*100+Math.floor((t-3)*2); if(t<3||id===bombN) return; bombN=id;
  const a=hash(id)*6.28, d=Math.sqrt(hash(id+.5))*30, px=red.x+Math.cos(a)*d, pz=red.z+Math.sin(a)*d;
  explode({p:V(px,H(px,pz)+.5,pz)}); }
function updateDrop(dt){
  if((!drop||drop.done) && time>70+drops*90){ const c=Z.n, w=Math.min(c.r,300), px=c.x+(hash(drops+77)-.5)*w, pz=c.z+(hash(drops+99)-.5)*w;
    const m=new THREE.Group(), chute=box(4,.4,4,0x2455a4,0,4,0,m); box(2,1.6,2,0xb3261e,0,0,0,m); m.position.set(px,120,pz); scene.add(m);
    drop={m,chute,x:px,z:pz}; drops++; FX.feed('📦 Hava yardımı geliyor!'); }
  if(!drop||drop.done) return;
  const p=drop.m.position, g=H(drop.x,drop.z)+.8; p.y=Math.max(g,p.y-12*dt); if(Math.random()<.3) FX.burst(V(p.x,p.y+1,p.z),0xd62828,1,1,.8);
  if(p.y===g){ drop.done=true; drop.chute.visible=false; addLoot(drop.x+1.8,drop.z,'gun',4); addLoot(drop.x-1.8,drop.z,'vest',0,3); addLoot(drop.x,drop.z+1.8,'helm',0,3); addLoot(drop.x,drop.z-1.8,'scope',0,3); }
}
function placeCar(c,e){ const fx=-Math.sin(e.ry)*1.5, fz=-Math.cos(e.ry)*1.5;
  c.m.position.set(e.x,H(e.x,e.z),e.z); c.m.rotation.set(Math.atan2(H(e.x+fx,e.z+fz)-H(e.x-fx,e.z-fz),3),e.ry,0); }
function fall(e,dt,dx,dz){
  e.chuting=e.y-H(e.x,e.z)<45; e.y-=(e.chuting?9:35)*dt;
  e.x=Math.max(-HALF,Math.min(HALF,e.x+dx*dt)); e.z=Math.max(-HALF,Math.min(HALF,e.z+dz*dt));
  if(e.y<=H(e.x,e.z)){ e.y=H(e.x,e.z); e.air=e.chuting=false; if(hits(e.x,e.z,.5)){ for(let r=1;r<20;r++){ if(!hits(e.x+r,e.z+r,.5)){ e.x+=r; e.z+=r; break; } } } }
}
function updateMe(dt){
  const f=(keys.KeyW?1:0)-(keys.KeyS?1:0), s=(keys.KeyD?1:0)-(keys.KeyA?1:0);
  const dx=-Math.sin(yaw)*f+Math.cos(yaw)*s, dz=-Math.cos(yaw)*f-Math.sin(yaw)*s;
  if(me.air){
    if(me.onPlane!==false && time<19){ me.x=plane.position.x; me.z=plane.position.z; me.y=120; }
    else { me.onPlane=false; fall(me,dt,dx*25,dz*25); me.ry=yaw; }
    return;
  }
  if(me.car>=0){
    speed+=f*18*dt; speed*=1-dt*.6; speed=Math.max(-10,Math.min(30,speed));
    me.ry-=s*1.8*dt*Math.max(-1,Math.min(1,speed/8));
    if(!move(me,-Math.sin(me.ry)*speed*dt,-Math.cos(me.ry)*speed*dt,1.6)) { if(Math.abs(speed)>5) SFX.play('crash',[me.x,me.y,me.z]); speed*=-.3; }
    me.y=H(me.x,me.z); const c=cars[me.car]; placeCar(c,me);
    if(ramT<=0 && Math.abs(speed)>8) for(const e of Object.values(ents)) if(e!==me&&e.alive&&!e.air&&Math.hypot(e.x-me.x,e.z-me.z)<2.5){ hit(e.id,Math.abs(speed)*2.5,myId); ramT=1; }
    return;
  }
  me.ry=yaw;
  if(stamina<=0) tired=true; if(stamina>25) tired=false;
  const run=keys.ShiftLeft&&(f||s)&&!tired&&!me.cr&&!me.pr&&!scope&&!using;
  stamina=Math.max(0,Math.min(100,stamina+(run?-18:inv.boost>0?24:12)*dt));
  const v=(me.pr?1.3:using?3:me.cr||scope?3:run?10:tired?4:6.5)*(inv.boost>0?1.2:1), n=Math.hypot(dx,dz)||1;
  move(me,dx/n*v*dt,dz/n*v*dt,.5);
  vy-=20*dt; me.y+=vy*dt; const gy=H(me.x,me.z); if(me.y<=gy||(vy<0&&me.y-gy<.4)){ me.y=gy; vy=0; }
  if(using && (using.t-=dt)<=0){
    if(using.k==='med'){ inv.med--; me.hp=Math.min(100,me.hp+75); } else { inv.drink--; inv.boost=30; }
    using=null; SFX.play('heal');
  }
  if(firing){ shoot(); const w=inv.guns[inv.cur]; if(!auto||(w&&w.g!==1&&w.g!==2)) firing=false; }
}
function updateBot(b,dt){
  const e=b.e; if(!e.alive) return;
  if(e.air){
    if(time<b.jump){ e.x=plane.position.x; e.z=plane.position.z; return; }
    const dx=b.tx-e.x, dz=b.tz-e.z, n=Math.hypot(dx,dz)||1; fall(e,dt,dx/n*20,dz/n*20); return;
  }
  b.cool-=dt;
  e.y=H(e.x,e.z); const eye=V(e.x,e.y+1.8,e.z); let target=null, best=60;
  for(const o of Object.values(ents)){ const d=Math.hypot(o.x-e.x,o.z-e.z); if(o!==e&&o.alive&&!o.air&&d<best &&!(o.pr&&d>30)){ best=d; target=o; } }
  if(target){
    const aimY=target.pr?.5:1.3, dir=V(target.x,target.y+aimY,target.z).sub(eye).normalize();
    if(!blind(eye,V(target.x,target.y+aimY,target.z))&&cast(eye,dir,best+1,e).who===target){
      e.ry=Math.atan2(-dir.x,-dir.z);
      const side=Math.sin(time*1.7+b.jump)*3*dt; move(e,Math.cos(e.ry)*side,-Math.sin(e.ry)*side,.5);
      if(b.cool<=0){
        b.cool=.8+Math.random();
        const ok=Math.random()<.6-best/150, end=V(target.x+(ok?0:2),target.y+aimY,target.z);
        emit({t:'shot',a:eye.toArray(),b:end.toArray(),g:e.g,id:e.id});
        if(ok) hit(target.id,[11,9,13,18,24][e.g]??10,e.id);
      }
      return;
    }
  }
  const n=Z.n, zr=Math.min(n.r,300);
  if(Math.hypot(b.tx-e.x,b.tz-e.z)<3 || Math.hypot(b.tx-n.x,b.tz-n.z)>zr){ b.tx=n.x+(Math.random()-.5)*zr; b.tz=n.z+(Math.random()-.5)*zr; }
  const a=Math.atan2(-(b.tx-e.x),-(b.tz-e.z)); e.ry=a;
  if(!move(e,-Math.sin(a)*5*dt,-Math.cos(a)*5*dt,.5)){ b.tx=e.x+(Math.random()-.5)*30; b.tz=e.z+(Math.random()-.5)*30; }
}
const zone=new THREE.Mesh(new THREE.CylinderGeometry(1,1,200,48,1,true),new THREE.MeshBasicMaterial({color:0x3355ff,transparent:true,opacity:.25,side:THREE.DoubleSide,depthWrite:false}));
scene.add(zone);
const state=e=>({x:e.x,y:e.y,z:e.z,ry:e.ry,hp:e.hp,air:e.air,chuting:e.chuting,car:e.car,cr:e.cr,pr:e.pr,g:e.g});
let last=performance.now();
function step(){
  const now=performance.now(), dt=Math.min(.05,(now-last)/1000); last=now;
  if(!started) return;
  time+=dt; cool-=dt; ramT-=dt;
  const fa=hash(1)*6.28, fd=-380+time*40; plane.position.set(Math.cos(fa)*fd,120,Math.sin(fa)*fd); plane.rotation.y=-fa-Math.PI/2; plane.visible=time<19;
  Z=zoneAt(time); zone.position.set(Z.x,0,Z.z); zone.scale.set(Z.r,1,Z.r); updateRed(); updateDrop(dt);
  if(reloading>0){ reloading-=dt; if(reloading<=0){ reloading=0; const w=inv.guns[inv.cur]; if(w){ const n=Math.min(w.res,GUNS[w.g][3]-w.mag); w.mag+=n; w.res-=n; } } }
  if(me.alive){
    me.g=inv.guns[inv.cur]?.g??-1;
    updateMe(dt);
    if(inv.boost>0){ inv.boost-=dt; me.hp=Math.min(100,me.hp+1.5*dt); }
  }
  if(isHost) bots.forEach(b=>updateBot(b,dt));
  for(const e of Object.values(ents)){
    const mine=e===me||(isHost&&e.id[0]==='b');
    if(mine&&e.alive&&!e.air&&outZone(e)){ e.hp-=Z.dmg*dt; if(e.hp<=0) emit({t:'dead',id:e.id}); }
    animate(e,dt); e.m.position.set(e.x,e.y+(e.pr?.25:0),e.z); e.m.rotation.y=e.ry; e.chute.visible=e.chuting;
    e.m.visible=e.car<0 && !(e.air&&e.y>=119) && !(e===me&&e.alive&&(fps||scope)&&!e.air);
  }
  if((netT-=dt)<=0){ netT=.07; send({t:'s',id:myId,s:state(me)}); if(isHost) bots.forEach(b=>b.e.alive&&send({t:'s',id:b.e.id,s:state(b.e)})); }
  for(let i=tracers.length-1;i>=0;i--) if((tracers[i].t-=dt)<=0){ scene.remove(tracers[i].l); tracers[i].l.geometry.dispose(); tracers.splice(i,1); }
  for(const l of loot) if(!l.taken){ l.m.rotation.y+=dt*1.5; l.m.position.y=l.y+Math.sin(time*3+l.x)*.12; }
  zone.material.opacity=.22+Math.sin(time*2)*.06;
  updateNades(dt); FX.update(dt); clouds.forEach(c=>{ c.position.x+=dt*2; if(c.position.x>500) c.position.x=-500; });
  sun.target.position.set(me.x,me.y,me.z); sun.position.set(me.x+50,me.y+80,me.z+30);
  if(me.alive&&me.hp<30&&(beatT-=dt)<0){ beatT=.9; SFX.play('beat'); }
  drawCamera(dt); sounds(dt); drawHud(); FX.compass(yaw); FX.minimap(me,yaw,Z,houses,bigMap,red,drop,TOWNS);
}
function drawCamera(dt){
  const gun=me.alive&&!me.air&&me.car<0?me.g:-1, aim=scope&&gun>=0&&!reloading;
  ads+=((aim?1:0)-ads)*Math.min(1,dt*12); kick*=Math.exp(-dt*12); flash=Math.max(0,flash-dt);
  const mg=inv.guns[inv.cur]?.scope||(gun===4?4:0), sniper=mg>=4&&ads>.85, zoom=75-ads*(75-(mg?80/mg:gun===2?42:55));
  cam.fov=zoom+(keys.ShiftLeft&&!tired&&!aim&&(keys.KeyW||keys.KeyA||keys.KeyD)?7:0); cam.updateProjectionMatrix(); cam.rotation.set(pitch,yaw,0);
  const first=(fps||aim)&&!me.air&&me.car<0;
  const eye=eyeH(me), head=V(me.x,me.y+eye,me.z);
  const moving=keys.KeyW||keys.KeyS||keys.KeyA||keys.KeyD; if(moving) bob+=dt*(keys.ShiftLeft&&!tired?15:9);
  const b=moving?Math.sin(bob)*(1-ads):0;
  if(first){ cam.position.copy(head); cam.position.y+=b*.05; }
  else {
    const off=V(.9,.6,me.air?16:me.car>=0?11:5).applyEuler(cam.rotation), len=off.length(), dir=off.normalize();
    const ray=new THREE.Ray(head,dir), p=V(); let d=len;
    for(const s of solids) if(ray.intersectBox(s,p)) d=Math.min(d,p.distanceTo(head)-.3);
    cam.position.copy(head).addScaledVector(dir,Math.max(.1,d)); cam.position.y=Math.max(cam.position.y,H(cam.position.x,cam.position.z)+.4);
  }
  shake*=Math.exp(-dt*5); cam.position.x+=(Math.random()-.5)*shake*.5; cam.position.y+=(Math.random()-.5)*shake*.5;
  if(viewG!==gun){ viewG=gun; view.clear(); if(gun>=0){ const g=gunModel(gun); box(.11,.11,.5,0xe0ac7e,.03,-.24,.35,g); box(.1,.1,.45,0xe0ac7e,-.12,-.16,-.1,g).rotation.y=-.45; view.add(g); view.position.y=-.8; } }
  view.visible=first&&gun>=0&&!sniper;
  if(gun>=0){
    const u=view.children[0].userData, rl=reloading>0?Math.sin(reloading/1.8*Math.PI):0, k=Math.min(1,dt*18);
    const tx=.25*(1-ads)+b*.015, ty=-.25*(1-ads)-u.sight*ads+Math.abs(b)*.02-rl*.35, tz=-.55+kick*.12;
    view.position.x+=(tx-view.position.x)*k; view.position.y+=(ty-view.position.y)*k; view.position.z=tz;
    view.rotation.set(kick*.12-rl*.6,0,rl*.5);
    muzzle.position.set(view.position.x,view.position.y+.03,tz-u.len*.9);
  }
  muzzle.visible=view.visible&&kick>.6;
  $('scope').hidden=!sniper; $('cross').hidden=ads>.5;
  $('hurt').style.opacity=flash*1.6; sky.position.copy(cam.position); hitT-=dt; $('dir').style.opacity=Math.max(0,hitT); $('dir').style.rotate=(yaw-hitDir)+'rad'; $('hp').style.width=Math.max(0,me.hp)+'%'; $('st').style.width=stamina+'%'; $('bo').style.width=Math.max(0,inv.boost)/.3+'%'; $('hp').style.background=me.hp<30?'#e63946':'#eee';
}
function sounds(dt){
  SFX.listen(cam.position,cam.getWorldDirection(V()));
  cars.forEach((c,i)=>{ const p=c.m.position, v=Math.hypot(p.x-c.px,p.z-c.pz)/Math.max(dt,.001); c.px=p.x; c.pz=p.z;
    const fwd=c===cars[me.car]?Math.sign(speed):1; c.wheels.forEach(w=>w.rotation.x-=fwd*Math.min(v,30)*dt/.58);
    SFX.loop('car'+i,'car',c.driver?.07:0,45+Math.min(v,30)*4,[p.x,p.y+1,p.z]); });
  SFX.loop('plane','plane',plane.visible?.16:0,75,plane.position.toArray());
  SFX.loop('wind','wind',me.alive&&me.air&&me.onPlane===false?(me.chuting?.12:.45):0,0);
  if((birdT-=dt)<0){ birdT=4+Math.random()*8; SFX.play('bird',[me.x+Math.random()*60-30,me.y+8,me.z+Math.random()*60-30]); }
  const outside=me.alive&&!me.air&&outZone(me); if(outside&&!wasOut) SFX.play('zone'); wasOut=outside;
}
function drawHud(){
  const alive=Object.values(ents).filter(e=>e.alive);
  $('top').textContent=`${alive.length} HAYATTA  |  ${kills} LEŞ`;
  $('zinfo').textContent=`${outZone(me)?'⚠ MAVİ BÖLGEDESİN · ':''}Aşama ${Z.phase}: ${Z.shrink?'daralıyor':'daralmaya'} ${Math.ceil(Z.left)} sn`;
  const w=inv.guns[inv.cur];
  $('bot').innerHTML=w?`<b style="font-size:40px">${w.mag}</b> / ${w.res}<br>${GUNS[w.g][0]} · ${auto&&(w.g===1||w.g===2)?'OTO':'TEKLİ'}`:'Silah yok';
  $('slots').innerHTML=inv.guns.map((g,i)=>`<p style="opacity:${i===inv.cur?1:.5}">${i+1} · ${g?GUNS[g.g][0]+(g.scope?' ['+g.scope+'x]':''):'—'}</p>`).join('')+`Kask ${inv.helm} · Yelek ${inv.vest}<br>[H] ✚${inv.med} · [J] ⚡${inv.drink} · [G] 💣${inv.nade} · [Q] 💨${inv.smoke}`;
  let t='';
  if(tired) t='Yoruldun, biraz dinlen'; if(me.air) t=me.onPlane!==false?'F: uçaktan atla':'WASD ile süzül';
  else if(using) t='Kullanılıyor… '+using.t.toFixed(1);
  else if(reloading>0&&w) t='Şarjör değişiyor…';
  else if(loot.some(usable)){ const l=loot.find(usable); t='E: al — '+(l.type==='gun'?GUNS[l.g][0]:{med:'Sağlık kiti',drink:'Enerji',vest:'Yelek Sv.'+l.lv,helm:'Kask Sv.'+l.lv,ammo:'Mermi',scope:'Dürbün '+[0,2,4,8][l.lv]+'x'}[l.type]); }
  else if(me.car<0&&cars.some(c=>!c.driver&&Math.hypot(c.m.position.x-me.x,c.m.position.z-me.z)<4)) t='E: arabaya bin';
  if(!document.pointerLockElement&&me.alive) t='Oynamak için ekrana tıkla';
  if(!over && (!me.alive || (alive.length===1&&Object.keys(ents).length>1))){
    over=true; rank=me.alive?1:alive.length+1; endT=time|0; SFX.play(me.alive?'win':'lose'); document.exitPointerLock(); $('again').hidden=false;
  }
  if(over) t=`${me.alive?'KAZANDIN!':'ELENDİN'} — #${rank} / ${Object.keys(ents).length} · ${kills} leş · ${dealt|0} hasar · ${endT/60|0} dk ${endT%60} sn`;
  $('msg').textContent=t;
}
renderer.setAnimationLoop(()=>{ step(); renderer.render(scene,cam); });
// sekme arka plandayken oda sahibinin botları ve ağı durmasın
setInterval(()=>{ if(document.hidden) step(); },50);
