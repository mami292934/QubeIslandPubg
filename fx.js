// Parçacıklar, mini harita, leş akışı, isabet göstergesi
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
const el=(tag,css)=>{ const e=document.createElement(tag); e.style.cssText=css; document.getElementById('hud').append(e); return e; };
const map=el('canvas','position:absolute;right:12px;top:12px;width:180px;height:180px;border:4px solid #000;background:#2a7ab8');
map.width=map.height=180; const g=map.getContext('2d');
const feedBox=el('div','right:12px;top:204px;text-align:right;font-size:16px');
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
export function minimap(me,yaw,zr,houses,H){
  const s=180/800, X=v=>90+v*s;
  g.clearRect(0,0,180,180); g.fillStyle='#4f8a3c'; g.fillRect(0,0,180,180);
  g.fillStyle='#ddd'; houses.forEach(h=>g.fillRect(X(h[0])-2,X(h[1])-2,4,4));
  g.strokeStyle='#35f'; g.lineWidth=3; g.beginPath(); g.arc(90,90,zr*s,0,7); g.stroke();
  g.save(); g.translate(X(me.x),X(me.z)); g.rotate(-yaw); g.fillStyle='#ffd21f';
  g.beginPath(); g.moveTo(0,-8); g.lineTo(5,6); g.lineTo(-5,6); g.fill(); g.restore();
}
