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
  if(!ctx) return; const l=ctx.listener; set(l,p.x,p.y,p.z);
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
export function shot(g,pos,dist){
  if(!ctx) return;
  const [vol,dur,cut,low]=[[.7,.18,3500,190],[.6,.12,4500,230],[.9,.25,3000,150],[1.2,.45,1800,90],[1.4,.8,2500,70]][g];
  const delay=Math.min(1,dist/340), c=Math.max(350,cut/(1+dist/70)); // uzak ses geç ve boğuk gelir
  noise(vol,dur,c,pos,25,delay); noise(vol*.7,.03,9000,pos,25,delay); noise(vol*.18,dur*3,600,pos,25,delay+.12); // çıtırtı + yankı
   tone(low,40,vol*.6,dur*.6,'triangle',pos,delay,25);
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
// sürekli sesler: araba motoru, uçak, rüzgar
const loops={};
export function loop(id,kind,vol,rate,pos){
  if(!ctx) return; let l=loops[id];
  if(!l){
    if(!vol) return;
    const src=kind==='wind'?ctx.createBufferSource():ctx.createOscillator(), f=ctx.createBiquadFilter(), g=ctx.createGain();
    if(kind==='wind'){ src.buffer=noiseBuf; src.loop=true; f.frequency.value=700; } else { src.type='sawtooth'; f.frequency.value=kind==='plane'?300:500; }
    const p=pos?panner(pos,kind==='plane'?40:8):null; g.gain.value=0; src.connect(f); f.connect(g); g.connect(p||out); src.start();
    l=loops[id]={src,g,p};
  }
  l.g.gain.setTargetAtTime(vol,ctx.currentTime,.1);
  if(l.src.frequency) l.src.frequency.setTargetAtTime(rate,ctx.currentTime,.1);
  if(pos&&l.p) set(l.p,...pos);
}
