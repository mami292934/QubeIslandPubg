import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
const $ = id => document.getElementById(id);
const V = (x=0,y=0,z=0) => new THREE.Vector3(x,y,z);
const HALF = 400;
const GUNS = [ // ad, hasar, atış arası, şarjör, sapma, saçma, menzil, renk
  ['Tabanca',22,.35,12,.015,1,90,0x555555],['SMG',16,.09,30,.035,1,80,0x2d6cdf],
  ['Tüfek',30,.13,30,.018,1,200,0x6b4a2b],['Pompalı',12,.9,6,.07,8,35,0xb03a2e],
  ['Keskin Nişancı',85,1.5,5,.001,1,500,0x2e5e3a]];

let isHost=true, peer, conns=[], hostConn, myId='p0', names={p0:'Sen'}, started=false;
const myName = () => $('name').value.trim() || 'Oyuncu';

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
$('again').onclick = () => location.reload();
function begin(){
  const n=Math.max(0,Math.min(30,+$('bots').value||0));
  const m={t:'start',seed:Math.random()*1e9|0,names,bots:n};
  send(m); onMsg(m);
}

/* ---------- sahne ---------- */
const renderer=new THREE.WebGLRenderer(); renderer.setPixelRatio(.6);
document.body.prepend(renderer.domElement);
const scene=new THREE.Scene(); scene.background=new THREE.Color(0x7ec4e8); scene.fog=new THREE.Fog(0x7ec4e8,150,450);
const cam=new THREE.PerspectiveCamera(75,1,.1,900); cam.rotation.order='YXZ';
const resize=()=>{ renderer.setSize(innerWidth,innerHeight); cam.aspect=innerWidth/innerHeight; cam.updateProjectionMatrix(); };
addEventListener('resize',resize); resize();
scene.add(new THREE.HemisphereLight(0xffffff,0x556644,2.2));
const geo=new THREE.BoxGeometry(1,1,1), mats={};
const mat=c=>mats[c]||(mats[c]=new THREE.MeshLambertMaterial({color:c}));
function box(w,h,d,c,x,y,z,parent=scene){ const m=new THREE.Mesh(geo,mat(c)); m.scale.set(w,h,d); m.position.set(x,y,z); parent.add(m); return m; }

