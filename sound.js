// Tüm sesler kodla üretilir; ses dosyası gerekmez.
let ctx, out, noiseBuf;
export function init(){
  if(!ctx){
    ctx=new AudioContext(); out=ctx.createDynamicsCompressor(); out.connect(ctx.destination);
    noiseBuf=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
    const d=noiseBuf.getChannelData(0); for(let i=0;i<d.length;i++) d[i]=Math.random()*2-1;
  }
  if(ctx.state!=='running') ctx.resume();
}
addEventListener('pointerdown',init); addEventListener('keydown',init);
function set(node,x,y,z){ if(node.positionX){ node.positionX.value=x; node.positionY.value=y; node.positionZ.value=z; } else node.setPosition(x,y,z); }
export function listen(p,f){
  if(!ctx) return; const l=ctx.listener; set(l,p.x,p.y,p.z); ear={x:p.x,y:p.y,z:p.z}; fwd={x:f.x,z:f.z};
  if(l.forwardX){ l.forwardX.value=f.x; l.forwardY.value=f.y; l.forwardZ.value=f.z; l.upY.value=1; } else l.setOrientation(f.x,f.y,f.z,0,1,0);
}
function panner(pos,ref){
  const p=ctx.createPanner(); p.panningModel='HRTF'; p.refDistance=ref; p.rolloffFactor=1; set(p,...pos); p.connect(out); return p;
}
function env(src,vol,dur,pos,ref,delay,cut){
  const t=ctx.currentTime+delay, g=ctx.createGain(); g.gain.setValueAtTime(vol,t); g.gain.exponentialRampToValueAtTime(.001,t+dur);
  let n=src; if(cut){ const f=ctx.createBiquadFilter(); f.frequency.value=cut; n.connect(f); n=f; }
  n.connect(g); g.connect(pos?panner(pos,ref):out); src.start(t); src.stop(t+dur);
}
function noise(vol,dur,cut,pos,ref=6,delay=0){ const s=ctx.createBufferSource(); s.buffer=noiseBuf; env(s,vol,dur,pos,ref,delay,cut); }
function tone(f0,f1,vol,dur,type='square',pos,delay=0,ref=6){
  const o=ctx.createOscillator(), t=ctx.currentTime+delay; o.type=type;
  o.frequency.setValueAtTime(f0,t); o.frequency.exponentialRampToValueAtTime(f1,t+dur); env(o,vol,dur,pos,ref,delay);
}
// Silah sesi: şok çatlaması + namlu patlaması + gövde gümlemesi + mekanizma; yankı ortak "vadi" yankılayıcısından
const guns=[]; let verb;
function make(sec,fn){ const sr=ctx.sampleRate, buf=ctx.createBuffer(1,sr*sec|0,sr), d=buf.getChannelData(0); fn(d,sr); return buf; }
function gunBuf(g){
  const [sec,crack,decay,cut,f0,thump]=[[.5,.9,28,.35,170,.7],[.4,.8,36,.45,190,.55],[.7,1,18,.3,130,.9],[1,.7,10,.18,85,1.2],[1.4,1.3,7,.22,70,1.3]][g];
  return make(sec,(d,sr)=>{ let lp=0,lp2=0,ph=0; for(let i=0;i<d.length;i++){ const t=i/sr, n=Math.random()*2-1;
    lp+=(n-lp)*cut; lp2+=(n-lp2)*.04; ph+=6.283*(45+f0*Math.exp(-t*30))/sr;
    let v=crack*(n-lp)*Math.exp(-t*450) + 2.2*lp*Math.exp(-t*decay*2) + thump*Math.sin(ph)*Math.exp(-t*decay) + 1.8*lp2*Math.exp(-t*decay*.45);
    const m=t-.055; if(m>0&&g<3) v+=.18*(n-lp)*Math.exp(-m*220); // sürgü sesi
    d[i]=Math.tanh(v*1.8)*.9*Math.min(1,(sec-t)*20); } });
}
function valley(){
  const sr=ctx.sampleRate, ir=ctx.createBuffer(2,sr*3,sr);
  for(let c=0;c<2;c++){ const d=ir.getChannelData(c); let lp=0;
    for(let i=0;i<d.length;i++){ const t=i/sr; lp+=((Math.random()*2-1)-lp)*(.04+.4*Math.exp(-t*3)); d[i]=t<.05?0:lp*Math.exp(-t*2.3)*.5; }
    for(const [at,amp] of [[.13,.9],[.29,.7],[.52,.55],[.93,.4],[1.6,.25]]){ const k=(at+c*.017)*sr|0; let e=0;
      for(let i=0;i<sr*.09;i++){ e+=((Math.random()*2-1)-e)*.12; d[k+i]+=e*amp*Math.exp(-i/(sr*.02))*2; } } }
  verb=ctx.createConvolver(); verb.buffer=ir; const g=ctx.createGain(); g.gain.value=.8; verb.connect(g); g.connect(out);
}
let ear={x:0,y:0,z:0}, fwd={x:0,z:-1};
export function shot(g,pos,dist){
  if(!ctx) return; if(!verb) valley();
  const t=ctx.currentTime+Math.min(1.5,dist/340), src=ctx.createBufferSource(); src.buffer=guns[g]||=gunBuf(g); src.playbackRate.value=.96+Math.random()*.08;
  const dx=pos[0]-ear.x, dz=pos[2]-ear.z, behind=dist>3&&(dx*fwd.x+dz*fwd.z)<0;
  const f=ctx.createBiquadFilter(); f.frequency.value=Math.max(600,18000/(1+dist/35))*(behind?.45:1); // uzak ve arkadan gelen ses boğuk
  const vol=ctx.createGain(); vol.gain.value=[.8,.7,1,1.2,1.4][g];
  const p=panner(pos,14); p.rolloffFactor=.8;
  const wet=ctx.createGain(); wet.gain.value=.25+Math.min(.75,dist/150);
  src.connect(f); f.connect(vol); vol.connect(p); p.connect(wet); wet.connect(verb); src.start(t);
}
export function play(name,pos){
  if(!ctx) return; const two=(a,b,v=.2)=>{ tone(a,a,v,.09,'square',pos); tone(b,b,v,.12,'square',pos,.09); };
  ({ step:()=>noise(.35,.08,700,pos,4), sneak:()=>noise(.08,.07,500,pos,2),
    jump:()=>tone(160,300,.12,.12,'triangle',pos), land:()=>noise(.6,.18,400,pos),
    reload:()=>{ [0,.5,1.5].forEach(d=>noise(.3,.06,2500,pos,4,d)); }, empty:()=>tone(900,700,.1,.04,'square',pos),
    pickup:()=>two(520,780), heal:()=>{ two(440,660); tone(660,990,.15,.4,'sine',pos,.2); },
    mark:()=>tone(1500,1100,.18,.06), hurt:()=>tone(220,70,.4,.25,'sawtooth'),
    die:()=>tone(300,50,.5,.7,'sawtooth',pos), chute:()=>noise(.6,.7,1200,pos),
    crash:()=>{ noise(1,.4,900,pos,10); tone(120,40,.6,.3,'square',pos); },
    door:()=>noise(.5,.12,300,pos), zone:()=>two(880,660,.25), bird:()=>{ for(let i=0;i<3;i++) tone(2200+Math.random()*900,3400,.05,.09,'sine',pos,i*.13); },
    win:()=>[523,659,784,1046].forEach((f,i)=>tone(f,f,.2,.25,'square',null,i*.18)),
    lose:()=>[392,330,262,196].forEach((f,i)=>tone(f,f,.2,.3,'triangle',null,i*.22)),
    click:()=>tone(700,500,.1,.05),
    head:()=>tone(2400,1800,.25,.12,'triangle'), kill:()=>two(880,1320,.18), beat:()=>{ tone(70,45,.5,.1,'sine'); tone(65,40,.4,.1,'sine',null,.18); },
    boom:()=>{ noise(1.8,1.2,900,pos,30); noise(1,.15,6000,pos,30); tone(90,25,1.5,.9,'sine',pos,0,30); } })[name]?.();
}
// sürekli sesler: motor ve pervane döngüleri (kesintisiz tekrar eder), rüzgar
const loopBufs={};
function engine(){ return make(1,(d,sr)=>{ const N=35; // silindir ateşlemeleri
  for(let k=0;k<N;k++){ const at=k*sr/N|0, a=[1,.7,.9,.6][k%4]; let lp=0;
    for(let i=0;i<sr*.09;i++){ const t=i/sr; lp+=((Math.random()*2-1)-lp)*.08; d[(at+i)%d.length]+=a*(Math.sin(6.283*70*t)*.5+Math.sin(6.283*140*t)*.2+lp*1.5)*Math.exp(-t*55)*.6; } } }); }
