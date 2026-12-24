// Parçacıklar, mini harita, leş akışı, isabet göstergesi
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
const el=(tag,css)=>{ const e=document.createElement(tag); e.style.cssText=css; document.getElementById('hud').append(e); return e; };
const small='position:absolute;right:16px;bottom:16px;width:200px;height:200px;border:2px solid #fff9', large='position:absolute;left:50%;top:50%;translate:-50% -50%;width:82vmin;height:82vmin;border:2px solid #fff9';
const map=el('canvas',small); map.width=map.height=540; const g=map.getContext('2d'); let wasBig=false;
const cmp=el('canvas','position:absolute;left:50%;top:6px;translate:-50% 0;width:min(420px,50vw)'); cmp.width=420; cmp.height=42; const cg=cmp.getContext('2d');
export function compass(yaw){ const h=((-yaw*180/Math.PI)%360+360)%360; cg.clearRect(0,0,420,42); cg.textAlign='center'; cg.fillStyle='#fff'; cg.font='bold 16px sans-serif';
  for(let d=Math.ceil((h-69)/15)*15; d<=h+69; d+=15){ const px=210+(d-h)*3, a=(d+360)%360; cg.fillText(['K','KD','D','GD','G','GB','B','KB'][a/45]??a,px,18); cg.fillRect(px,23,1,6); }
  cg.fillText('▲',210,41); }
const feedBox=el('div','right:16px;top:52px;text-align:right;font-size:16px');
const mark=el('div','left:50%;top:50%;translate:-50% -50%;font-size:40px;opacity:0'); mark.textContent='✕';
let markT=0, parts, P=[], next=0; const o=new THREE.Object3D(), col=new THREE.Color(), N=300;
export function initParticles(scene){
  parts=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial(),N);
  o.scale.setScalar(0); o.updateMatrix(); for(let i=0;i<N;i++){ parts.setMatrixAt(i,o.matrix); parts.setColorAt(i,col.set(0xffffff)); }
  parts.frustumCulled=false; scene.add(parts);
}
export function burst(p,color,n=8,speed=4,size=.14){
  for(let i=0;i<n;i++){ const k=next++%N, r=()=>(Math.random()-.5)*speed;
    P[k]={x:p.x,y:p.y,z:p.z,vx:r(),vy:Math.random()*speed*.8,vz:r(),t:.4+Math.random()*.4,s:size};
    parts.setColorAt(k,col.set(color)); }
  parts.instanceColor.needsUpdate=true;
}
export function hitmark(head){ markT=.25; mark.style.color=head?'#ff3b30':'#fff'; }
export function feed(text){ const d=document.createElement('p'); d.style.margin='2px'; d.textContent=text; feedBox.append(d); setTimeout(()=>d.remove(),5000); }
export function update(dt){
  P.forEach((p,k)=>{ if(!p) return; p.t-=dt; p.vy-=14*dt; p.x+=p.vx*dt; p.y+=p.vy*dt; p.z+=p.vz*dt;
    o.position.set(p.x,p.y,p.z); o.scale.setScalar(p.t>0?p.s:0); o.updateMatrix(); parts.setMatrixAt(k,o.matrix); if(p.t<=0) P[k]=null; });
  parts.instanceMatrix.needsUpdate=true; markT-=dt; mark.style.opacity=markT>0?1:0;
}
export function minimap(me,yaw,Z,houses,big,red,drop,towns){
  if(big!==wasBig) map.style.cssText=(wasBig=big)?large:small;
  const s=180/800, X=v=>90+v*s;
  const ring=(c,color,fill)=>{ g.beginPath(); g.arc(X(c.x),X(c.z),c.r*s,0,7); if(fill){ g.fillStyle=color; g.fill(); } else { g.strokeStyle=color; g.lineWidth=1.5; g.stroke(); } };
  g.setTransform(3,0,0,3,0,0); g.fillStyle='#5d7f46'; g.fillRect(0,0,180,180);
  g.fillStyle='#ddd'; houses.forEach(h=>g.fillRect(X(h[0])-2,X(h[1])-2,4,4));
  if(red) ring(red,'#f335',true); ring(Z,'#3b7bff'); ring(Z.n,'#fff');
  if(Math.hypot(me.x-Z.n.x,me.z-Z.n.z)>Z.n.r){ g.strokeStyle='#fff8'; g.beginPath(); g.moveTo(X(me.x),X(me.z)); g.lineTo(X(Z.n.x),X(Z.n.z)); g.stroke(); }
  if(drop){ g.fillStyle='#e22'; g.fillRect(X(drop.x)-3,X(drop.z)-3,6,6); }
  if(big){ g.fillStyle='#fff'; g.font='bold 6px sans-serif'; g.textAlign='center'; towns.forEach(t=>g.fillText(t[0],X(t[1]),X(t[2])-10)); }
  g.save(); g.translate(X(me.x),X(me.z)); g.rotate(-yaw); g.fillStyle='#ffd21f';
  g.beginPath(); g.moveTo(0,-7); g.lineTo(4,5); g.lineTo(-4,5); g.fill(); g.restore();
}