/* ---------- dünya ---------- */
let rnd; const R=(a,b)=>a+rnd()*(b-a);
const walls=[], solids=[], loot=[], cars=[];
function solid(w,h,d,c,x,y,z,block=true){
  box(w,h,d,c,x,y,z);
  solids.push(new THREE.Box3(V(x-w/2,y-h/2,z-d/2),V(x+w/2,y+h/2,z+d/2)));
  if(block) walls.push([x-w/2,x+w/2,z-d/2,z+d/2]);
}
function addLoot(x,z){
  const r=rnd(), type=r<.45?'gun':r<.6?'med':r<.73?'drink':r<.83?'vest':'ammo', g=rnd()*5|0;
  const color={med:0xffffff,drink:0xffd21f,vest:0x39475c,ammo:0x7a8b3a}[type]??GUNS[g][7];
  const m=type==='gun'?box(1.1,.25,.25,color,x,.5,z):box(.5,.5,.5,color,x,.4,z);
  if(type==='med') box(.55,.15,.55,0xd62828,0,0,0,m).scale.set(1.1,.3,1.1);
  loot.push({type,g,x,z,m});
}
function buildWorld(seed){
  let s=seed; rnd=()=>(s=(s*16807)%2147483647)/2147483647; s=s%2147483646+1;
  const cv=document.createElement('canvas'); cv.width=cv.height=32; const cx=cv.getContext('2d');
  for(let i=0;i<1024;i++){ cx.fillStyle=`hsl(${95+Math.random()*15},45%,${32+Math.random()*12}%)`; cx.fillRect(i%32,i/32|0,1,1); }
  const tex=new THREE.CanvasTexture(cv); tex.magFilter=THREE.NearestFilter; tex.wrapS=tex.wrapT=THREE.RepeatWrapping; tex.repeat.set(50,50); tex.colorSpace=THREE.SRGBColorSpace;
  const g=new THREE.Mesh(new THREE.PlaneGeometry(HALF*2,HALF*2),new THREE.MeshLambertMaterial({map:tex})); g.rotation.x=-Math.PI/2; scene.add(g);
  const sea=new THREE.Mesh(new THREE.PlaneGeometry(2000,2000),mat(0x2a7ab8)); sea.rotation.x=-Math.PI/2; sea.position.y=-.5; scene.add(sea);
  const spots=[];
  const free=(x,z,r)=>spots.every(p=>Math.hypot(p[0]-x,p[1]-z)>r+p[2]);
  for(let i=0;i<400 && spots.length<70;i++){
    const x=R(-360,360), z=R(-360,360); if(!free(x,z,11)) continue; spots.push([x,z,11]);
    const c=[0xc9a26b,0x9b9b9b,0xb5563c,0xe0d6c2][rnd()*4|0];
    solid(12,4,.6,c,x,2,z-5); solid(.6,4,10,c,x-6,2,z); solid(.6,4,10,c,x+6,2,z);
    solid(4.5,4,.6,c,x-3.75,2,z+5); solid(4.5,4,.6,c,x+3.75,2,z+5);
    solid(13,.5,11,0x6e3b2a,x,4.25,z,false);
    for(let k=0;k<3;k++) addLoot(x-4+k*4,z+R(-3,2));
  }
  for(let i=0;i<500;i++){
    const x=R(-390,390), z=R(-390,390); if(!free(x,z,2)) continue;
    solid(1,4,1,0x6b4a2b,x,2,z); box(4,3,4,0x2f7d32,x,5,z); box(2,1.5,2,0x3a9a3e,x,7,z);
  }
  for(let i=0;i<300 && cars.length<25;i++){
    const x=R(-350,350), z=R(-350,350); if(!free(x,z,4)) continue;
    const m=new THREE.Group(), c=[0xd62828,0x1d4ed8,0xf2b632,0x222222][rnd()*4|0];
    box(2.4,.8,4.4,c,0,1,0,m); box(2.2,.9,2,0x9fd3e8,0,1.85,.3,m);
    for(const a of [-1.2,1.2]) for(const b of [-1.5,1.5]) box(.5,1,1,0x111111,a,.5,b,m);
    m.position.set(x,0,z); m.rotation.y=R(0,6.28); scene.add(m); cars.push({m,driver:null});
  }
}
const hits=(x,z,r)=>Math.abs(x)>HALF||Math.abs(z)>HALF||walls.some(w=>x>w[0]-r&&x<w[1]+r&&z>w[2]-r&&z<w[3]+r);
function move(p,dx,dz,r){ let ok=true; if(!hits(p.x+dx,p.z,r)) p.x+=dx; else ok=false; if(!hits(p.x,p.z+dz,r)) p.z+=dz; else ok=false; return ok; }