function prop(){ return make(2,(d,sr)=>{ let lp=0; for(let i=0;i<d.length;i++){ const t=i/sr, w=6.283*t; lp+=((Math.random()*2-1)-lp)*.05;
  const blade=Math.sin(w*62)*.5+Math.sin(w*124)*.28+Math.sin(w*186)*.14+Math.sin(w*63.5)*.3;
  d[i]=(blade*(.8+.2*Math.sin(w*7))+lp*1.6*Math.min(1,t*30,(2-t)*30))*.55; } }); }
const loops={};
export function loop(id,kind,vol,rate,pos){
  if(!ctx) return; let l=loops[id];
  if(!l){
    if(!vol) return;
    const src=ctx.createBufferSource(), f=ctx.createBiquadFilter(), g=ctx.createGain();
    src.buffer=kind==='wind'?noiseBuf:(loopBufs[kind]||=kind==='car'?engine():prop()); src.loop=true;
    f.frequency.value={wind:700,car:1100,plane:900}[kind];
    const p=pos?panner(pos,kind==='plane'?40:8):null; g.gain.value=0; src.connect(f); f.connect(g); g.connect(p||out); src.start();
    l=loops[id]={src,g,p};
  }
  l.g.gain.setTargetAtTime(vol,ctx.currentTime,.1);
  if(kind==='car') l.src.playbackRate.setTargetAtTime(rate/70,ctx.currentTime,.15);
  if(pos&&l.p) set(l.p,...pos);
}