/* ---------- oyuncular ---------- */
const ents={}; let me, bots=[];
function makeEnt(id,name,color){
  const m=new THREE.Group();
  box(.8,.9,.45,color,0,1.15,0,m); box(.6,.6,.6,0xe0ac7e,0,1.9,0,m); box(.62,.2,.62,0x3b2a1a,0,2.25,0,m);
  box(.3,.7,.35,0x2b2b40,-.2,.35,0,m); box(.3,.7,.35,0x2b2b40,.2,.35,0,m); box(.15,.15,1,0x222222,.5,1.2,-.4,m);
  const chute=box(4,.3,3,0xf2b632,0,5,0,m); chute.visible=false;
  scene.add(m);
  return ents[id]={id,name,m,chute,x:0,y:120,z:0,ry:0,hp:100,alive:true,air:true,chuting:false,car:-1};
}
let plane, time=0, kills=0, over=false;
const inv={guns:[null,null],cur:0,med:0,drink:0,vest:0,boost:0,heal:0};
function start(m){
  started=true; names=m.names; buildWorld(m.seed);
  for(const id in names) makeEnt(id,names[id],id===myId?0x2a9d8f:0xc0392b);
  for(let i=0;i<m.bots;i++){
    const e=makeEnt('b'+i,'Bot '+(i+1),0x8e5bb5);
    bots.push({e,jump:R(1,18),tx:R(-300,300),tz:R(-300,300),cool:2});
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
  if(m.t==='s' && e){ Object.assign(e,m.s); if(m.s.car>=0){ const c=cars[m.s.car]; c.m.position.set(e.x,0,e.z); c.m.rotation.y=e.ry; } }
  if(m.t==='car') cars[m.i].driver=m.d;
  if(m.t==='hit') applyHit(m.to,m.d,m.from);
  if(m.t==='loot') takeLoot(m.i);
  if(m.t==='shot') tracer(V(...m.a),V(...m.b));
  if(m.t==='dead' && e && e.alive){ e.alive=false; e.hp=0; if(m.by===myId) kills++; cars.forEach(c=>{ if(c.driver===m.id) c.driver=null; }); }
}
function emit(m){ onMsg(m); send(m); }
function applyHit(to,d,from){
  const e=ents[to]; if(!e||!e.alive||e.air) return;
  if(!(to===myId || (isHost && to[0]==='b'))) return;
  if(to===myId && inv.vest) d*=.65;
  e.hp-=d; if(e.hp<=0) emit({t:'dead',id:to,by:from});
}
const hit=(to,d,from)=>emit({t:'hit',to,d,from});
function takeLoot(i){ const l=loot[i]; l.taken=true; l.m.visible=false; }

/* ---------- ateş ---------- */
const tracers=[];
function tracer(a,b){ const l=new THREE.Line(new THREE.BufferGeometry().setFromPoints([a,b]),new THREE.LineBasicMaterial({color:0xfff2a0})); scene.add(l); tracers.push({l,t:.07}); }
function cast(o,dir,max,self){
  const ray=new THREE.Ray(o,dir), p=V(); let dist=max, who=null;
  for(const b of solids) if(ray.intersectBox(b,p)) dist=Math.min(dist,p.distanceTo(o));
  for(const e of Object.values(ents)){
    if(e===self||!e.alive||e.air) continue;
    const b=new THREE.Box3(V(e.x-.6,e.y,e.z-.6),V(e.x+.6,e.y+2.3,e.z+.6));
    if(ray.intersectBox(b,p) && p.distanceTo(o)<dist){ dist=p.distanceTo(o); who=e; }
  }
  return {dist,who,end:ray.at(dist,V())};
}
let cool=0, reloading=0, using=null;
function shoot(){
  const w=inv.guns[inv.cur];
  if(!w||cool>0||reloading>0||me.air||me.car>=0) return;
  if(!w.mag) return reload();
  const [,dmg,rate,,spread,pellets,range]=GUNS[w.g]; cool=rate; w.mag--; using=null;
  const aim=cast(cam.position,cam.getWorldDirection(V()),600,me).end;
  const from=V(me.x,me.y+1.5,me.z), total={};
  for(let i=0;i<pellets;i++){
    const dir=aim.clone().sub(from).normalize(); const j=()=>(Math.random()-.5)*2*spread;
    dir.add(V(j(),j(),j())).normalize();
    const r=cast(from,dir,range,me);
    if(r.who) total[r.who.id]=(total[r.who.id]||0)+dmg;
    emit({t:'shot',a:from.toArray(),b:r.end.toArray()});
  }
  for(const id in total) hit(id,total[id],myId);
}
function reload(){ const w=inv.guns[inv.cur]; if(w&&w.res&&w.mag<GUNS[w.g][3]&&!reloading) reloading=1.8; }

/* ---------- girdi ---------- */
const keys={}; let yaw=0, pitch=0, firing=false, scope=false, fps=false;
addEventListener('mousemove',e=>{ if(!document.pointerLockElement) return; const s=scope?.0008:.0024; yaw-=e.movementX*s; pitch=Math.max(-1.45,Math.min(1.45,pitch-e.movementY*s)); });
renderer.domElement.addEventListener('mousedown',e=>{ if(!document.pointerLockElement) return renderer.domElement.requestPointerLock(); if(e.button===0) firing=true; if(e.button===2) scope=true; });
addEventListener('mouseup',e=>{ if(e.button===0) firing=false; if(e.button===2) scope=false; });
addEventListener('contextmenu',e=>e.preventDefault());
addEventListener('keyup',e=>keys[e.code]=false);
addEventListener('keydown',e=>{
  keys[e.code]=true;
  if(!started||!me.alive||e.repeat) return;
  const k=e.code;
  if(k==='KeyF' && me.air && plane.visible && me.onPlane!==false) me.onPlane=false;
  if(k==='Digit1'||k==='Digit2'){ inv.cur=k==='Digit1'?0:1; reloading=0; }
  if(k==='KeyR') reload();
  if(k==='KeyV') fps=!fps;
  if(k==='KeyH' && inv.med && me.hp<100) using={k:'med',t:4};
  if(k==='KeyJ' && inv.drink) using={k:'drink',t:2.5};
  if(k==='KeyE') interact();
});
function interact(){
  if(me.air) return;
  if(me.car>=0){ emit({t:'car',i:me.car,d:null}); me.x+=Math.cos(me.ry)*2.5; me.z-=Math.sin(me.ry)*2.5; if(hits(me.x,me.z,.5)){ me.x-=Math.cos(me.ry)*2.5; me.z+=Math.sin(me.ry)*2.5; } me.car=-1; speed=0; return; }
  const i=loot.findIndex(l=>!l.taken && Math.hypot(l.x-me.x,l.z-me.z)<2.5);
  if(i>=0){
    const l=loot[i];
    if(l.type==='gun'){ let s=inv.guns.indexOf(null); if(s<0) s=inv.cur; inv.guns[s]={g:l.g,mag:GUNS[l.g][3],res:GUNS[l.g][3]*3}; inv.cur=s; reloading=0; }
    else if(l.type==='ammo') inv.guns.forEach(w=>w&&(w.res+=GUNS[w.g][3]*2));
    else if(l.type==='vest') inv.vest=1; else inv[l.type]++;
    return emit({t:'loot',i});
  }
  const c=cars.findIndex(c=>!c.driver && c.m.position.distanceTo(V(me.x,0,me.z))<4);
  if(c>=0){ emit({t:'car',i:c,d:myId}); me.car=c; me.x=cars[c].m.position.x; me.z=cars[c].m.position.z; me.ry=cars[c].m.rotation.y; }
}

/* ---------- güncelleme ---------- */
let speed=0, netT=0, ramT=0;
const zoneR=()=>{ const t=Math.max(0,time-60); return Math.max(15,560-t*1.4); };
function fall(e,dt,dx,dz){
  e.chuting=e.y<45; e.y-=(e.chuting?9:35)*dt;
  e.x=Math.max(-HALF,Math.min(HALF,e.x+dx*dt)); e.z=Math.max(-HALF,Math.min(HALF,e.z+dz*dt));
  if(e.y<=0){ e.y=0; e.air=e.chuting=false; if(hits(e.x,e.z,.5)){ for(let r=1;r<20;r++){ if(!hits(e.x+r,e.z+r,.5)){ e.x+=r; e.z+=r; break; } } } }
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
    if(!move(me,-Math.sin(me.ry)*speed*dt,-Math.cos(me.ry)*speed*dt,1.6)) speed*=-.3;
    const c=cars[me.car].m; c.position.set(me.x,0,me.z); c.rotation.y=me.ry;
    if(ramT<=0 && Math.abs(speed)>8) for(const e of Object.values(ents)) if(e!==me&&e.alive&&!e.air&&Math.hypot(e.x-me.x,e.z-me.z)<2.5){ hit(e.id,Math.abs(speed)*2.5,myId); ramT=1; }
    return;
  }
  me.ry=yaw;
  const v=(using?3:keys.ShiftLeft?10:6.5)*(inv.boost>0?1.2:1), n=Math.hypot(dx,dz)||1;
  move(me,dx/n*v*dt,dz/n*v*dt,.5);
  if(using && (using.t-=dt)<=0){
    if(using.k==='med'){ inv.med--; me.hp=Math.min(100,me.hp+75); } else { inv.drink--; inv.boost=30; }
    using=null;
  }
  if(firing) shoot();
}
function updateBot(b,dt){
  const e=b.e; if(!e.alive) return;
  if(e.air){
    if(time<b.jump){ e.x=plane.position.x; e.z=plane.position.z; return; }
    const dx=b.tx-e.x, dz=b.tz-e.z, n=Math.hypot(dx,dz)||1; fall(e,dt,dx/n*20,dz/n*20); return;
  }
  b.cool-=dt;
  const eye=V(e.x,1.5,e.z); let target=null, best=60;
  for(const o of Object.values(ents)){ const d=Math.hypot(o.x-e.x,o.z-e.z); if(o!==e&&o.alive&&!o.air&&d<best){ best=d; target=o; } }
  if(target){
    const dir=V(target.x,target.y+1.3,target.z).sub(eye).normalize();
    if(cast(eye,dir,best+1,e).who===target){
      e.ry=Math.atan2(-dir.x,-dir.z);
      if(b.cool<=0){
        b.cool=.8+Math.random();
        const ok=Math.random()<.6-best/150, end=V(target.x+(ok?0:2),target.y+1.3,target.z);
        emit({t:'shot',a:eye.toArray(),b:end.toArray()});
        if(ok) hit(target.id,12,e.id);
      }
      return;
    }
  }
  const zr=zoneR()*.7;
  if(Math.hypot(b.tx-e.x,b.tz-e.z)<3 || Math.hypot(b.tx,b.tz)>zr){ b.tx=(Math.random()-.5)*zr; b.tz=(Math.random()-.5)*zr; }
  const a=Math.atan2(-(b.tx-e.x),-(b.tz-e.z)); e.ry=a;
  if(!move(e,-Math.sin(a)*5*dt,-Math.cos(a)*5*dt,.5)){ b.tx=e.x+(Math.random()-.5)*30; b.tz=e.z+(Math.random()-.5)*30; }
}
const zone=new THREE.Mesh(new THREE.CylinderGeometry(1,1,200,48,1,true),new THREE.MeshBasicMaterial({color:0x3355ff,transparent:true,opacity:.25,side:THREE.DoubleSide,depthWrite:false}));
scene.add(zone);
const state=e=>({x:e.x,y:e.y,z:e.z,ry:e.ry,hp:e.hp,air:e.air,chuting:e.chuting,car:e.car});
let last=performance.now();
function step(){
  const now=performance.now(), dt=Math.min(.05,(now-last)/1000); last=now;
  if(!started) return;
  time+=dt; cool-=dt; ramT-=dt;
  plane.position.set(-380+time*40,120,0); plane.visible=time<19;
  const zr=zoneR(); zone.scale.set(zr,1,zr);
  if(reloading>0){ reloading-=dt; if(reloading<=0){ reloading=0; const w=inv.guns[inv.cur]; if(w){ const n=Math.min(w.res,GUNS[w.g][3]-w.mag); w.mag+=n; w.res-=n; } } }
  if(me.alive){
    updateMe(dt);
    if(inv.boost>0){ inv.boost-=dt; me.hp=Math.min(100,me.hp+1.5*dt); }
  }
  if(isHost) bots.forEach(b=>updateBot(b,dt));
  for(const e of Object.values(ents)){
    const mine=e===me||(isHost&&e.id[0]==='b');
    if(mine&&e.alive&&!e.air&&Math.hypot(e.x,e.z)>zr){ e.hp-=(2+time/60)*dt; if(e.hp<=0) emit({t:'dead',id:e.id}); }
    e.m.position.set(e.x,e.y,e.z); e.m.rotation.y=e.ry; e.chute.visible=e.chuting;
    e.m.visible=e.alive && e.car<0 && !(e.air&&e.y>=119) && !(e===me&&(fps||scope)&&!e.air);
  }
  if((netT-=dt)<=0){ netT=.07; send({t:'s',id:myId,s:state(me)}); if(isHost) bots.forEach(b=>b.e.alive&&send({t:'s',id:b.e.id,s:state(b.e)})); }
  for(let i=tracers.length-1;i>=0;i--) if((tracers[i].t-=dt)<=0){ scene.remove(tracers[i].l); tracers[i].l.geometry.dispose(); tracers.splice(i,1); }
  drawCamera(); drawHud();
}
function drawCamera(){
  cam.rotation.set(pitch,yaw,0);
  const zoom=scope&&!me.air?(inv.guns[inv.cur]?.g===4?18:45):75;
  if(cam.fov!==zoom){ cam.fov=zoom; cam.updateProjectionMatrix(); }
  const head=V(me.x,me.y+2,me.z);
  if((fps||scope)&&!me.air&&me.car<0){ cam.position.copy(head); return; }
  const far=me.air?16:me.car>=0?11:5;
  const off=V(.9,.6,far).applyEuler(cam.rotation), len=off.length(), dir=off.normalize();
  const ray=new THREE.Ray(head,dir), p=V(); let d=len;
  for(const b of solids) if(ray.intersectBox(b,p)) d=Math.min(d,p.distanceTo(head)-.3);
  cam.position.copy(head).addScaledVector(dir,Math.max(.1,d));
}
function drawHud(){
  const alive=Object.values(ents).filter(e=>e.alive);
  $('top').textContent=`Hayatta: ${alive.length}  Leş: ${kills}  Alan: ${Math.hypot(me.x,me.z)>zoneR()?'DIŞARIDASIN, merkeze koş!':time<60?'daralmaya '+Math.ceil(60-time)+' sn':'daralıyor'}  Merkez: ${Math.hypot(me.x,me.z)|0} m`;
  const w=inv.guns[inv.cur];
  $('bot').innerHTML=`❤ ${Math.max(0,Math.ceil(me.hp))} ${inv.vest?'🛡':''} ${inv.boost>0?'⚡':''}<br>${inv.guns.map((g,i)=>(i===inv.cur?'▶':'')+(i+1)+': '+(g?`${GUNS[g.g][0]} ${g.mag}/${g.res}`:'boş')).join(' | ')}<br>Sağlık [H]: ${inv.med} | Enerji [J]: ${inv.drink}`;
  let t='';
  if(me.air) t=me.onPlane!==false?'F: uçaktan atla':'WASD ile süzül';
  else if(using) t='Kullanılıyor… '+using.t.toFixed(1);
  else if(reloading>0&&w) t='Şarjör değişiyor…';
  else if(loot.some(l=>!l.taken&&Math.hypot(l.x-me.x,l.z-me.z)<2.5)) t='E: al';
  else if(me.car<0&&cars.some(c=>!c.driver&&c.m.position.distanceTo(V(me.x,0,me.z))<4)) t='E: arabaya bin';
  if(!document.pointerLockElement&&me.alive) t='Oynamak için ekrana tıkla';
  if(!over && (!me.alive || (alive.length===1&&Object.keys(ents).length>1))){
    over=true; document.exitPointerLock(); $('again').hidden=false;
  }
  if(over) t=me.alive?'Kazandın! Adada son kalan sensin.':`Elendin. Sıralaman: ${alive.length+1}`;
  $('msg').textContent=t;
}
renderer.setAnimationLoop(()=>{ step(); renderer.render(scene,cam); });
// sekme arka plandayken oda sahibinin botları ve ağı durmasın
setInterval(()=>{ if(document.hidden) step(); },50);
