// EchoFlow plugins: original effects and instruments built only from Web Audio nodes and our own DSP worklet.
// No third-party code, samples or impulse responses. Names are our own; "style" notes describe a sound, not a product.
// A plugin never touches the network, storage or the page. It only builds audio nodes from numeric parameters.

import {playVoice} from './drums.js';

/* ================= helpers ================= */
const G=(c,v=1)=>{const g=c.createGain();g.gain.value=v;return g};
const BQ=(c,type,f,q=.707,gain=0)=>{const b=c.createBiquadFilter();b.type=type;b.frequency.value=f;b.Q.value=q;b.gain.value=gain;return b};
const sm=(c,par,v,tc=.02)=>{if(!Number.isFinite(v))return;try{par.setTargetAtTime(v,c.currentTime,tc)}catch(e){par.value=v}};
const dB=x=>10**(x/20);
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const mtof=m=>440*2**((m-69)/12);
export const SYNC=[['1/16',.25],['1/8T',1/3],['1/8',.5],['1/8.',.75],['1/4T',2/3],['1/4',1],['1/4.',1.5],['1/2',2],['1 bar',4]];
const syncSec=(i,bpm)=>SYNC[clamp(i|0,0,SYNC.length-1)][1]*60/bpm;
function lfo(c,f,type='sine'){const o=c.createOscillator();o.type=type;o.frequency.value=f;o.start();return o}
function xfade(c,inp,out){const dry=G(c),wet=G(c);inp.connect(dry);dry.connect(out);wet.connect(out);
  return{dry,wet,set(m){m=clamp(m,0,1);sm(c,dry.gain,Math.cos(m*Math.PI/2));sm(c,wet.gain,Math.sin(m*Math.PI/2))}}}
const CURVES=new Map();
export function curve(kind,k){
  const key=kind+'|'+k.toFixed(2);if(CURVES.has(key))return CURVES.get(key);
  const n=2048,a=new Float32Array(n);
  for(let i=0;i<n;i++){const x=i*2/(n-1)-1;let y;
    if(kind==='tube'){const b=.18;y=(Math.tanh(k*(x+b))-Math.tanh(k*b))/(Math.tanh(k*(1+b))-Math.tanh(k*b))}
    else if(kind==='tape')y=Math.tanh(k*x)/Math.tanh(k);
    else if(kind==='trans'){const z=k*x;y=z/(1+Math.abs(z))*(1+1/k)}
    else if(kind==='fuzz'){const z=k*x;y=Math.sign(z)*(1-Math.exp(-Math.abs(z)*1.6));y=Math.sign(y)*Math.min(1,Math.abs(y)*1.15)}
    else if(kind==='clip')y=clamp(k*x,-1,1);
    else if(kind==='soft'){const z=k*x;y=Math.abs(z)<1?z-z*z*z/3:Math.sign(z)*2/3;y*=1.5}
    else if(kind==='bits'){const L=2**k/2;y=Math.round(x*L)/L}
    else if(kind==='abs')y=Math.abs(x);
    else y=x;
    a[i]=clamp(y,-1,1)}
  if(CURVES.size>200)CURVES.clear();CURVES.set(key,a);return a;
}
function shaper(c,kind,k){const s=c.createWaveShaper();s.oversample='4x';s.curve=curve(kind,k);return s}
function mkNoise(c,sec=2){const n=Math.floor(c.sampleRate*sec),b=c.createBuffer(1,n,c.sampleRate),d=b.getChannelData(0);for(let i=0;i<n;i++)d[i]=Math.random()*2-1;return b}
const NOISE=new WeakMap();
function noiseBuf(c){let b=NOISE.get(c);if(!b){b=mkNoise(c);NOISE.set(c,b)}return b}
// Mid/side width control (0 = mono, 1 = as is, 2 = extra wide).
function widthNode(c){
  const sp=c.createChannelSplitter(2),mg=c.createChannelMerger(2),inp=G(c),out=G(c);inp.channelCountMode='explicit';inp.channelCount=2;
  const LtoM=G(c,.5),RtoM=G(c,.5),LtoS=G(c,.5),RtoS=G(c,-.5),M=G(c),Sd=G(c),sL=G(c,1),sR=G(c,-1);
  inp.connect(sp);sp.connect(LtoM,0);sp.connect(RtoM,1);sp.connect(LtoS,0);sp.connect(RtoS,1);LtoM.connect(M);RtoM.connect(M);LtoS.connect(Sd);RtoS.connect(Sd);
  M.connect(mg,0,0);M.connect(mg,0,1);Sd.connect(sL);Sd.connect(sR);sL.connect(mg,0,0);sR.connect(mg,0,1);mg.connect(out);
  return{input:inp,output:out,set(w){sm(c,Sd.gain,w)}};
}
// Doppler pitch shifter: two crossfaded delay taps swept by looping ramps.
function shifter(c,semi){
  const T=.075,sr=c.sampleRate,n=Math.max(64,Math.round(T*sr)),ramp=c.createBuffer(1,n,sr),win=c.createBuffer(1,n,sr),r=ramp.getChannelData(0),w=win.getChannelData(0);
  for(let i=0;i<n;i++){r[i]=i/n;w[i]=Math.sin(Math.PI*i/n)**2}
  const input=G(c),output=G(c),srcs=[],dels=[],mods=[];
  for(let k=0;k<2;k++){
    const d=c.createDelay(1),md=G(c,0),fade=G(c,0),rs=c.createBufferSource(),ws=c.createBufferSource();
    rs.buffer=ramp;rs.loop=true;ws.buffer=win;ws.loop=true;rs.connect(md);md.connect(d.delayTime);ws.connect(fade.gain);
    input.connect(d);d.connect(fade);fade.connect(output);const t0=c.currentTime+.02+k*T/2;rs.start(t0);ws.start(t0);srcs.push(rs,ws);dels.push(d);mods.push(md)}
  const set=s=>{const f=2**(s/12),depth=Math.abs(f-1)*T;dels.forEach((d,i)=>{if(f>=1){d.delayTime.value=depth;mods[i].gain.value=-depth}else{d.delayTime.value=0;mods[i].gain.value=depth}})};
  set(semi);return{input,output,set,stop(){srcs.forEach(s=>{try{s.stop()}catch(e){}})}};
}
// Envelope follower made from nodes: |x| smoothed by a low-pass. Output is roughly the signal level (0..1).
function follower(c,src,hz=12){const ab=shaper(c,'abs',1);ab.oversample='none';const lp=BQ(c,'lowpass',hz,.5);src.connect(ab);ab.connect(lp);return lp}

/* ================= parameter specs ================= */
const P=(k,label,min,max,def,unit='',x={})=>({k,label,min,max,def,unit,...x});
const O=(k,label,opts,def=0,x={})=>({k,label,min:0,max:opts.length-1,def,unit:'opt',opts,step:1,...x});
export const PLUG={};
const def=s=>{PLUG[s.id]=s};
export const defaultsOf=id=>{const s=PLUG[id];return s?Object.fromEntries(s.params.map(p=>[p.k,p.def])):{}};
export function cleanParams(id,src){
  const s=PLUG[id],o=defaultsOf(id);if(!s||!src||typeof src!=='object')return o;
  for(const p of s.params){const v=+src[p.k];if(Number.isFinite(v)){let x=clamp(v,p.min,p.max);if(p.step===1)x=Math.round(x);o[p.k]=x}}
  return o;
}
export function presetParams(id,name){const s=PLUG[id];return s&&s.presets&&s.presets[name]?cleanParams(id,{...defaultsOf(id),...s.presets[name]}):null}

/* ================= EFFECTS ================= */
// ---- Prism EQ: 7-band parametric with spectrum analyser (surgical, transparent; think a modern "pro" digital EQ)
export const EQ_BANDS=[
 {k:'hp',type:'highpass',f:'hp',col:'#8B90A6',label:'Low cut'},
 {k:'ls',type:'lowshelf',f:'ls_f',g:'ls_g',col:'#A74FFF',label:'Low'},
 {k:'p1',type:'peaking',f:'p1_f',g:'p1_g',q:'p1_q',col:'#4B8BFF',label:'Low mid'},
 {k:'p2',type:'peaking',f:'p2_f',g:'p2_g',q:'p2_q',col:'#2DD4BF',label:'Mid'},
 {k:'p3',type:'peaking',f:'p3_f',g:'p3_g',q:'p3_q',col:'#18E4A8',label:'Presence'},
 {k:'hs',type:'highshelf',f:'hs_f',g:'hs_g',col:'#F4A236',label:'Air'},
 {k:'lp',type:'lowpass',f:'lp',col:'#8B90A6',label:'High cut'}];
def({id:'prism',name:'Prism EQ',kind:'fx',cat:'EQ',color:'#4B8BFF',glyph:'EQ',ui:'eq',
 desc:'Seven-band parametric EQ with a live spectrum. Drag the dots on the curve.',style:'Clean digital "surgical" EQ',
 best:['vocal','acoustic','electric','keys','synth','bass','drums','master'],vibes:['clean','bright','warm'],
 params:[P('hp','Low cut',20,1000,20,'Hz',{log:1}),P('ls_f','Low freq',30,500,100,'Hz',{log:1}),P('ls_g','Low gain',-18,18,0,'dB'),
  P('p1_f','LM freq',60,2000,250,'Hz',{log:1}),P('p1_g','LM gain',-18,18,0,'dB'),P('p1_q','LM Q',.2,10,1,'',{log:1}),
  P('p2_f','Mid freq',300,6000,1200,'Hz',{log:1}),P('p2_g','Mid gain',-18,18,0,'dB'),P('p2_q','Mid Q',.2,10,1,'',{log:1}),
  P('p3_f','Pres freq',1500,16000,4500,'Hz',{log:1}),P('p3_g','Pres gain',-18,18,0,'dB'),P('p3_q','Pres Q',.2,10,1,'',{log:1}),
  P('hs_f','Air freq',2000,16000,10000,'Hz',{log:1}),P('hs_g','Air gain',-18,18,0,'dB'),P('lp','High cut',1000,20000,20000,'Hz',{log:1}),P('out','Output',-12,12,0,'dB')],
 presets:{'Vocal clarity':{hp:90,p1_f:300,p1_g:-3,p1_q:1.2,p3_f:3500,p3_g:3,hs_g:3,out:-1.5},'Acoustic sparkle':{hp:70,p1_f:220,p1_g:-4,p2_f:900,p2_g:-1.5,hs_f:9000,hs_g:4},
  'Kick punch':{ls_f:60,ls_g:4,p1_f:350,p1_g:-6,p1_q:1.5,p3_f:3500,p3_g:4},'Telephone':{hp:500,lp:3200,p2_f:1500,p2_g:4,p2_q:.8,out:-4},'Warm low end':{ls_f:120,ls_g:3,hs_g:-2.5},'Mud cut':{p1_f:280,p1_g:-5,p1_q:1.4}},
 build(c,p){
  const fs={};let head=null,tail=null;
  EQ_BANDS.forEach(b=>{const f=BQ(c,b.type,1000);fs[b.k]=f;if(!head)head=f;else tail.connect(f);tail=f});
  const out=G(c),an=c.createAnalyser();an.fftSize=2048;an.smoothingTimeConstant=.82;tail.connect(out);out.connect(an);
  const apply=(p)=>{EQ_BANDS.forEach(b=>{const f=fs[b.k];let fr=p[b.f];if(b.k==='hp'&&fr<=21)fr=5;if(b.k==='lp'&&fr>=19900)fr=Math.min(22000,c.sampleRate/2-10);sm(c,f.frequency,fr);if(b.g)sm(c,f.gain,p[b.g]);if(b.q)sm(c,f.Q,p[b.q])});sm(c,out.gain,dB(p.out))};
  apply(p);return{input:head,output:out,an,set(k,v,pp){apply(pp)}};
 }});

// ---- Iron FET: fast character compressor (classic FET "all buttons in" flavour)
def({id:'fet',name:'Iron FET',kind:'fx',cat:'Dynamics',color:'#9AA3B5',glyph:'FET',ui:'comp',
 desc:'Fast, punchy compressor with grit. Turn Input up for more squeeze. "All" mode is the aggressive one.',style:'Classic FET studio compressor',
 best:['vocal','drums','bass','electric'],vibes:['punchy','aggressive','vintage'],
 params:[P('in','Input',0,48,22,'dB'),O('ratio','Ratio',['4','8','12','20','All'],0),P('atk','Attack',.02,.8,.25,'ms'),P('rel','Release',50,1100,250,'ms',{log:1}),P('out','Output',-24,24,0,'dB'),P('mix','Mix',0,1,1,'%')],
 presets:{'Vocal tame':{in:18,ratio:0,atk:.4,rel:200},'Drum smash':{in:36,ratio:4,atk:.1,rel:120,mix:.5},'Bass even':{in:24,ratio:1,atk:.6,rel:350},'Parallel crush':{in:42,ratio:4,mix:.35}},
 build(c,p){
  const i=G(c),o=G(c),x=xfade(c,i,o),pre=G(c),cp=c.createDynamicsCompressor(),col=shaper(c,'tape',1.4),post=G(c);
  i.connect(pre);pre.connect(cp);cp.connect(col);col.connect(post);post.connect(x.wet);cp.threshold.value=-22;
  const apply=p=>{const r=[4,8,12,20,20][p.ratio],all=p.ratio===4;sm(c,pre.gain,dB(p.in-24));cp.ratio.value=r;cp.knee.value=all?0:4;cp.attack.value=p.atk/1000;cp.release.value=p.rel/1000;
    col.curve=curve('tape',all?2.4:1.3);sm(c,post.gain,dB(p.out+(all?-4:0)-Math.max(0,p.in-24)*.35));x.set(p.mix)};
  apply(p);return{input:i,output:o,gr:()=>cp.reduction,set(k,v,pp){apply(pp)}};
 }});

// ---- Velvet Opto: smooth leveling amp (vintage optical leveler flavour)
def({id:'opto',name:'Velvet Opto',kind:'fx',cat:'Dynamics',color:'#C9B79C',glyph:'OPT',ui:'comp',
 desc:'Gentle, musical leveling. One knob (Peak reduction) does most of the work. Lovely on vocals and bass.',style:'Vintage optical leveling amplifier',
 best:['vocal','bass','acoustic','keys'],vibes:['warm','smooth','vintage','natural'],
 params:[P('peak','Peak reduction',0,100,40,''),P('gain','Gain',-10,30,6,'dB'),O('mode','Mode',['Compress','Limit'],0),P('tube','Tube warmth',0,1,.3,'%'),P('mix','Mix',0,1,1,'%')],
 presets:{'Silky vocal':{peak:48,gain:7},'Bass leveler':{peak:55,gain:6,mode:1},'Gentle glue':{peak:25,gain:3},'Warm & squashed':{peak:75,gain:12,tube:.7}},
 build(c,p){
  const i=G(c),o=G(c),x=xfade(c,i,o),cp=c.createDynamicsCompressor(),tb=shaper(c,'tube',1.2),tbw=G(c),dr=G(c),post=G(c),lp=BQ(c,'lowpass',16000,.5);
  i.connect(cp);cp.connect(dr);cp.connect(tb);tb.connect(tbw);dr.connect(lp);tbw.connect(lp);lp.connect(post);post.connect(x.wet);cp.attack.value=.01;cp.release.value=.5;cp.knee.value=18;
  const apply=p=>{cp.threshold.value=-p.peak*.5;cp.ratio.value=p.mode?12:3;sm(c,tbw.gain,p.tube*.6);sm(c,dr.gain,1-p.tube*.45);sm(c,post.gain,dB(p.gain-p.peak*.12));sm(c,lp.frequency,16000-p.tube*6000);x.set(p.mix)};
  apply(p);return{input:i,output:o,gr:()=>cp.reduction,set(k,v,pp){apply(pp)}};
 }});

// ---- Glue Bus: console bus compressor
def({id:'glue',name:'Glue Bus',kind:'fx',cat:'Dynamics',color:'#7C8799',glyph:'BUS',ui:'comp',
 desc:'Console-style bus compressor that pulls drums or a full mix together.',style:'Large-format console bus compressor',
 best:['drums','master','keys','synth'],vibes:['punchy','polished','clean'],
 params:[P('thr','Threshold',-40,0,-16,'dB'),O('ratio','Ratio',['2:1','4:1','10:1'],1),O('atk','Attack',['0.1 ms','0.3 ms','1 ms','3 ms','10 ms','30 ms'],4),O('rel','Release',['0.1 s','0.3 s','0.6 s','1.2 s','Auto'],4),P('make','Makeup',0,20,3,'dB'),P('mix','Mix',0,1,1,'%')],
 presets:{'Drum glue':{thr:-18,ratio:1,atk:4,rel:4,make:4},'Mix bus 2 dB':{thr:-12,ratio:0,atk:5,rel:4,make:2},'Pump':{thr:-26,ratio:2,atk:2,rel:0,make:7}},
 build(c,p){
  const i=G(c),o=G(c),x=xfade(c,i,o),cp=c.createDynamicsCompressor(),post=G(c);i.connect(cp);cp.connect(post);post.connect(x.wet);cp.knee.value=6;
  const apply=p=>{cp.threshold.value=p.thr;cp.ratio.value=[2,4,10][p.ratio];cp.attack.value=[.0001,.0003,.001,.003,.01,.03][p.atk];cp.release.value=[.1,.3,.6,1.2,.35][p.rel];sm(c,post.gain,dB(p.make-3));x.set(p.mix)};
  apply(p);return{input:i,output:o,gr:()=>cp.reduction,set(k,v,pp){apply(pp)}};
 }});

// ---- Ceiling: brickwall-style limiter
def({id:'limit',name:'Ceiling',kind:'fx',cat:'Dynamics',color:'#E6E9F2',glyph:'LIM',ui:'comp',
 desc:'Loud and clean. Push Gain, set the Ceiling, and nothing gets past it.',style:'Transparent mastering limiter',
 best:['master','drums'],vibes:['polished','punchy','loud'],
 params:[P('gain','Gain',0,24,4,'dB'),P('ceil','Ceiling',-12,0,-1,'dB'),P('rel','Release',10,1000,80,'ms',{log:1})],
 presets:{'Safe master':{gain:3,ceil:-1},'Loud master':{gain:9,ceil:-.8,rel:60},'Drum catch':{gain:2,ceil:-3,rel:40}},
 build(c,p){
  const i=G(c),pre=G(c),cp=c.createDynamicsCompressor(),norm=G(c),clip=shaper(c,'soft',1),den=G(c),o=G(c);
  i.connect(pre);pre.connect(cp);cp.connect(norm);norm.connect(clip);clip.connect(den);den.connect(o);cp.knee.value=0;cp.ratio.value=20;cp.attack.value=.001;
  const apply=p=>{const cl=dB(p.ceil);sm(c,pre.gain,dB(p.gain));cp.threshold.value=p.ceil-1.5;cp.release.value=p.rel/1000;sm(c,norm.gain,1/cl);sm(c,den.gain,cl)};
  apply(p);return{input:i,output:o,gr:()=>cp.reduction,set(k,v,pp){apply(pp)}};
 }});

// ---- Pocket Multi: 3-band "over the top" multiband squash
def({id:'multi',name:'Pocket Multi',kind:'fx',cat:'Dynamics',color:'#F472B6',glyph:'OTT',ui:'knobs',
 desc:'Three-band squash that brings up detail and makes things huge. Use Depth to blend.',style:'Extreme multiband upward/downward compressor',
 best:['synth','drums','master','bass'],vibes:['huge','aggressive','bright','punchy'],
 params:[P('depth','Depth',0,1,.5,'%'),P('time','Time',.2,3,1,'x',{log:1}),P('up','Upward',0,1,.6,'%'),P('down','Downward',0,1,.6,'%'),P('lo','Low',-12,12,0,'dB'),P('mid','Mid',-12,12,0,'dB'),P('hi','High',-12,12,0,'dB'),P('out','Output',-12,12,-3,'dB')],
 presets:{'Classic squash':{depth:.6},'Gentle detail':{depth:.25,up:.4,down:.4},'Hyper synth':{depth:1,up:.9,down:.9,out:-5}},
 build(c,p){
  const i=G(c),o=G(c),x=xfade(c,i,o),sum=G(c),out=G(c),xs=[[null,120],[120,2500],[2500,null]],bands=[];
  xs.forEach(([lo,hi])=>{let n=i;const chain=[];if(lo){const a=BQ(c,'highpass',lo),b=BQ(c,'highpass',lo);chain.push(a,b)}if(hi){const a=BQ(c,'lowpass',hi),b=BQ(c,'lowpass',hi);chain.push(a,b)}
    chain.forEach(f=>{n.connect(f);n=f});const cp=c.createDynamicsCompressor(),mk=G(c);n.connect(cp);cp.connect(mk);mk.connect(sum);bands.push({cp,mk})});
  sum.connect(out);out.connect(x.wet);
  const apply=p=>{const g=[p.lo,p.mid,p.hi];bands.forEach((b,k)=>{b.cp.threshold.value=-8-p.down*32;b.cp.ratio.value=2+p.down*14;b.cp.knee.value=6;b.cp.attack.value=.003*p.time*(k?1:2);b.cp.release.value=.09*p.time*(k?1:1.6);sm(c,b.mk.gain,dB(p.up*12+g[k]))});sm(c,out.gain,dB(p.out-p.up*7));x.set(p.depth)};
  apply(p);return{input:i,output:o,gr:()=>bands[1].cp.reduction,set(k,v,pp){apply(pp)}};
 }});

// ---- Heat: multi-mode saturator
def({id:'heat',name:'Heat',kind:'fx',cat:'Saturation',color:'#FF6B6B',glyph:'HEAT',ui:'knobs',
 desc:'Analog saturation from gentle tape warmth to wrecked fuzz. Tone tilts dark or bright.',style:'Analog saturation & distortion box',
 best:['drums','bass','vocal','synth','keys','master'],vibes:['warm','vintage','aggressive','punchy'],
 params:[O('mode','Mode',['Tube','Tape','Transistor','Fuzz','Clip'],0),P('drive','Drive',0,36,10,'dB'),P('tone','Tone',-1,1,0,''),P('lowcut','Low cut',20,400,20,'Hz',{log:1}),P('out','Output',-24,12,0,'dB'),P('mix','Mix',0,1,1,'%')],
 presets:{'Tape warmth':{mode:1,drive:8},'Tube crunch':{mode:0,drive:20,tone:.2},'Drum grit':{mode:2,drive:18,mix:.6},'808 fuzz':{mode:3,drive:14,tone:-.3,mix:.5},'Gentle glue':{mode:1,drive:4}},
 build(c,p){
  const i=G(c),o=G(c),x=xfade(c,i,o),hp=BQ(c,'highpass',20),pre=G(c),sh=shaper(c,'tube',1),lo=BQ(c,'lowshelf',350),hi=BQ(c,'highshelf',3000),post=G(c);
  i.connect(hp);hp.connect(pre);pre.connect(sh);sh.connect(lo);lo.connect(hi);hi.connect(post);post.connect(x.wet);
  const apply=p=>{const kinds=['tube','tape','trans','fuzz','clip'],k=1+p.drive/6;sh.curve=curve(kinds[p.mode],k);sm(c,hp.frequency,p.lowcut<=21?5:p.lowcut);sm(c,pre.gain,dB(Math.min(p.drive,12)*.5));
    sm(c,lo.gain,-p.tone*6);sm(c,hi.gain,p.tone*6);sm(c,post.gain,dB(p.out-5-p.drive*.3-(p.mode===3||p.mode===4?3:0)));x.set(p.mix)};
  apply(p);return{input:i,output:o,set(k,v,pp){apply(pp)}};
 }});

// ---- Tape Echo
def({id:'echo',name:'Tape Echo',kind:'fx',cat:'Delay',color:'#F4A236',glyph:'ECHO',ui:'knobs',
 desc:'Warm tape delay with wow, flutter and saturation in the repeats. Ping-Pong spreads echoes left and right.',style:'Vintage tape echo / studio delay',
 best:['vocal','electric','acoustic','synth','keys'],vibes:['ambient','vintage','dreamy','wide'],
 params:[O('time','Time',[...SYNC.map(s=>s[0]),'Free'],3),P('ms','Free time',20,1500,350,'ms',{log:1}),P('fb','Feedback',0,.95,.38,'%'),P('mix','Mix',0,1,.28,'%'),O('mode','Mode',['Tape','Digital','Ping-Pong','Dual'],0),
  P('wow','Wow & flutter',0,1,.25,'%'),P('tone','Tone',800,12000,3500,'Hz',{log:1}),P('lowcut','Low cut',30,1000,120,'Hz',{log:1}),P('drive','Saturation',0,1,.3,'%'),P('width','Width',0,1,.7,'%')],
 presets:{'Slapback':{time:9,ms:110,fb:.12,mix:.25,mode:0},'Dotted eighth':{time:3,fb:.4,mix:.3,mode:2},'Dub tape':{time:5,fb:.64,mix:.35,wow:.45,drive:.6,tone:2200},'Clean quarter':{time:5,fb:.3,mix:.2,mode:1,wow:0,drive:0},'Rabbit hole':{time:3,fb:.74,mix:.42,wow:.55,drive:.5,tone:2600,mode:3}},
 build(c,p,env){
  const i=G(c),o=G(c),x=xfade(c,i,o),dl=c.createDelay(4),dr=c.createDelay(4),inL=G(c),inR=G(c),fbL=G(c),fbR=G(c),cross=G(c),back=G(c,0),
   hp=BQ(c,'highpass',120),lp=BQ(c,'lowpass',3500),sat=shaper(c,'tape',1.5),hp2=BQ(c,'highpass',120),lp2=BQ(c,'lowpass',3500),sat2=shaper(c,'tape',1.5),
   mg=c.createChannelMerger(2),w=widthNode(c),w1=lfo(c,.55),w2=lfo(c,6.3),wg1=G(c,0),wg2=G(c,0);
  i.connect(inL);i.connect(inR);inL.connect(dl);inR.connect(dr);
  dl.connect(hp);hp.connect(lp);lp.connect(sat);dr.connect(hp2);hp2.connect(lp2);lp2.connect(sat2);
  sat.connect(mg,0,0);sat2.connect(mg,0,1);sat.connect(fbL);fbL.connect(dl);sat2.connect(fbR);fbR.connect(dr);sat.connect(cross);cross.connect(dr);sat2.connect(back);back.connect(dl);
  w1.connect(wg1);w2.connect(wg2);[dl,dr].forEach(d=>{wg1.connect(d.delayTime);wg2.connect(d.delayTime)});
  mg.connect(w.input);w.output.connect(x.wet);
  let last='';
  const apply=p=>{
   const t=p.time>=SYNC.length?p.ms/1000:syncSec(p.time,env.bpm()),m=p.mode,pp=m===2,dual=m===3;
   sm(c,dl.delayTime,clamp(t,.01,3.9));sm(c,dr.delayTime,clamp(dual?t*1.5:t,.01,3.9));
   sm(c,inR.gain,pp?0:1);sm(c,cross.gain,pp?p.fb:0);sm(c,fbL.gain,pp?0:p.fb);sm(c,fbR.gain,pp?0:p.fb*(dual?.9:1));sm(c,back.gain,pp?p.fb:0);
   const dig=m===1,k=dig?1:1+p.drive*3,key=dig+'|'+k.toFixed(2);if(key!==last){last=key;const cv=dig?null:curve('tape',k);sat.curve=cv;sat2.curve=cv}
   sm(c,wg1.gain,dig?0:p.wow*.0035);sm(c,wg2.gain,dig?0:p.wow*.0004);sm(c,lp.frequency,dig?Math.max(p.tone,9000):p.tone);sm(c,lp2.frequency,dig?Math.max(p.tone,9000):p.tone);sm(c,hp.frequency,p.lowcut);sm(c,hp2.frequency,p.lowcut);
   w.set(pp?1:p.width*1.3);x.set(p.mix)};
  apply(p);return{input:i,output:o,set(k,v,pp){apply(pp)},retempo(pp){apply(pp)},stop(){[w1,w2].forEach(s=>s.stop())}};
 }});

// ---- Halo Verb: algorithmic-style reverb with Bloom and Shimmer
const HALO=[{n:'Room',er:1,bright:.55,cap:1.6},{n:'Chamber',er:.6,bright:.5,cap:4},{n:'Plate',er:0,bright:.85,cap:8},{n:'Hall',er:.3,bright:.45,cap:12},{n:'Cathedral',er:.2,bright:.35,cap:14,mul:1.5},{n:'Bloom',er:0,bright:.5,cap:14,bloom:1},{n:'Shimmer',er:0,bright:.6,cap:14,bloom:.5,shim:1}];
function makeIR(c,mode,decay,damp){
  const M=HALO[mode]||HALO[3],sr=c.sampleRate,dc=clamp(decay*(M.mul||1),.2,M.cap),dur=Math.min(15,dc*1.15+.2),n=Math.floor(dur*sr),b=c.createBuffer(2,n,sr);
  for(let ch=0;ch<2;ch++){
   const d=b.getChannelData(ch);let y=0,a=.5,E=0;
   for(let i=0;i<n;i++){
    if((i&127)===0){const t=i/sr,fc=Math.max(220,damp*Math.exp(-t*(1-M.bright)*4.5/dc));a=1-Math.exp(-2*Math.PI*fc/sr)}
    const t=i/sr;let e=Math.exp(-6.9*t/dc);if(M.bloom)e*=(1-Math.exp(-t/(dc*.16)))**(1.2*M.bloom);else e*=Math.min(1,t/.006+.15);
    y+=a*((Math.random()*2-1)*e-y);d[i]=y;
   }
   if(M.er){const taps=[.007,.011,.017,.023,.031,.041,.053,.067].map(t=>t*(1+M.er*.6)*(ch?1.09:1));taps.forEach((t,k)=>{const j=Math.floor(t*sr);if(j<n)d[j]+=(ch^(k&1)?1:-1)*.9*M.er*Math.exp(-k*.35)})}
   for(let i=0;i<n;i++)E+=d[i]*d[i];const s=1/Math.sqrt(E||1);for(let i=0;i<n;i++)d[i]*=s;
  }
  return b;
}
def({id:'halo',name:'Halo Verb',kind:'fx',cat:'Reverb',color:'#2DD4BF',glyph:'VERB',ui:'knobs',
 desc:'Lush reverb from tight rooms to endless halls. Bloom swells in slowly; Shimmer adds an octave-up glow.',style:'High-end algorithmic reverb (vintage hall, bloom & shimmer)',
 best:['vocal','acoustic','electric','keys','synth','pad'],vibes:['ambient','dreamy','wide','natural','polished'],
 params:[O('mode','Mode',HALO.map(h=>h.n),3),P('decay','Decay',.3,12,2.8,'s',{log:1}),P('pre','Pre-delay',0,250,20,'ms'),P('damp','Damping',1000,16000,7000,'Hz',{log:1}),P('lowcut','Low cut',20,800,150,'Hz',{log:1}),
  P('width','Width',0,1,1,'%'),P('mod','Modulation',0,1,.3,'%'),P('shim','Shimmer',0,1,.4,'%'),P('mix','Mix',0,1,.28,'%')],
 presets:{'Vocal plate':{mode:2,decay:1.8,pre:30,mix:.22},'Big hall':{mode:3,decay:4.2,pre:25,mix:.3},'Tight room':{mode:0,decay:.8,mix:.18},'Bloom wash':{mode:5,decay:7,mix:.45,damp:5000},'Shimmer heaven':{mode:6,decay:8,shim:.55,mix:.4},'Cathedral':{mode:4,decay:9,pre:60,mix:.35}},
 build(c,p){
  const i=G(c),o=G(c),x=xfade(c,i,o),pd=c.createDelay(1),cv=c.createConvolver(),hp=BQ(c,'highpass',150),w=widthNode(c),
   mdL=c.createDelay(.05),mdR=c.createDelay(.05),sp=c.createChannelSplitter(2),mg=c.createChannelMerger(2),ml=lfo(c,.9),mlg=G(c,0),mlgi=G(c,0),shiftG=G(c,0),sh=shifter(c,12),shLp=BQ(c,'lowpass',7000);
  cv.normalize=false;i.connect(pd);pd.connect(cv);cv.connect(hp);hp.connect(sp);sp.connect(mdL,0);sp.connect(mdR,1);mdL.connect(mg,0,0);mdR.connect(mg,0,1);mg.connect(w.input);w.output.connect(x.wet);
  mdL.delayTime.value=mdR.delayTime.value=.006;ml.connect(mlg);ml.connect(mlgi);mlg.connect(mdL.delayTime);mlgi.connect(mdR.delayTime);
  hp.connect(sh.input);sh.output.connect(shLp);shLp.connect(shiftG);shiftG.connect(pd);
  let key='',t=0;
  const regen=p=>{const k=p.mode+'|'+p.decay.toFixed(2)+'|'+Math.round(p.damp);if(k===key)return;key=k;cv.buffer=makeIR(c,p.mode,p.decay,p.damp)};
  const apply=(p,now)=>{sm(c,pd.delayTime,p.pre/1000);sm(c,hp.frequency,p.lowcut);w.set(p.width*1.2);sm(c,mlg.gain,p.mod*.0025);sm(c,mlgi.gain,-p.mod*.0025);
   sm(c,shiftG.gain,p.mode===6?p.shim*.42:p.shim*.12*(p.mode===5?1:0));x.set(p.mix);
   if(now)regen(p);else{clearTimeout(t);t=setTimeout(()=>regen(p),140)}};
  apply(p,true);return{input:i,output:o,set(k,v,pp){apply(pp)},stop(){ml.stop();sh.stop()}};
 }});

// ---- Soft Chorus
def({id:'chorus',name:'Soft Chorus',kind:'fx',cat:'Modulation',color:'#A78BFA',glyph:'CHO',ui:'knobs',
 desc:'Warm, wide analog-style chorus. Mode I is subtle, II is lush, I+II is seasick in the best way.',style:'Classic stereo analog chorus (synth & boutique pedal)',
 best:['electric','acoustic','keys','synth','pad'],vibes:['dreamy','wide','vintage','warm'],
 params:[O('mode','Mode',['I','II','I+II','Deep'],0),P('rate','Rate',.05,8,.5,'Hz',{log:1}),P('depth','Depth',0,1,.5,'%'),P('tone','Tone',2000,16000,9000,'Hz',{log:1}),P('width','Width',0,1,1,'%'),P('mix','Mix',0,1,.5,'%')],
 presets:{'Warm & subtle':{mode:0,rate:.45,depth:.35,mix:.4,tone:6500},'Lush II':{mode:1,rate:.8,depth:.6},'Seasick':{mode:2,rate:1.2,depth:.8,mix:.6},'Deep 80s':{mode:3,rate:.35,depth:.7}},
 build(c,p){
  const i=G(c),o=G(c),x=xfade(c,i,o),dL=c.createDelay(.1),dR=c.createDelay(.1),l1=lfo(c,.5),l2=lfo(c,.83),g1=G(c,0),g1i=G(c,0),g2=G(c,0),g2i=G(c,0),lp=BQ(c,'lowpass',9000),mg=c.createChannelMerger(2),w=widthNode(c);
  i.connect(lp);lp.connect(dL);lp.connect(dR);dL.connect(mg,0,0);dR.connect(mg,0,1);mg.connect(w.input);w.output.connect(x.wet);
  l1.connect(g1);l1.connect(g1i);l2.connect(g2);l2.connect(g2i);g1.connect(dL.delayTime);g1i.connect(dR.delayTime);g2.connect(dL.delayTime);g2i.connect(dR.delayTime);
  const apply=p=>{const m=p.mode,base=m===3?.012:.007,d=p.depth*(m===3?.005:.0028);dL.delayTime.value=dR.delayTime.value=base;
   sm(c,l1.frequency,p.rate*(m===1?1.66:1));sm(c,l2.frequency,p.rate*2.7);sm(c,g1.gain,m===1?d*1.2:d);sm(c,g1i.gain,-(m===1?d*1.2:d));sm(c,g2.gain,m===2?d*.6:0);sm(c,g2i.gain,m===2?-d*.6:0);
   sm(c,lp.frequency,p.tone);w.set(p.width*1.4);x.set(p.mix)};
  apply(p);return{input:i,output:o,set(k,v,pp){apply(pp)},stop(){l1.stop();l2.stop()}};
 }});

// ---- Orbit Phaser
def({id:'phaser',name:'Orbit Phaser',kind:'fx',cat:'Modulation',color:'#FB923C',glyph:'PHS',ui:'knobs',
 desc:'Swirling phaser. Four stages is the classic pedal; twelve is jet-plane deep.',style:'Classic orange phaser pedal',
 best:['electric','keys','synth','pad'],vibes:['vintage','dreamy','ambient'],
 params:[O('stages','Stages',['4','6','8','12'],0),P('rate','Rate',.05,6,.45,'Hz',{log:1}),P('depth','Depth',0,1,.7,'%'),P('center','Center',200,4000,900,'Hz',{log:1}),P('res','Resonance',0,1,.35,'%'),P('mix','Mix',0,1,.5,'%')],
 presets:{'Slow swirl':{stages:0,rate:.3,depth:.6},'Funky':{stages:1,rate:1.4,depth:.7,res:.5},'Jet':{stages:3,rate:.12,depth:.9,res:.7}},
 build(c,p){
  const i=G(c),o=G(c),x=xfade(c,i,o),ap=Array.from({length:12},()=>BQ(c,'allpass',900,.6)),l=lfo(c,.45),lg=G(c,0),out=G(c);
  ap.forEach(a=>lg.connect(a.detune));l.connect(lg);out.connect(x.wet);let n=-1;
  const apply=p=>{const N=[4,6,8,12][p.stages];if(N!==n){i.disconnect();i.connect(x.dry);ap.forEach(a=>a.disconnect());i.connect(ap[0]);for(let k=1;k<N;k++)ap[k-1].connect(ap[k]);ap[N-1].connect(out);n=N}
   ap.forEach(a=>{sm(c,a.frequency,p.center);sm(c,a.Q,.4+p.res*5)});sm(c,l.frequency,p.rate);sm(c,lg.gain,p.depth*2400);x.set(p.mix)};
  apply(p);return{input:i,output:o,set(k,v,pp){apply(pp)},stop(){l.stop()}};
 }});

// ---- Flux Filter: resonant "ladder" style filter with LFO
def({id:'flux',name:'Flux Filter',kind:'fx',cat:'Filter',color:'#22D3EE',glyph:'FLT',ui:'knobs',
 desc:'Fat resonant filter with a tempo-synced LFO. Great for running a guitar "through a synth".',style:'Analog ladder filter / auto-filter',
 best:['electric','synth','drums','pad','bass'],vibes:['vintage','aggressive','dreamy'],
 params:[O('type','Type',['LP 24','LP 12','Band','High'],0),P('cut','Cutoff',40,18000,1200,'Hz',{log:1}),P('res','Resonance',0,1,.35,'%'),P('drive','Drive',0,1,.2,'%'),
  O('sync','LFO sync',['Free',...SYNC.map(s=>s[0])],0),P('rate','LFO rate',.05,12,.5,'Hz',{log:1}),P('depth','LFO depth',0,1,.35,'%'),P('mix','Mix',0,1,1,'%')],
 presets:{'Moog-ish guitar':{type:0,cut:900,res:.45,drive:.4,depth:.25,rate:.25},'Wah sweep':{type:2,cut:800,res:.7,sync:7,depth:.7},'Sidechain-ish':{type:3,cut:200,res:.2,sync:6,depth:.8},'Lo-pass dark':{type:0,cut:700,res:.15,depth:0}},
 build(c,p,env){
  const i=G(c),o=G(c),x=xfade(c,i,o),sh=shaper(c,'tape',1),f1=BQ(c,'lowpass',1200),f2=BQ(c,'lowpass',1200),l=lfo(c,.5),lg=G(c,0),post=G(c);
  i.connect(sh);sh.connect(f1);f1.connect(f2);f2.connect(post);post.connect(x.wet);l.connect(lg);lg.connect(f1.detune);lg.connect(f2.detune);
  const apply=p=>{const ty=['lowpass','lowpass','bandpass','highpass'][p.type],two=p.type!==1;f1.type=ty;f2.type=two?ty:'allpass';const q=.6+p.res*(two?9:16);
   [f1,f2].forEach(f=>{sm(c,f.frequency,p.cut);sm(c,f.Q,f===f2&&!two?.5:q)});sh.curve=curve('tape',1+p.drive*5);sm(c,post.gain,dB(-2-p.drive*6-p.res*9+(p.type===2?9:0)));
   sm(c,l.frequency,p.sync?1/syncSec(p.sync-1,env.bpm()):p.rate);sm(c,lg.gain,p.depth*3600);x.set(p.mix)};
  apply(p);return{input:i,output:o,set(k,v,pp){apply(pp)},retempo(pp){apply(pp)},stop(){l.stop()}};
 }});

// ---- Mountain Fuzz
def({id:'fuzz',name:'Mountain Fuzz',kind:'fx',cat:'Guitar',color:'#D946EF',glyph:'FUZ',ui:'knobs',
 desc:'Thick, sustaining fuzz with a scooped tone stack. Huge into delay and reverb.',style:'Classic big-box sustaining fuzz',
 best:['electric','bass','synth'],vibes:['aggressive','vintage','huge'],
 params:[P('sustain','Sustain',0,1,.6,'%'),P('tone','Tone',0,1,.5,'%'),P('mids','Mids',0,1,.35,'%'),P('vol','Volume',-24,12,-3,'dB')],
 presets:{'Wall of fuzz':{sustain:.85,tone:.55,mids:.2},'Smooth lead':{sustain:.65,tone:.4,mids:.7},'Gated & dark':{sustain:.4,tone:.25,mids:.5}},
 build(c,p){
  const i=G(c),hp=BQ(c,'highpass',90),g1=G(c),s1=shaper(c,'fuzz',3),c1=BQ(c,'highpass',60),g2=G(c,2),s2=shaper(c,'soft',1.4),lp=BQ(c,'lowpass',700),hpT=BQ(c,'highpass',1200),lg=G(c),hg=G(c),mid=BQ(c,'peaking',900,.7),o=G(c);
  i.connect(hp);hp.connect(g1);g1.connect(s1);s1.connect(c1);c1.connect(g2);g2.connect(s2);s2.connect(lp);s2.connect(hpT);lp.connect(lg);hpT.connect(hg);lg.connect(mid);hg.connect(mid);mid.connect(o);
  const apply=p=>{sm(c,g1.gain,dB(6+p.sustain*38));sm(c,lg.gain,1-p.tone);sm(c,hg.gain,p.tone*1.3);sm(c,mid.gain,(p.mids-1)*9);sm(c,o.gain,dB(p.vol-4))};
  apply(p);return{input:i,output:o,set(k,v,pp){apply(pp)}};
 }});

// ---- Green Drive
def({id:'green',name:'Green Drive',kind:'fx',cat:'Guitar',color:'#4ADE80',glyph:'OD',ui:'knobs',
 desc:'Mid-forward overdrive that keeps low end tight. Classic for leads and pushing an amp.',style:'Green mid-hump overdrive pedal',
 best:['electric','bass'],vibes:['warm','vintage','punchy'],
 params:[P('drive','Drive',0,1,.5,'%'),P('tone','Tone',0,1,.5,'%'),P('level','Level',-24,12,0,'dB')],
 presets:{'Edge of breakup':{drive:.25,tone:.45},'Blues lead':{drive:.6,tone:.55},'Push the amp':{drive:.1,tone:.6,level:6}},
 build(c,p){
  const i=G(c),hp=BQ(c,'highpass',720,.6),g=G(c),s=shaper(c,'soft',1),lp5=BQ(c,'lowpass',5500),clean=G(c,.55),sum=G(c),tone=BQ(c,'lowpass',3000,.6),o=G(c);
  i.connect(hp);hp.connect(g);g.connect(s);s.connect(lp5);lp5.connect(sum);i.connect(clean);clean.connect(sum);sum.connect(tone);tone.connect(o);
  const apply=p=>{sm(c,g.gain,dB(8+p.drive*34));sm(c,tone.frequency,900*7**p.tone);sm(c,o.gain,dB(p.level-10))};
  apply(p);return{input:i,output:o,set(k,v,pp){apply(pp)}};
 }});

// ---- Amp Room: amp + cabinet simulator
def({id:'amp',name:'Amp Room',kind:'fx',cat:'Guitar',color:'#E2B77A',glyph:'AMP',ui:'knobs',
 desc:'Guitar and bass amps with cabinets and a little room. Plug a guitar recording straight in.',style:'Modeled tube amps & cabs',
 best:['electric','bass'],vibes:['warm','aggressive','vintage','punchy'],
 params:[O('model','Amp',['Clean','Chime','Crunch','Lead','Bass'],0),P('gain','Gain',0,1,.45,'%'),P('bass','Bass',0,1,.5,'%'),P('mid','Mid',0,1,.5,'%'),P('treble','Treble',0,1,.55,'%'),P('pres','Presence',0,1,.5,'%'),
  O('cab','Cabinet',['1x12 open','2x12','4x12 closed','Bass 4x10','Direct'],1),P('room','Room',0,1,.15,'%'),P('master','Master',-24,12,0,'dB')],
 presets:{'Sparkle clean':{model:0,gain:.3,treble:.65,cab:0},'British chime':{model:1,gain:.55,mid:.6,cab:1},'Classic crunch':{model:2,gain:.55,cab:2},'Singing lead':{model:3,gain:.7,mid:.65,cab:2,room:.25},'Bass DI warm':{model:4,gain:.35,cab:3}},
 build(c,p){
  const i=G(c),hp=BQ(c,'highpass',80),pre=G(c),s1=shaper(c,'tube',2),b=BQ(c,'lowshelf',120),m=BQ(c,'peaking',700,.8),t=BQ(c,'highshelf',2500),g2=G(c),s2=shaper(c,'tube',1),pr=BQ(c,'highshelf',4500),
   c1=BQ(c,'highpass',80),c2=BQ(c,'peaking',120,1,3),c3=BQ(c,'peaking',2200,1.4,4),c4=BQ(c,'lowpass',5200,.9),c5=BQ(c,'lowpass',6500,.6),
   room=c.createConvolver(),rg=G(c,0),dry=G(c),o=G(c);
  room.buffer=makeIR(c,0,.45,6000);
  i.connect(hp);hp.connect(pre);pre.connect(s1);s1.connect(b);b.connect(m);m.connect(t);t.connect(g2);g2.connect(s2);s2.connect(pr);pr.connect(c1);c1.connect(c2);c2.connect(c3);c3.connect(c4);c4.connect(c5);
  c5.connect(dry);dry.connect(o);c5.connect(room);room.connect(rg);rg.connect(o);
  const M=[{hp:80,g:[0,18],k1:1.5,k2:0},{hp:90,g:[6,26],k1:2,k2:.6},{hp:110,g:[12,34],k1:2.6,k2:1.6},{hp:140,g:[20,46],k1:3,k2:3},{hp:30,g:[0,20],k1:1.5,k2:.4}];
  const CAB=[[90,1.5,3,2000,4,6200],[80,3,3.5,2200,4.5,5200],[70,4.5,4,2000,5,4500],[45,4,2,1200,3,3800],[20,0,0,2000,0,16000]];
  const apply=p=>{const md=M[p.model],cb=CAB[p.cab],gdb=md.g[0]+p.gain*(md.g[1]-md.g[0]);
   sm(c,hp.frequency,md.hp);sm(c,pre.gain,dB(gdb*.7));s1.curve=curve('tube',md.k1);
   sm(c,b.gain,(p.bass-.5)*(p.model===4?24:18));sm(c,m.gain,(p.mid-.5)*16);sm(c,t.gain,(p.treble-.5)*18);
   sm(c,g2.gain,dB(md.k2?gdb*.25:0));s2.curve=md.k2?curve('tube',1+md.k2):null;sm(c,pr.gain,(p.pres-.5)*12);
   sm(c,c1.frequency,cb[0]);sm(c,c2.gain,cb[1]);sm(c,c3.gain,cb[2]);sm(c,c3.frequency,cb[3]);sm(c,c4.frequency,cb[5]);sm(c,c5.frequency,Math.min(16000,cb[5]*1.25));
   sm(c,rg.gain,p.room*.7);sm(c,dry.gain,1-p.room*.25);sm(c,o.gain,dB(p.master-gdb*.32-6))};
  apply(p);return{input:i,output:o,set(k,v,pp){apply(pp)}};
 }});

// ---- Dust Box: lo-fi character (noise that follows the input, wobble, bits, tone)
function crackle(c){const sr=c.sampleRate,n=sr*4,b=c.createBuffer(2,n,sr);for(let ch=0;ch<2;ch++){const d=b.getChannelData(ch);let y=0;for(let i=0;i<n;i++){y+=.08*((Math.random()*2-1)-y);d[i]=y*.35}
  for(let k=0;k<36;k++){const j=Math.floor(Math.random()*(n-200)),a=(Math.random()*.7+.3)*(Math.random()<.5?-1:1);for(let m=0;m<120;m++)d[j+m]+=a*Math.exp(-m/14)*(m%2?-.6:1)}}return b}
def({id:'dust',name:'Dust Box',kind:'fx',cat:'Lo-Fi',color:'#C2A27C',glyph:'DUST',ui:'knobs',
 desc:'Instant vintage: vinyl crackle that follows your audio, tape wobble, bit crush and a rolled-off tone.',style:'Retro lo-fi colour machine',
 best:['keys','drums','vocal','pad','synth','acoustic'],vibes:['vintage','lofi','warm','dreamy'],
 params:[P('noise','Noise',0,1,.25,'%'),P('wobble','Wobble',0,1,.35,'%'),P('flutter','Flutter',0,1,.2,'%'),P('bits','Bits',4,16,16,'',{step:1}),P('tone','Tone',1500,20000,6500,'Hz',{log:1}),P('sat','Saturation',0,1,.3,'%'),P('mix','Mix',0,1,1,'%')],
 presets:{'Dusty keys':{noise:.3,wobble:.4,tone:5000,sat:.35},'Cassette':{noise:.15,wobble:.55,flutter:.4,tone:7000},'Crushed':{bits:7,tone:9000,noise:.1,wobble:.1},'Old radio':{tone:2800,noise:.4,sat:.6,bits:10}},
 build(c,p){
  const i=G(c),o=G(c),x=xfade(c,i,o),d=c.createDelay(.1),w1=lfo(c,.47),w2=lfo(c,6.1),g1=G(c,0),g2=G(c,0),sat=shaper(c,'tape',1),bit=c.createWaveShaper(),lp=BQ(c,'lowpass',6500,.6),hp=BQ(c,'highpass',60),dpost=G(c),
   ns=c.createBufferSource(),nh=BQ(c,'bandpass',2500,.5),ng=G(c,0),fol=follower(c,i,6),fg=G(c,0);
  d.delayTime.value=.008;w1.connect(g1);w2.connect(g2);g1.connect(d.delayTime);g2.connect(d.delayTime);
  i.connect(d);d.connect(sat);sat.connect(bit);bit.connect(lp);lp.connect(hp);hp.connect(dpost);dpost.connect(x.wet);
  ns.buffer=crackle(c);ns.loop=true;ns.start();ns.connect(nh);nh.connect(ng);fol.connect(fg);fg.connect(ng.gain);ng.connect(x.wet);
  const apply=p=>{sm(c,g1.gain,p.wobble*.0045);sm(c,g2.gain,p.flutter*.0006);sat.curve=curve('tape',1+p.sat*3.5);bit.curve=p.bits>=15.5?null:curve('bits',Math.round(p.bits));sm(c,lp.frequency,p.tone);sm(c,fg.gain,p.noise*2.2);sm(c,dpost.gain,dB(-4-p.sat*5));x.set(p.mix)};
  apply(p);return{input:i,output:o,set(k,v,pp){apply(pp)},stop(){[w1,w2,ns].forEach(s=>{try{s.stop()}catch(e){}})}};
 }});

// ---- Swell: automatic volume swells (the "volume knob" pad trick)
def({id:'swell',name:'Auto Swell',kind:'fx',cat:'Dynamics',color:'#93C5FD',glyph:'SWL',ui:'knobs',dsp:true,
 desc:'Fades every note in from silence, like riding a guitar volume knob. Turns picked notes into pads.',style:'Slow-gear / volume swell pedal',
 best:['electric','acoustic','keys','pad','synth'],vibes:['ambient','dreamy'],
 params:[P('sens','Sensitivity',0,1,.55,'%'),P('rise','Rise time',.05,3,.6,'s',{log:1}),P('mix','Mix',0,1,1,'%')],
 presets:{'Violin swell':{rise:.35,sens:.6},'Slow bloom':{rise:1.4,sens:.5},'Pad maker':{rise:2.2,sens:.45}},
 build(c,p,env){
  const i=G(c),o=G(c),x=xfade(c,i,o);let node=null;
  if(env.dsp){try{node=new AudioWorkletNode(c,'ef-swell',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2]})}catch(e){node=null}}
  if(node){i.connect(node);node.connect(x.wet)}else i.connect(x.wet);
  const apply=p=>{if(node){node.parameters.get('sens').value=p.sens;node.parameters.get('rise').value=p.rise}x.set(p.mix)};
  apply(p);return{input:i,output:o,set(k,v,pp){apply(pp)},pending:!node};
 }});

// ---- Tremolo / auto-pan
def({id:'trem',name:'Pulse Trem',kind:'fx',cat:'Modulation',color:'#FDE047',glyph:'TRM',ui:'knobs',
 desc:'Amp-style tremolo, auto-pan or harmonic vibrato, synced to your tempo.',style:'Vintage amp tremolo & harmonic vibrato',
 best:['electric','keys','synth','pad'],vibes:['vintage','dreamy','wide'],
 params:[O('mode','Mode',['Tremolo','Auto-pan','Harmonic'],0),O('sync','Sync',['Free',...SYNC.map(s=>s[0])],0),P('rate','Rate',.1,15,4,'Hz',{log:1}),P('depth','Depth',0,1,.5,'%'),O('shape','Shape',['Sine','Triangle','Square'],0)],
 presets:{'Surf trem':{mode:0,rate:6,depth:.6},'Slow pan':{mode:1,rate:.3,depth:.8},'Harmonic 60s':{mode:2,rate:3.5,depth:.6},'Eighth chop':{mode:0,sync:3,depth:.9,shape:2}},
 build(c,p,env){
  const i=G(c),o=G(c),l=lfo(c,4),lg=G(c,0),amp=G(c),pan=c.createStereoPanner?c.createStereoPanner():G(c),lo=BQ(c,'lowpass',800),hi=BQ(c,'highpass',800),lgn=G(c),hgn=G(c),lgi=G(c,0),hgi=G(c,0),hgi2=G(c,0),inv=G(c,-1);
  l.connect(lg);i.connect(amp);lg.connect(amp.gain);amp.connect(pan);if(pan.pan)l.connect(lgi);
  i.connect(lo);i.connect(hi);lo.connect(lgn);hi.connect(hgn);l.connect(hgi);hgi.connect(lgn.gain);l.connect(inv);inv.connect(hgi2);hgi2.connect(hgn.gain);
  const hmix=G(c,0),tmix=G(c,1);lgn.connect(hmix);hgn.connect(hmix);pan.connect(tmix);hmix.connect(o);tmix.connect(o);
  let lastShape=-1,lastMode=-1;
  const apply=p=>{if(p.shape!==lastShape){l.type=['sine','triangle','square'][p.shape];lastShape=p.shape}
   const rate=p.sync?1/syncSec(p.sync-1,env.bpm()):p.rate;sm(c,l.frequency,rate);
   if(p.mode!==lastMode){try{lgi.disconnect()}catch(e){}if(pan.pan&&p.mode===1)lgi.connect(pan.pan);lastMode=p.mode}
   const h=p.mode===2;sm(c,hmix.gain,h?1:0);sm(c,tmix.gain,h?0:1);
   if(p.mode===0){amp.gain.value=1-p.depth/2;sm(c,lg.gain,p.depth/2)}else{amp.gain.value=1;sm(c,lg.gain,0)}
   sm(c,lgi.gain,p.depth*.9);lgn.gain.value=1-p.depth*.5;hgn.gain.value=1-p.depth*.5;sm(c,hgi.gain,p.depth*.5);sm(c,hgi2.gain,p.depth*.5)};
  apply(p);return{input:i,output:o,set(k,v,pp){apply(pp)},retempo(pp){apply(pp)},stop(){l.stop()}};
 }});

// ---- Wide Doubler: stereo width + Haas double
def({id:'width',name:'Wide Doubler',kind:'fx',cat:'Utility',color:'#60A5FA',glyph:'WIDE',ui:'knobs',
 desc:'Makes parts wider or narrower, or fakes a double-tracked take.',style:'Stereo imager & artificial double tracking',
 best:['vocal','acoustic','electric','synth','pad','master'],vibes:['wide','huge','polished'],
 params:[P('width','Width',0,2,1.3,'x'),P('haas','Double',0,30,0,'ms'),P('mix','Mix',0,1,1,'%')],
 presets:{'Gentle widen':{width:1.25},'Vocal double':{width:1.2,haas:14,mix:.6},'Mono check':{width:0}},
 build(c,p){
  const i=G(c),o=G(c),x=xfade(c,i,o),sp=c.createChannelSplitter(2),mg=c.createChannelMerger(2),dl=c.createDelay(.05),dg=G(c),w=widthNode(c);
  i.connect(sp);sp.connect(mg,0,0);sp.connect(dl,1);dl.connect(mg,0,1);mg.connect(w.input);w.output.connect(x.wet);
  const apply=p=>{sm(c,dl.delayTime,p.haas/1000);w.set(p.width);x.set(p.mix)};apply(p);return{input:i,output:o,set(k,v,pp){apply(pp)}};
 }});

// ---- Vox Shift: pitch shifter / harmonizer
def({id:'shift',name:'Vox Shift',kind:'fx',cat:'Pitch',color:'#F87171',glyph:'PIT',ui:'knobs',
 desc:'Shift a voice or instrument up or down, or blend in an octave or harmony.',style:'Playful real-time pitch & harmony shifter',
 best:['vocal','electric','synth'],vibes:['huge','dreamy','aggressive'],
 params:[P('semi','Pitch',-12,12,0,'st',{step:1}),P('fine','Fine',-100,100,0,'ct'),P('mix','Mix',0,1,1,'%')],
 presets:{'Octave down':{semi:-12,mix:.5},'Fifth harmony':{semi:7,mix:.35},'Chipmunk':{semi:7,mix:1},'Thicken':{semi:0,fine:12,mix:.4}},
 build(c,p){
  const i=G(c),o=G(c),x=xfade(c,i,o),sh=shifter(c,0);i.connect(sh.input);sh.output.connect(x.wet);
  const apply=p=>{sh.set(p.semi+p.fine/100);x.set(p.mix)};apply(p);return{input:i,output:o,set(k,v,pp){apply(pp)},stop(){sh.stop()}};
 }});

/* ================= INSTRUMENTS ================= */
// Every instrument returns {output, note(midi,time,dur,vel,hold)->{end,release(),stop()}, set(k,v,p), stop()}.
const kill=(par,at)=>{if(par.cancelAndHoldAtTime)par.cancelAndHoldAtTime(at);else{par.cancelScheduledValues(at)}};

// ---- Concert Grand: additive piano with inharmonic partials, two-stage decay and hammer noise
def({id:'grand',name:'Concert Grand',kind:'inst',type:'synth',cat:'Piano',color:'#E8E2D0',glyph:'PNO',ui:'knobs',
 desc:'Rich acoustic piano with real string stretch, hammer noise and a natural two-stage decay.',style:'Deep-sampled concert grand feel, modeled instead of sampled',
 best:['keys'],vibes:['natural','warm','bright','polished'],
 params:[O('model','Piano',['Concert','Upright','Felt','Bright pop'],0),P('tone','Tone',0,1,.55,'%'),P('hammer','Hammer',0,1,.4,'%'),P('decay','Sustain',.3,2,1,'x'),P('rel','Damper',.05,1,.22,'s'),P('width','Stereo',0,1,.6,'%'),P('dyn','Dynamics',0,1,.6,'%'),P('tune','Tune',-50,50,0,'ct'),P('level','Level',0,1,.8,'%')],
 presets:{'Concert':{model:0},'Upright':{model:1,tone:.5,decay:.8},'Felt (soft)':{model:2,tone:.25,hammer:.6,rel:.35},'Bright pop':{model:3,tone:.8,hammer:.3},'Ballad':{model:0,tone:.42,decay:1.4,dyn:.75}},
 create(c,out,p0){
  let p=p0;const og=G(c,1),noise=noiseBuf(c);og.connect(out);
  return{output:og,set(k,v,pp){p=pp},stop(){},
   note(m,time,dur,vel,hold){
    const md=[{N:9,B:1,dec:1,br:0},{N:7,B:2.2,dec:.75,br:-.05},{N:6,B:1,dec:.9,br:-.35},{N:10,B:1,dec:.85,br:.25}][p.model],f0=mtof(m)*2**(p.tune/1200);
    const v=clamp(vel,.05,1)**(.6+p.dyn),bright=clamp(p.tone*.7+v*.45*p.dyn+md.br,0,1.2),T0=p.decay*md.dec*clamp(9*(130/f0)**.62,.45,14),B=.00012*md.B*(1+Math.max(0,m-40)/30);
    const vg=G(c,0),lp=BQ(c,'lowpass',Math.min(18000,p.model===2?1400+f0*2:f0*(6+bright*18)),.5),pan=c.createStereoPanner?c.createStereoPanner():G(c);
    if(pan.pan)pan.pan.value=clamp((m-64)/40,-1,1)*p.width;vg.connect(lp);lp.connect(pan);pan.connect(og);
    const oscs=[],N=Math.min(md.N,Math.floor(15000/f0));
    for(let n=1;n<=N;n++){
     const fn=n*f0*Math.sqrt(1+B*n*n),a=(1/n**(1.75-bright*.95))*(n===1?1:.9),tau=T0/(1+.55*(n-1)),g=G(c,0);
     g.gain.setValueAtTime(0,time);g.gain.linearRampToValueAtTime(a,time+.002);g.gain.setTargetAtTime(a*.32,time+.002,tau*.09);g.gain.setTargetAtTime(0,time+tau*.25,tau);
     const o=c.createOscillator();o.frequency.value=fn;o.connect(g);oscs.push(o);
     if(n<=3){const o2=c.createOscillator();o2.frequency.value=fn*(1+.00035*n*(p.model===1?2.5:1));o2.connect(g);oscs.push(o2)}
     g.connect(vg)}
    vg.gain.setValueAtTime(v*.16*p.level*(m<48?1.2:1),time);
    const hm=c.createBufferSource(),hb=BQ(c,'bandpass',clamp(f0*3,300,5000),.9),hg=G(c,0);hm.buffer=noise;hm.connect(hb);hb.connect(hg);hg.connect(lp);
    const ha=p.hammer*v*(p.model===2?.12:.22);hg.gain.setValueAtTime(ha,time);hg.gain.exponentialRampToValueAtTime(.0005,time+.018+(p.model===2?.02:0));hm.start(time,Math.random()*1.5,.06);
    const natural=time+T0*4.5,offAt=(t,rt)=>{kill(vg.gain,t);vg.gain.setTargetAtTime(0,t,rt)},rt=m>=89?T0:p.rel/3;
    let end=natural;if(!hold){const e=time+Math.max(dur,.03);if(e<natural){offAt(e,rt);end=Math.min(natural,e+rt*6)}}
    oscs.forEach(o=>{o.start(time);o.stop(end+.05)});
    return{end:end+.05,release(){const n=c.currentTime;offAt(n,rt);oscs.forEach(o=>{try{o.stop(n+rt*6+.05)}catch(e){}})},stop(){const n=c.currentTime;offAt(n,.01);oscs.forEach(o=>{try{o.stop(n+.06)}catch(e){}})}};
   }};
 }});

// ---- Tines: FM electric piano
def({id:'tines',name:'Tines EP',kind:'inst',type:'synth',cat:'Electric piano',color:'#FCA5A5',glyph:'EP',ui:'knobs',
 desc:'Bell-like electric piano with bark when you dig in, plus built-in stereo tremolo and amp grit.',style:'Vintage tine & reed electric pianos',
 best:['keys'],vibes:['warm','vintage','dreamy','smooth'],
 params:[O('model','Model',['Suitcase','Stage','Reed','Bell keys','Ballad FM'],0),P('bell','Bell',0,1,.45,'%'),P('bark','Bark',0,1,.5,'%'),P('decay','Decay',.3,2,1,'x'),P('trate','Trem rate',.5,9,4.5,'Hz',{log:1}),P('tdepth','Trem depth',0,1,.35,'%'),P('tone','Tone',1000,12000,5000,'Hz',{log:1}),P('drive','Drive',0,1,.15,'%'),P('level','Level',0,1,.8,'%')],
 presets:{'Suitcase':{model:0},'Stage 73':{model:1,tdepth:0,bark:.6},'Reed buzz':{model:2,bark:.75,drive:.35,tdepth:.25,trate:5.5},'Bell keys':{model:3,bell:.75},'Ballad FM':{model:4,bell:.6,tone:8000,tdepth:.15},'Lo-fi tines':{model:0,tone:2600,drive:.3,tdepth:.5,trate:3.5}},
 create(c,out,p0){
  let p=p0;const inG=G(c),sh=shaper(c,'tube',1),lp=BQ(c,'lowpass',5000,.5),pan=c.createStereoPanner?c.createStereoPanner():G(c),amp=G(c),l=lfo(c,4.5),lp2=G(c,0),la=G(c,0);
  inG.connect(sh);sh.connect(lp);lp.connect(amp);amp.connect(pan);pan.connect(out);l.connect(lp2);l.connect(la);if(pan.pan)lp2.connect(pan.pan);la.connect(amp.gain);
  const apply=p=>{sh.curve=curve('tube',1+p.drive*4);sm(c,lp.frequency,p.tone);sm(c,l.frequency,p.trate);const reed=p.model===2;sm(c,lp2.gain,reed?0:p.tdepth*.85);amp.gain.value=reed?1-p.tdepth*.3:1;sm(c,la.gain,reed?p.tdepth*.3:0)};apply(p);
  return{output:pan,set(k,v,pp){p=pp;apply(p)},stop(){l.stop()},
   note(m,time,dur,vel,hold){
    const f=mtof(m),v=clamp(vel,.05,1),M=[{r2:14,c2:1,i1:1},{r2:14,c2:1,i1:1.2},{r2:3,c2:1,i1:1.8,tri:1},{r2:3.5,c2:1,i1:.6},{r2:14,c2:2,i1:.8}][p.model];
    const T=p.decay*clamp(3.4*(260/f)**.5,.6,9),vg=G(c,0),c1=c.createOscillator(),m1=c.createOscillator(),i1=G(c,0),c2=c.createOscillator(),m2=c.createOscillator(),i2=G(c,0),g2=G(c,.5);
    c1.frequency.value=f;m1.frequency.value=f;c2.frequency.value=f*M.c2*1.0006;m2.frequency.value=f*M.r2;if(M.tri)c1.type='triangle';
    m1.connect(i1);i1.connect(c1.frequency);m2.connect(i2);i2.connect(c2.frequency);c1.connect(vg);c2.connect(g2);g2.connect(vg);vg.connect(inG);
    const ix1=f*M.i1*(.4+p.bark*2.6*v),ix2=f*p.bell*(.6+1.8*v);
    i1.gain.setValueAtTime(ix1,time);i1.gain.setTargetAtTime(ix1*.18,time,.35*p.decay);i2.gain.setValueAtTime(ix2,time);i2.gain.setTargetAtTime(0,time,.06+.05*(1-v));
    g2.gain.setValueAtTime(.5*(p.model===3?1.4:.6),time);
    const pk=v*.18*p.level;vg.gain.setValueAtTime(0,time);vg.gain.linearRampToValueAtTime(pk,time+.003);vg.gain.setTargetAtTime(0,time+.003,T);
    const oscs=[c1,m1,c2,m2],natural=time+T*5,rt=.09;let end=natural;
    if(!hold){const e=time+Math.max(dur,.03);if(e<natural){kill(vg.gain,e);vg.gain.setTargetAtTime(0,e,rt);end=e+rt*6}}
    oscs.forEach(o=>{o.start(time);o.stop(end+.05)});
    return{end:end+.05,release(){const n=c.currentTime;kill(vg.gain,n);vg.gain.setTargetAtTime(0,n,rt);oscs.forEach(o=>{try{o.stop(n+rt*6+.05)}catch(e){}})},stop(){const n=c.currentTime;kill(vg.gain,n);vg.gain.setTargetAtTime(0,n,.01);oscs.forEach(o=>{try{o.stop(n+.06)}catch(e){}})}};
   }};
 }});

// ---- Nova: wavetable synth
export const TABLES=['Saw','Square / PWM','Triangle','Sine + FM','Analog stack','Digital','Vocal Ah','Vocal Oo','Glass','Organ','Growl'];
const WAVES=new WeakMap();
function tableWave(c,tab,pos){
  let m=WAVES.get(c);if(!m){m=new Map();WAVES.set(c,m)}
  const fr=Math.round(clamp(pos,0,1)*7),key=tab+'|'+fr;if(m.has(key))return m.get(key);
  const H=64,re=new Float32Array(H+1),im=new Float32Array(H+1),q=fr/7;
  const form=(n,f1,f2,f3)=>{const g=x=>Math.exp(-((n-x)**2)/(2*1.6**2));return .25/n+g(f1)+.7*g(f2)+.35*g(f3)};
  for(let n=1;n<=H;n++){let a=0;
   switch(tab){
    case 0:a=1/n*(1+q*2.5*Math.exp(-((n-(4+q*18))**2)/8));break;
    case 1:{const d=.5-q*.45;a=Math.abs(2/(n*Math.PI)*Math.sin(n*Math.PI*d))*1.6;break}
    case 2:a=n%2?(1/(n*n))*(1-q)+q/n:q/n*.6;break;
    case 3:a=n===1?1:q*Math.exp(-n*(1.6-q))*(n<6?1.4:1);break;
    case 4:a=1/n*(1+.35*Math.sin(n*(.7+q*2)))+(n%2?(1/n)*.4:0);break;
    case 5:a=(n%2?1:.15)*Math.exp(-n*(.22-q*.18))*(1+(n%(3+Math.round(q*5))===0?1.5:0));break;
    case 6:a=form(n,3+q*2,6+q*3,12);break;
    case 7:a=form(n,2,3.2+q*2,8+q*4)*.9;break;
    case 8:a=[1,3,7,12,19,26,33].includes(n)?1/(1+n*.25*(1-q)):(q*.02);break;
    case 9:a=[1,2,3,4,6,8,10,12,16].includes(n)?[1,.8,.6,.5,.4,.3,.25,.2,.15][[1,2,3,4,6,8,10,12,16].indexOf(n)]*(n>4?q*1.5+.2:1):0;break;
    case 10:a=1/n*Math.abs(Math.cos(n*Math.PI*(.12+q*.3)))*(1+(n<8?q:0));break;
   }
   im[n]=a}
  const w=c.createPeriodicWave(re,im);m.set(key,w);return w;
}
def({id:'nova',name:'Nova Wavetable',kind:'inst',type:'synth',cat:'Synth',color:'#8B5CF6',glyph:'WT',ui:'knobs',
 desc:'Two wavetable oscillators with unison, sub, noise, a drivable filter with envelope, and an LFO. Leads, plucks, basses, pads.',style:'Modern wavetable powerhouse synth',
 best:['synth','bass','pad'],vibes:['huge','bright','aggressive','wide','polished'],
 params:[O('aTab','A table',TABLES,0,{g:'Osc A'}),P('aPos','A position',0,1,0,'%',{g:'Osc A'}),P('aOct','A octave',-2,2,0,'',{step:1,g:'Osc A'}),P('aSemi','A semi',-12,12,0,'st',{step:1,g:'Osc A'}),P('aLvl','A level',0,1,.8,'%',{g:'Osc A'}),P('aUni','A unison',1,7,3,'',{step:1,g:'Osc A'}),P('aDet','A detune',0,1,.25,'%',{g:'Osc A'}),
  O('bTab','B table',TABLES,1,{g:'Osc B'}),P('bPos','B position',0,1,.3,'%',{g:'Osc B'}),P('bOct','B octave',-2,2,0,'',{step:1,g:'Osc B'}),P('bSemi','B semi',-12,12,0,'st',{step:1,g:'Osc B'}),P('bLvl','B level',0,1,.35,'%',{g:'Osc B'}),P('bUni','B unison',1,7,1,'',{step:1,g:'Osc B'}),P('bDet','B detune',0,1,.2,'%',{g:'Osc B'}),
  P('sub','Sub',0,1,0,'%',{g:'Sub / noise'}),P('noise','Noise',0,1,0,'%',{g:'Sub / noise'}),P('spread','Stereo',0,1,.6,'%',{g:'Sub / noise'}),P('glide','Glide',0,.5,0,'s',{g:'Sub / noise'}),
  O('fType','Filter',['LP 12','LP 24','Band','High','Notch'],1,{g:'Filter'}),P('cut','Cutoff',40,18000,2200,'Hz',{log:1,g:'Filter'}),P('res','Resonance',0,1,.25,'%',{g:'Filter'}),P('fDrive','Drive',0,1,.1,'%',{g:'Filter'}),P('fEnv','Env amount',-1,1,.35,'',{g:'Filter'}),P('fKey','Key track',0,1,.3,'%',{g:'Filter'}),
  P('aA','Attack',.001,4,.005,'s',{log:1,g:'Amp env'}),P('aD','Decay',.01,4,.4,'s',{log:1,g:'Amp env'}),P('aS','Sustain',0,1,.7,'%',{g:'Amp env'}),P('aR','Release',.01,6,.3,'s',{log:1,g:'Amp env'}),
  P('fA','F attack',.001,4,.005,'s',{log:1,g:'Filter env'}),P('fD','F decay',.01,4,.5,'s',{log:1,g:'Filter env'}),P('fS','F sustain',0,1,.25,'%',{g:'Filter env'}),P('fR','F release',.01,6,.4,'s',{log:1,g:'Filter env'}),
  P('lRate','LFO rate',.05,20,3,'Hz',{log:1,g:'LFO'}),P('lDepth','LFO depth',0,1,0,'%',{g:'LFO'}),O('lTarget','LFO to',['Cutoff','Pitch','Amp','Pan'],0,{g:'LFO'}),P('level','Level',0,1,.7,'%',{g:'LFO'})],
 presets:{
  'Supersaw lead':{aTab:0,aUni:7,aDet:.45,bLvl:.3,bTab:0,bOct:1,cut:5200,res:.15,fEnv:.2,aR:.25,spread:1},
  'Glass pluck':{aTab:8,aPos:.3,bTab:2,bLvl:.25,cut:1800,fEnv:.7,fD:.25,fS:0,aD:.5,aS:0,aR:.35,aUni:2,aDet:.12},
  'Future pad':{aTab:6,aPos:.4,aUni:5,aDet:.3,bTab:0,bLvl:.25,bUni:3,cut:1400,fEnv:.25,aA:.9,aR:2.5,fA:1.2,fD:2,lDepth:.25,lRate:.2,spread:1},
  'Wobble bass':{aTab:10,aPos:.5,aOct:-1,aUni:2,sub:.6,cut:700,res:.45,fDrive:.6,lDepth:.7,lRate:2,fEnv:.1,aR:.1},
  'Vocal lead':{aTab:6,aPos:.6,bTab:7,bLvl:.4,cut:3500,fEnv:.15,aUni:3,aDet:.18,glide:.06,lTarget:1,lDepth:.08,lRate:5.5},
  'Deep sub bass':{aTab:3,aOct:-1,aUni:1,sub:.7,bLvl:0,cut:600,fEnv:.15,aD:.6,aS:.8,aR:.12},
  'Retro brass':{aTab:0,aUni:3,aDet:.18,bTab:1,bPos:.4,bLvl:.45,cut:900,fEnv:.75,fA:.06,fD:.6,fS:.35,aA:.05}},
 create(c,out,p0){
  let p=p0,lastF=0;const og=G(c),pan=c.createStereoPanner?c.createStereoPanner():G(c),l=lfo(c,3),lCut=G(c,0),lPitch=G(c,0),lAmp=G(c,0),lPan=G(c,0),noise=noiseBuf(c);
  og.connect(pan);pan.connect(out);l.connect(lCut);l.connect(lPitch);l.connect(lAmp);l.connect(lPan);if(pan.pan)lPan.connect(pan.pan);
  const apply=p=>{sm(c,l.frequency,p.lRate);const d=p.lDepth,t=p.lTarget;sm(c,lCut.gain,t===0?d*3600:0);sm(c,lPitch.gain,t===1?d*100:0);sm(c,lAmp.gain,t===2?d*.5:0);sm(c,lPan.gain,t===3?d:0);sm(c,og.gain,p.level)};apply(p);
  return{output:pan,set(k,v,pp){p=pp;apply(p)},stop(){l.stop()},
   note(m,time,dur,vel,hold){
    const undo=[],v=clamp(vel,.05,1),mg=c.createChannelMerger(2),dr=shaper(c,'tape',1+p.fDrive*4),f1=BQ(c,'lowpass',p.cut),f2=BQ(c,'lowpass',p.cut),amp=G(c,0),trem=G(c,1),oscs=[];
    const ty=['lowpass','lowpass','bandpass','highpass','notch'][p.fType];f1.type=ty;f2.type=p.fType===1?ty:'allpass';const Q=.5+p.res*(p.fType===1?8:14);f1.Q.value=Q;f2.Q.value=p.fType===1?Q:.5;
    mg.connect(dr);dr.connect(f1);f1.connect(f2);f2.connect(amp);amp.connect(trem);trem.connect(og);lAmp.connect(trem.gain);lCut.connect(f1.detune);lCut.connect(f2.detune);undo.push(()=>lAmp.disconnect(trem.gain),()=>lCut.disconnect(f1.detune),()=>lCut.disconnect(f2.detune),()=>trem.disconnect());
    const base=mtof(m),fk=p.cut*2**(p.fKey*(m-60)/12);[f1,f2].forEach(f=>f.frequency.value=clamp(fk,30,19000));
    const osc=(tab,pos,oct,semi,lvl,uni,det)=>{if(lvl<=0)return;const f=base*2**(oct+semi/12),wave=tableWave(c,tab,pos),u=Math.round(uni);
     for(let k=0;k<u;k++){const o=c.createOscillator(),g=G(c,lvl*.45/Math.sqrt(u)),pos2=u>1?k/(u-1)*2-1:0;o.setPeriodicWave(wave);o.detune.value=pos2*det*45+(Math.random()-.5)*2;
      if(p.glide>0&&lastF){o.frequency.setValueAtTime(lastF*f/base,time);o.frequency.exponentialRampToValueAtTime(f,time+p.glide)}else o.frequency.value=f;
      lPitch.connect(o.detune);undo.push(()=>lPitch.disconnect(o.detune));o.connect(g);const side=pos2*p.spread;if(side<-.15)g.connect(mg,0,0);else if(side>.15)g.connect(mg,0,1);else{g.connect(mg,0,0);g.connect(mg,0,1)}oscs.push(o)}};
    osc(p.aTab,p.aPos,p.aOct,p.aSemi,p.aLvl,p.aUni,p.aDet);osc(p.bTab,p.bPos,p.bOct,p.bSemi,p.bLvl,p.bUni,p.bDet);
    if(p.sub>0){const o=c.createOscillator(),g=G(c,p.sub*.35);o.frequency.value=base*2**(p.aOct-1);o.connect(g);g.connect(mg,0,0);g.connect(mg,0,1);oscs.push(o)}
    if(p.noise>0){const n=c.createBufferSource(),g=G(c,p.noise*.15);n.buffer=noise;n.loop=true;n.connect(g);g.connect(mg,0,0);g.connect(mg,0,1);oscs.push(n)}
    lastF=base;
    const pk=v*.5,A=p.aA,D=p.aD,Sus=p.aS,R=p.aR,ga=amp.gain;ga.setValueAtTime(0,time);ga.linearRampToValueAtTime(pk,time+A);ga.setTargetAtTime(pk*Sus,time+A,D/3+.001);
    const env=p.fEnv*6*1200*(.5+v*.5);[f1,f2].forEach(f=>{f.detune.setValueAtTime(0,time);f.detune.linearRampToValueAtTime(env,time+p.fA);f.detune.setTargetAtTime(env*p.fS,time+p.fA,p.fD/3+.001)});
    const off=t=>{kill(ga,t);ga.setTargetAtTime(0,t,R/4+.001);[f1,f2].forEach(f=>{kill(f.detune,t);f.detune.setTargetAtTime(0,t,p.fR/4+.001)})};
    let end=time+30;if(!hold){const e=Math.max(time+dur,time+Math.min(A,Math.max(dur,.005))+.005);off(e);end=e+R*1.6+.05}
    oscs.forEach(o=>{o.start(time);o.stop(end)});if(oscs[0])oscs[0].onended=()=>undo.forEach(f=>{try{f()}catch(e){}});
    return{end,release(){const n=c.currentTime;off(n);oscs.forEach(o=>{try{o.stop(n+R*1.6+.05)}catch(e){}})},stop(){const n=c.currentTime;kill(ga,n);ga.setTargetAtTime(0,n,.01);oscs.forEach(o=>{try{o.stop(n+.06)}catch(e){}})}};
   }};
 }});

// ---- Sub Station: mono bass synth (808, reese, acid, round analog, pure sub)
def({id:'sub',name:'Sub Station',kind:'inst',type:'synth',cat:'Bass',color:'#3B82F6',glyph:'BASS',ui:'knobs',
 desc:'Monophonic bass engine: long 808s, growling reese, squelchy acid and round analog lows. Overlapping notes glide.',style:'Dedicated bass synth / 808 module',
 best:['bass'],vibes:['huge','punchy','aggressive','warm'],
 params:[O('mode','Engine',['808','Reese','Acid','Round analog','Pure sub'],0),P('cut','Cutoff',40,8000,700,'Hz',{log:1}),P('res','Resonance',0,1,.3,'%'),P('env','Env amount',0,1,.5,'%'),P('decay','Env decay',.05,3,.4,'s',{log:1}),
  P('drive','Drive',0,1,.3,'%'),P('glide','Glide',0,.5,.06,'s'),P('punch','Punch',0,1,.5,'%'),P('length','808 length',.1,4,1.2,'s',{log:1}),P('subLvl','Sub',0,1,.35,'%'),P('level','Level',0,1,.7,'%')],
 presets:{'808 long':{mode:0,length:1.8,drive:.35,punch:.5},'808 punchy':{mode:0,length:.6,drive:.55,punch:.8},'Reese growl':{mode:1,cut:900,res:.25,drive:.4,env:.2},'Acid squelch':{mode:2,cut:350,res:.8,env:.75,decay:.25,drive:.3,glide:.08},'Moog round':{mode:3,cut:600,res:.3,env:.45,decay:.35},'Pure sub':{mode:4,cut:300,drive:.1}},
 create(c,out,p0){
  let p=p0,last=null;const og=G(c),sh=shaper(c,'tape',1);sh.connect(og);og.connect(out);
  const apply=p=>{sh.curve=curve('tape',1+p.drive*5);sm(c,og.gain,p.level*dB(-p.drive*5))};apply(p);
  return{output:og,set(k,v,pp){p=pp;apply(p)},stop(){},
   note(m,time,dur,vel,hold){
    const v=clamp(vel,.05,1),f=mtof(m),md=p.mode,vg=G(c,0),oscs=[],from=last&&last.end>time+.002?last.f:0;
    if(last&&last.end>time)last.cut(time);
    const glideTo=(o,mul=1)=>{if(from&&p.glide>0){o.frequency.setValueAtTime(from*mul,time);o.frequency.exponentialRampToValueAtTime(f*mul,time+p.glide)}else o.frequency.setValueAtTime(f*mul,time)};
    let tail=vg,end;
    if(md===0){const o=c.createOscillator();glideTo(o);if(!from){o.frequency.setValueAtTime(f*(1+p.punch*3),time);o.frequency.exponentialRampToValueAtTime(f,time+.035+p.punch*.03)}
     const ck=c.createOscillator(),cg=G(c,0);ck.type='square';ck.frequency.value=f*8;cg.gain.setValueAtTime(p.punch*.25*v,time);cg.gain.exponentialRampToValueAtTime(.0005,time+.012);ck.connect(cg);cg.connect(vg);
     o.connect(vg);oscs.push(o,ck);vg.connect(sh)}
    else{
     const f1=BQ(c,'lowpass',p.cut,.5+p.res*(md===2?17:9)),f2=BQ(c,'lowpass',p.cut,.5+p.res*(md===2?6:3));vg.connect(f1);f1.connect(f2);f2.connect(sh);
     const add=(type,mul,det,g)=>{const o=c.createOscillator(),gg=G(c,g);o.type=type;glideTo(o,mul);o.detune.value=det;o.connect(gg);gg.connect(vg);oscs.push(o)};
     if(md===1){add('sawtooth',1,-14,.35);add('sawtooth',1,14,.35);add('sawtooth',.5,0,.2)}
     else if(md===2)add(v>.8?'square':'sawtooth',1,0,.55);
     else if(md===3){add('sawtooth',1,-4,.3);add('sawtooth',1,5,.3);add('square',.5,0,.25)}
     else{add('sine',1,0,.7);add('triangle',1,0,.2)}
     if(p.subLvl>0&&md!==4)add('sine',.5,0,p.subLvl*.5);
     const acc=md===2&&v>.8?1.6:1,ev=p.env*4.5*1200*acc;[f1,f2].forEach(fl=>{fl.detune.setValueAtTime(ev,time);fl.detune.setTargetAtTime(0,time,p.decay/2.5)})}
    const pk=v*(md===0?.6:.5),A=md===0?.002:.004;vg.gain.setValueAtTime(0,time);vg.gain.linearRampToValueAtTime(pk,time+A);
    const R=md===0?.06:.05;
    if(md===0){vg.gain.setTargetAtTime(0,time+A,p.length/3.2);end=time+p.length*1.6}else{vg.gain.setTargetAtTime(pk*.85,time+A,.3);end=time+30}
    const off=t=>{kill(vg.gain,t);vg.gain.setTargetAtTime(0,t,R/3)};
    if(!hold){const e=time+Math.max(dur,.03);if(md===0)end=Math.min(end,time+Math.max(dur,p.length)*1.2+.2);else{off(e);end=e+R*3}}
    oscs.forEach(o=>{o.start(time);o.stop(end+.05)});
    const me={f,end:end+.05,cut(t){off(t);oscs.forEach(o=>{try{o.stop(t+.08)}catch(e){}});me.end=t},release(){const n=c.currentTime;if(md===0)return;off(n);oscs.forEach(o=>{try{o.stop(n+R*3+.05)}catch(e){}})},stop(){const n=c.currentTime;kill(vg.gain,n);vg.gain.setTargetAtTime(0,n,.01);oscs.forEach(o=>{try{o.stop(n+.06)}catch(e){}})}};
    last=me;return me;
   }};
 }});

// ---- Atmos: strings, choirs and pads
def({id:'atmos',name:'Atmos Pads',kind:'inst',type:'synth',cat:'Pads & strings',color:'#14B8A6',glyph:'PAD',ui:'knobs',
 desc:'Ensemble strings, airy choir and evolving pads with slow motion and delayed vibrato.',style:'Cinematic pad & ensemble engine',
 best:['pad','keys','synth'],vibes:['ambient','dreamy','wide','huge','warm'],
 params:[O('src','Source',['Strings','Choir','Glass','Warm pad','Dark drone','Brass pad'],0),P('atk','Attack',.01,6,.7,'s',{log:1}),P('rel','Release',.05,10,1.8,'s',{log:1}),P('bright','Brightness',0,1,.5,'%'),
  P('motion','Motion',0,1,.35,'%'),P('rate','Motion rate',.02,4,.18,'Hz',{log:1}),P('vib','Vibrato',0,1,.25,'%'),P('air','Air',0,1,.2,'%'),P('ens','Ensemble',0,1,.5,'%'),P('width','Width',0,1,.85,'%'),P('level','Level',0,1,.6,'%')],
 presets:{'Lush strings':{src:0,atk:.5,rel:1.5,bright:.55,vib:.35},'Choir aah':{src:1,atk:.8,bright:.45,air:.35},'Glass pad':{src:2,atk:1.2,rel:3,motion:.5,air:.3},'Warm analog pad':{src:3,atk:.9,rel:2.5,bright:.35,motion:.4},'Dark drone':{src:4,atk:3,rel:6,bright:.2,motion:.6,rate:.06},'Brass section':{src:5,atk:.08,rel:.5,bright:.6,vib:.2}},
 create(c,out,p0){
  let p=p0;const og=G(c),w=widthNode(c),l=lfo(c,.18),lg=G(c,0),vb=lfo(c,5.4),noise=noiseBuf(c);og.connect(w.input);w.output.connect(out);l.connect(lg);
  const apply=p=>{sm(c,l.frequency,p.rate);sm(c,lg.gain,p.motion*2400);w.set(p.width*1.3);sm(c,og.gain,p.level)};apply(p);
  return{output:w.output,set(k,v,pp){p=pp;apply(p)},stop(){l.stop();vb.stop()},
   note(m,time,dur,vel,hold){
    const undo=[],v=clamp(vel,.1,1),f=mtof(m),s=p.src,mg=c.createChannelMerger(2),vg=G(c,0),vibG=G(c,0),oscs=[];
    const types=[['sawtooth','sawtooth'],['sawtooth','sawtooth'],['sine','triangle'],['sawtooth','triangle'],['square','sawtooth'],['sawtooth','square']][s];
    const N=5;for(let k=0;k<N;k++){const o=c.createOscillator(),g=G(c,.22/Math.sqrt(N)),x=k/(N-1)*2-1;o.type=types[k%2];o.frequency.value=f*(s===4&&k===4?.5:1)*(s===2&&k===3?2:1);o.detune.value=x*p.ens*24;vibG.connect(o.detune);o.connect(g);
     if(x<-.2)g.connect(mg,0,0);else if(x>.2)g.connect(mg,0,1);else{g.connect(mg,0,0);g.connect(mg,0,1)}oscs.push(o)}
    vb.connect(vibG);undo.push(()=>vb.disconnect(vibG));vibG.gain.setValueAtTime(0,time);vibG.gain.linearRampToValueAtTime(p.vib*16,time+.6+p.atk*.5);
    let tail;
    if(s===1){const sum=G(c);[[800,6,1],[1150,7,.6],[2900,9,.3]].forEach(([fr,q,a])=>{const b=BQ(c,'bandpass',fr*(1+p.bright*.25),q),g=G(c,a*5);mg.connect(b);b.connect(g);g.connect(sum)});tail=sum}
    else{const lp=BQ(c,'lowpass',clamp((300+p.bright*5500)*(s===4?.5:1)*2**((m-60)/24),120,16000),s===5?1.4:.8);lg.connect(lp.detune);undo.push(()=>lg.disconnect(lp.detune));mg.connect(lp);tail=lp;
     if(s===5){lp.detune.setValueAtTime(-1200,time);lp.detune.linearRampToValueAtTime(600,time+Math.max(.08,p.atk));lp.detune.setTargetAtTime(0,time+p.atk,.3)}}
    tail.connect(vg);vg.connect(og);
    if(p.air>0){const n=c.createBufferSource(),hp=BQ(c,'highpass',6500),g=G(c,p.air*.06);n.buffer=noise;n.loop=true;n.connect(hp);hp.connect(g);g.connect(vg);oscs.push(n)}
    const pk=v*1.6*(s===4?1.8:1);vg.gain.setValueAtTime(0,time);vg.gain.linearRampToValueAtTime(pk,time+p.atk);
    const R=p.rel,off=t=>{kill(vg.gain,t);vg.gain.setTargetAtTime(0,t,R/4)};let end=time+60;
    if(!hold){const e=time+Math.max(dur,.05);off(e);end=e+R*1.6+.05}
    oscs.forEach(o=>{o.start(time);o.stop(end)});oscs[0].onended=()=>undo.forEach(f=>{try{f()}catch(e){}});
    return{end,release(){const n=c.currentTime;off(n);oscs.forEach(o=>{try{o.stop(n+R*1.6+.05)}catch(e){}})},stop(){const n=c.currentTime;kill(vg.gain,n);vg.gain.setTargetAtTime(0,n,.02);oscs.forEach(o=>{try{o.stop(n+.1)}catch(e){}})}};
   }};
 }});

// ---- String Theory: physical-model plucked strings (Karplus-Strong in our DSP worklet)
const STRUM=[{n:'Nylon',s:.42,t60:3.2,body:[[110,5],[230,4],[2600,-2]],lp:6500},{n:'Steel acoustic',s:.22,t60:5,body:[[100,4],[200,3],[3200,2]],lp:11000},{n:'Clean electric',s:.28,t60:6,body:null,lp:5500},
 {n:'Harp',s:.18,t60:7,body:[[180,3]],lp:12000,ring:1},{n:'Koto',s:.12,t60:2.4,body:[[300,3],[1800,3]],lp:12000},{n:'Muted pluck',s:.5,t60:.25,body:[[140,3]],lp:3000}];
def({id:'strum',name:'String Theory',kind:'inst',type:'synth',cat:'Guitar & plucks',color:'#D9A066',glyph:'GTR',ui:'knobs',dsp:true,
 desc:'Physically modeled strings: nylon and steel guitars, clean electric, harp, koto. Chords are strummed automatically.',style:'Modeled acoustic & electric guitar',
 best:['acoustic','electric','keys'],vibes:['natural','warm','intimate','bright'],
 params:[O('model','Model',STRUM.map(s=>s.n),0),P('bright','Brightness',0,1,.5,'%'),P('decay','Sustain',0,1,.6,'%'),P('pos','Pick position',.05,.5,.22,'%'),P('body','Body',0,1,.6,'%'),
  P('strum','Strum',0,80,18,'ms'),P('human','Humanize',0,1,.25,'%'),P('width','Stereo',0,1,.5,'%'),P('level','Level',0,1,.8,'%')],
 presets:{'Nylon fingerstyle':{model:0,bright:.45,strum:12},'Steel strum':{model:1,bright:.6,strum:28},'Clean electric':{model:2,bright:.5,body:0},'Harp glissando':{model:3,strum:45,decay:.8},'Koto':{model:4,bright:.75},'Muted pluck':{model:5,decay:.35,bright:.4,level:1}},
 create(c,out,p0,env){
  let p=p0,node=null,events=[];const og=G(c),hp=BQ(c,'highpass',70),b1=BQ(c,'peaking',110,1.2),b2=BQ(c,'peaking',230,1.4),b3=BQ(c,'peaking',2600,1),lp=BQ(c,'lowpass',8000,.6);
  hp.connect(b1);b1.connect(b2);b2.connect(b3);b3.connect(lp);lp.connect(og);og.connect(out);
  const mk=opts=>{try{node=new AudioWorkletNode(c,'ef-ks',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2],processorOptions:opts||{}});node.connect(hp)}catch(e){node=null}};
  if(env.dsp&&!env.offline)mk();
  const apply=p=>{const M=STRUM[p.model],bd=M.body||[];[b1,b2,b3].forEach((b,k)=>{const x=bd[k];sm(c,b.frequency,x?x[0]:1000);sm(c,b.gain,x?x[1]*p.body*1.4:0)});sm(c,lp.frequency,M.lp*(.6+p.bright*.6));sm(c,og.gain,p.level*.85*(p.model===5?2.2:1))};apply(p);
  const chord={};let fbVoices=[];
  return{output:og,pending:env.dsp?false:true,set(k,v,pp){p=pp;apply(p)},
   flush(){if(env.offline&&env.dsp){mk({events});events=[]}},
   stop(){if(node)node.port.postMessage({type:'allOff'});fbVoices.forEach(s=>{try{s.stop()}catch(e){}})},
   note(m,time,dur,vel,hold){
    const key=Math.round(time*200),k=chord[key]=(chord[key]||0)+1,keys=Object.keys(chord);if(keys.length>64)delete chord[keys[0]];
    const M=STRUM[p.model],hu=p.human,t=time+(k-1)*p.strum/1000+(hu?(Math.random()*.012*hu):0),v=clamp(vel*(1-hu*.15+Math.random()*hu*.3),.05,1);
    const ev={type:'on',when:t,midi:m,vel:v,dur:hold?999:Math.max(.05,dur),s:clamp(M.s+(.5-p.bright)*.3,.05,.5),t60:M.t60*(.35+p.decay*1.3),pos:p.pos,ring:M.ring?1:0,pan:clamp((m-60)/30,-1,1)*p.width,id:Math.random()};
    if(node){node.port.postMessage(ev);const end=t+(hold?60:Math.max(.05,dur)+(M.ring?ev.t60:.4));
     return{end,release(){node.port.postMessage({type:'off',id:ev.id,when:c.currentTime})},stop(){node.port.postMessage({type:'off',id:ev.id,when:c.currentTime,hard:1})}}}
    if(env.offline&&env.dsp){events.push(ev);return{end:t+dur+1,release(){},stop(){}}}
    // fallback until the DSP module has loaded: a simple filtered pluck
    const o=c.createOscillator(),g=G(c,0),f=BQ(c,'lowpass',mtof(m)*6,1);o.type='triangle';o.frequency.value=mtof(m);o.connect(f);f.connect(g);g.connect(hp);
    g.gain.setValueAtTime(v*.3,t);g.gain.setTargetAtTime(0,t,ev.t60/6);f.frequency.setTargetAtTime(mtof(m)*1.5,t,.15);o.start(t);o.stop(t+ev.t60);fbVoices.push(o);if(fbVoices.length>40)fbVoices.shift();
    return{end:t+ev.t60,release(){const n=c.currentTime;kill(g.gain,n);g.gain.setTargetAtTime(0,n,.05)},stop(){try{o.stop()}catch(e){}}};
   }};
 }});

// ---- Drawbar: tonewheel organ with percussion, key click and rotary speaker
const DB_H=[1,3,2,4,6,8,10,12,16];
def({id:'organ',name:'Drawbar Organ',kind:'inst',type:'synth',cat:'Organ',color:'#B45309',glyph:'B3',ui:'knobs',
 desc:'Tonewheel organ with nine drawbars, percussion, key click, tube drive and a rotary speaker that spins up and down.',style:'Classic tonewheel organ & rotary cabinet',
 best:['keys'],vibes:['vintage','warm','huge'],
 params:[...['16′','5⅓′','8′','4′','2⅔′','2′','1⅗′','1⅓′','1′'].map((l,k)=>P('d'+k,l,0,8,[8,8,8,0,0,0,0,0,0][k],'',{step:1,g:'Drawbars'})),
  O('perc','Percussion',['Off','2nd','3rd'],0,{g:'Voice'}),O('pdec','Perc decay',['Fast','Slow'],0,{g:'Voice'}),P('click','Key click',0,1,.4,'%',{g:'Voice'}),P('vib','Chorus',0,1,0,'%',{g:'Voice'}),
  O('leslie','Rotary',['Off','Slow','Fast'],1,{g:'Cabinet'}),P('drive','Drive',0,1,.25,'%',{g:'Cabinet'}),P('level','Level',0,1,.6,'%',{g:'Cabinet'})],
 presets:{'Gospel full':{d0:8,d1:8,d2:8,d3:8,d4:0,d5:0,d6:0,d7:0,d8:8,leslie:2,drive:.35},'Jazz':{d0:8,d1:8,d2:8,d3:0,d4:0,d5:0,d6:0,d7:0,d8:0,perc:2,leslie:1},'Rock drive':{d0:8,d1:8,d2:8,d3:6,d4:0,d5:0,d6:0,d7:0,d8:0,drive:.75,leslie:2},'Soft flute':{d0:0,d1:0,d2:8,d3:6,d4:0,d5:0,d6:0,d7:0,d8:0,click:.1,leslie:1}},
 create(c,out,p0){
  let p=p0;const inG=G(c),sh=shaper(c,'tube',1),split=G(c),lo=BQ(c,'lowpass',800),hi=BQ(c,'highpass',800),hD=c.createDelay(.02),hA=G(c,1),dA=G(c,1),
   hP=c.createStereoPanner?c.createStereoPanner():G(c),dP=c.createStereoPanner?c.createStereoPanner():G(c),lH=lfo(c,.8),lD=lfo(c,.7),gHd=G(c,0),gHa=G(c,0),gHp=G(c,0),gDa=G(c,0),gDp=G(c,0),
   byp=G(c,0),rot=G(c,1),og=G(c),cho=c.createDelay(.02),choL=lfo(c,6.8),choG=G(c,0),choW=G(c,0),noise=noiseBuf(c);
  inG.connect(sh);sh.connect(split);sh.connect(cho);cho.connect(choW);choW.connect(split);choL.connect(choG);choG.connect(cho.delayTime);cho.delayTime.value=.004;
  split.connect(lo);split.connect(hi);hi.connect(hD);hD.connect(hA);hA.connect(hP);lo.connect(dA);dA.connect(dP);hP.connect(rot);dP.connect(rot);rot.connect(og);split.connect(byp);byp.connect(og);og.connect(out);hD.delayTime.value=.004;
  lH.connect(gHd);gHd.connect(hD.delayTime);lH.connect(gHa);gHa.connect(hA.gain);lD.connect(gDa);gDa.connect(dA.gain);if(hP.pan){lH.connect(gHp);gHp.connect(hP.pan);lD.connect(gDp);gDp.connect(dP.pan)}
  const waves=new Map();const wave=p=>{const key=DB_H.map((h,k)=>p['d'+k]).join('');if(waves.has(key))return waves.get(key);const re=new Float32Array(17),im=new Float32Array(17);DB_H.forEach((h,k)=>{const lv=p['d'+k];if(lv>0)im[h]+=10**((lv-8)*3/20)});const w=c.createPeriodicWave(re,im);waves.set(key,w);return w};
  const apply=p=>{sh.curve=curve('tube',1+p.drive*5);const on=p.leslie>0,fast=p.leslie===2;sm(c,byp.gain,on?0:1);sm(c,rot.gain,on?1:0);
   sm(c,lH.frequency,fast?6.7:.8,1.1);sm(c,lD.frequency,fast?5.9:.68,2.2);sm(c,gHd.gain,on?.0009:0);sm(c,gHa.gain,on?.28:0);sm(c,gDa.gain,on?.12:0);sm(c,gHp.gain,on?.65:0);sm(c,gDp.gain,on?.25:0);
   sm(c,choG.gain,p.vib*.0011);sm(c,choW.gain,p.vib*.8);sm(c,og.gain,p.level*dB(-p.drive*4))};apply(p);
  return{output:og,set(k,v,pp){p=pp;apply(p)},stop(){[lH,lD,choL].forEach(s=>s.stop())},
   note(m,time,dur,vel,hold){
    const f=mtof(m),o=c.createOscillator(),vg=G(c,0),oscs=[o];o.setPeriodicWave(wave(p));o.frequency.value=f/2;o.connect(vg);vg.connect(inG);
    vg.gain.setValueAtTime(0,time);vg.gain.linearRampToValueAtTime(.085,time+.006);
    if(p.click>0){const n=c.createBufferSource(),b=BQ(c,'bandpass',2200,.8),g=G(c,0);n.buffer=noise;n.connect(b);b.connect(g);g.connect(inG);g.gain.setValueAtTime(p.click*.12,time);g.gain.exponentialRampToValueAtTime(.0005,time+.006);n.start(time,Math.random(),.02)}
    if(p.perc){const po=c.createOscillator(),pg=G(c,0);po.frequency.value=f*(p.perc===1?2:3);po.connect(pg);pg.connect(inG);pg.gain.setValueAtTime(.09,time);pg.gain.setTargetAtTime(0,time,p.pdec?.35:.12);oscs.push(po)}
    const off=t=>{kill(vg.gain,t);vg.gain.setTargetAtTime(0,t,.012)};let end=time+60;
    if(!hold){const e=time+Math.max(dur,.03);off(e);end=e+.1}
    oscs.forEach(x=>{x.start(time);x.stop(end)});
    return{end,release(){const n=c.currentTime;off(n);oscs.forEach(x=>{try{x.stop(n+.12)}catch(e){}})},stop(){const n=c.currentTime;off(n);oscs.forEach(x=>{try{x.stop(n+.06)}catch(e){}})}};
   }};
 }});

// ---- Beat Lab: drum machine (rows: kick, snare, hat, clap)
const KITS=['Boom bap','808','909','Acoustic','Lo-Fi','Trap'];
const KD={kick:[50,48,52,62,52,45],kdec:[.45,.95,.35,.3,.42,1.6],ksweep:[.04,.06,.03,.018,.04,.07],sdec:[.18,.2,.16,.26,.16,.14],stone:[[180,330],[238,476],[190,340],[165,290],[180,320],[220,440]],hdec:[.05,.06,.045,.07,.05,.035]};
def({id:'beatlab',name:'Beat Lab',kind:'inst',type:'drums',cat:'Drums',color:'#F4A236',glyph:'DRM',ui:'knobs',
 desc:'Analog-modeled drum machine: boom bap, 808, 909, acoustic, lo-fi and trap kits with per-drum tuning and decay.',style:'Classic drum machines & a modeled acoustic kit',
 best:['drums'],vibes:['punchy','vintage','lofi','aggressive','natural'],
 params:[O('kit','Kit',KITS,0,{g:'Kit'}),P('drive','Drive',0,1,.15,'%',{g:'Kit'}),P('tone','Tone',0,1,.6,'%',{g:'Kit'}),
  P('kTune','Kick tune',-12,12,0,'st',{step:1,g:'Kick'}),P('kDecay','Kick decay',.2,3,1,'x',{log:1,g:'Kick'}),P('kPunch','Kick punch',0,1,.5,'%',{g:'Kick'}),P('kLvl','Kick level',0,1,.85,'%',{g:'Kick'}),
  P('sTune','Snare tune',-12,12,0,'st',{step:1,g:'Snare'}),P('sSnap','Snare snap',0,1,.55,'%',{g:'Snare'}),P('sDecay','Snare decay',.2,3,1,'x',{log:1,g:'Snare'}),P('sLvl','Snare level',0,1,.8,'%',{g:'Snare'}),
  P('hTune','Hat tune',-12,12,0,'st',{step:1,g:'Hat & clap'}),P('hDecay','Hat decay',.2,4,1,'x',{log:1,g:'Hat & clap'}),P('hLvl','Hat level',0,1,.6,'%',{g:'Hat & clap'}),P('cTone','Clap tone',0,1,.5,'%',{g:'Hat & clap'}),P('cDecay','Clap decay',.2,3,1,'x',{log:1,g:'Hat & clap'}),P('cLvl','Clap level',0,1,.7,'%',{g:'Hat & clap'})],
 presets:{'Boom bap':{kit:0},'808':{kit:1,kDecay:1.4},'909 house':{kit:2,drive:.2},'Acoustic kit':{kit:3,tone:.7},'Lo-Fi dusty':{kit:4,tone:.35,drive:.3},'Trap':{kit:5,kDecay:1.6,hDecay:.8}},
 create(c,out,p0){
  let cur=p0;const noise=noiseBuf(c),mainBus=G(c),sh=shaper(c,'tape',1),lp=BQ(c,'lowpass',18000,.5),og=G(c);mainBus.connect(sh);sh.connect(lp);lp.connect(og);og.connect(out);
  const apply=p=>{sh.curve=curve('tape',1+p.drive*4+(p.kit===4?1:0));sm(c,lp.frequency,(p.kit===4?4000:7000)*2.6**p.tone);sm(c,og.gain,dB(-1.5-p.drive*4))};apply(cur);
  const H808=[205.3,304.4,369.6,522.7,540,800];
  // Per-piece tuning, length and level (from the drum kit) sit on top of the kit's own knobs.
  const TWEAK=[['kTune','kDecay'],['sTune','sDecay'],['hTune','hDecay'],[null,'cDecay']];
  function hit(row,time,vel,o){
   if(!o)return strike(row,time,vel,cur,mainBus);
   const p={...cur},[tk,dk]=TWEAK[row]||TWEAK[3],lv=G(c,o.level??1);if(tk)p[tk]+=o.tune||0;else p.cTone=clamp(p.cTone+(o.tune||0)/24,0,1.5);p[dk]*=o.decay||1;lv.connect(mainBus);
   return strike(row,time,vel,p,lv);
  }
  function strike(row,time,vel,p,bus){
   const K=p.kit,v=clamp(vel,.05,1),srcs=[],env=(g,a,len)=>{g.gain.setValueAtTime(a,time);g.gain.exponentialRampToValueAtTime(.0005,time+len)},nz=(len,off=0)=>{const s=c.createBufferSource();s.buffer=noise;s.start(time,Math.random()*1.5,len+.05);srcs.push(s);return s};
   let end=time+.5;
   if(row===0){const tf=2**(p.kTune/12),f=KD.kick[K]*tf,o=c.createOscillator(),a=G(c,0),dec=KD.kdec[K]*p.kDecay;o.frequency.setValueAtTime(f*(2.2+p.kPunch*3.5),time);o.frequency.exponentialRampToValueAtTime(f,time+KD.ksweep[K]);
    a.gain.setValueAtTime(0,time);a.gain.linearRampToValueAtTime(v*p.kLvl*(K===1||K===5?.8:1.1),time+.002);a.gain.setTargetAtTime(0,time+.004,dec/3.5);o.connect(a);
    if(K===1||K===5){const s=shaper(c,'tape',1.6+p.drive*2);a.connect(s);s.connect(bus)}else a.connect(bus);o.start(time);o.stop(time+dec*2+.05);srcs.push(o);end=time+dec*2;
    const cl=nz(.02),hp=BQ(c,'highpass',K===3?1800:3500),cg=G(c,0);cl.connect(hp);hp.connect(cg);cg.connect(bus);env(cg,v*p.kPunch*(K===2||K===3?.5:.25)*p.kLvl,.012)}
   else if(row===1){const tf=2**(p.sTune/12),[t1,t2]=KD.stone[K],dec=KD.sdec[K]*p.sDecay;
    [t1,t2].forEach((fr,k)=>{const o=c.createOscillator(),g=G(c,0);o.type='triangle';o.frequency.setValueAtTime(fr*tf*1.15,time);o.frequency.exponentialRampToValueAtTime(fr*tf,time+.02);o.connect(g);g.connect(bus);env(g,v*p.sLvl*(1-p.sSnap*.6)*(k?.35:.55),dec*(k?.5:.7));o.start(time);o.stop(time+dec+.05);srcs.push(o)});
    const n=nz(dec*1.5),hp=BQ(c,'highpass',K===3?900:1500),bp=BQ(c,'peaking',K===2?5000:3200,.8,5),g=G(c,0);n.connect(hp);hp.connect(bp);bp.connect(g);g.connect(bus);env(g,v*p.sLvl*(.35+p.sSnap*.55),dec*(K===3?1.3:1));end=time+dec*1.5}
   else if(row===2){const tf=2**(p.hTune/12),dec=KD.hdec[K]*p.hDecay,g=G(c,0),hp=BQ(c,'highpass',7000*tf),bp=BQ(c,'bandpass',10000*tf,.8);
    if(K===3||K===4){const n=nz(dec*2);n.connect(hp);hp.connect(g)}else{H808.forEach(fr=>{const o=c.createOscillator();o.type='square';o.frequency.value=fr*tf*(K===2?1.12:1);o.connect(bp);o.start(time);o.stop(time+dec*2+.05);srcs.push(o)});bp.connect(hp);hp.connect(g)}
    g.connect(bus);env(g,v*p.hLvl*(K===3?.5:.32),dec);end=time+dec*2}
   else{const dec=.18*p.cDecay,fr=900+p.cTone*1100,n=nz(.05+dec*2),bp=BQ(c,'bandpass',fr,1.1),g=G(c,0);n.connect(bp);bp.connect(g);g.connect(bus);g.gain.setValueAtTime(0,time);
    for(let j=0;j<3;j++){g.gain.setValueAtTime(v*p.cLvl*.85,time+j*.011);g.gain.exponentialRampToValueAtTime(.05,time+j*.011+.009)}g.gain.setValueAtTime(v*p.cLvl*.65,time+.034);g.gain.exponentialRampToValueAtTime(.0005,time+.034+dec);end=time+.05+dec}
   return{end:end+.05,release(){},stop(){srcs.forEach(s=>{try{s.stop()}catch(e){}})}};
  }
  return{output:og,set(k,v,pp){cur=pp;apply(cur)},stop(){},hit,voice:(id,time,vel,o)=>playVoice(c,mainBus,noise,id,time,vel,o),note(m,time,dur,vel){return hit(clamp(Math.round(m),0,3),time,vel)}};
 }});

/* ================= instance factories ================= */
export function createFx(c,id,p,env){const s=PLUG[id];if(!s||s.kind!=='fx')return null;try{return s.build(c,cleanParams(id,p),env)}catch(e){console.warn('plugin',id,e);return null}}
export function createInst(c,out,id,p,env){const s=PLUG[id];if(!s||s.kind!=='inst')return null;try{return s.create(c,out,cleanParams(id,p),env)}catch(e){console.warn('inst',id,e);return null}}
export const FX_IDS=Object.values(PLUG).filter(s=>s.kind==='fx').map(s=>s.id);
export const INST_IDS=Object.values(PLUG).filter(s=>s.kind==='inst').map(s=>s.id);
export const FX_CATS=['EQ','Dynamics','Saturation','Guitar','Delay','Reverb','Modulation','Filter','Lo-Fi','Pitch','Utility'];

/* ================= Sound Finder & packages ================= */
export const TARGETS=[
 {k:'vocal',n:'Vocals',type:'audio'},{k:'acoustic',n:'Acoustic guitar',type:'audio'},{k:'electric',n:'Electric guitar',type:'audio'},{k:'keys',n:'Piano & keys',type:'synth'},
 {k:'synth',n:'Synth leads',type:'synth'},{k:'bass',n:'Bass',type:'synth'},{k:'pad',n:'Pads & ambience',type:'synth'},{k:'drums',n:'Drums',type:'drums'},{k:'master',n:'Full mix',type:'any'}];
export const VIBES=[{k:'warm',n:'Warm'},{k:'bright',n:'Bright & polished'},{k:'dreamy',n:'Dreamy'},{k:'ambient',n:'Ambient & spacey'},{k:'vintage',n:'Vintage'},{k:'lofi',n:'Lo-fi'},{k:'punchy',n:'Punchy'},{k:'aggressive',n:'Aggressive'},{k:'natural',n:'Natural & intimate'},{k:'wide',n:'Wide & huge'}];
const X=(id,p={})=>({id,p});
export const PACKAGES=[
 // vocals
 {id:'v-radio',name:'Radio Vocal',for:['vocal'],vibes:['bright','polished','punchy'],desc:'Tight, upfront and bright. Clean low end, FET grab, opto smoothing, plate.',chain:[X('prism',{hp:100,p1_f:300,p1_g:-3,p3_f:3800,p3_g:3.5,hs_g:3}),X('fet',{in:24,ratio:0,atk:.35,rel:180}),X('opto',{peak:30,gain:4}),X('halo',{mode:2,decay:1.5,pre:35,mix:.16}),X('echo',{time:3,fb:.2,mix:.1,mode:2})]},
 {id:'v-intimate',name:'Close & Intimate',for:['vocal','acoustic'],vibes:['natural','warm','intimate'],desc:'Bedroom-close vocal: gentle leveling, warmth, a small room. Nothing flashy.',chain:[X('prism',{hp:80,p1_f:250,p1_g:-2,hs_g:1.5}),X('opto',{peak:42,gain:6,tube:.4}),X('heat',{mode:1,drive:4,mix:.6}),X('halo',{mode:0,decay:.7,mix:.14})]},
 {id:'v-dream',name:'Dream Vocal',for:['vocal'],vibes:['dreamy','ambient','wide'],desc:'Soft and floating: opto, tape echo throws and a bloom tail.',chain:[X('prism',{hp:120,p3_g:2,hs_g:4}),X('opto',{peak:50,gain:7}),X('echo',{time:3,fb:.45,mix:.22,mode:2,wow:.3}),X('halo',{mode:5,decay:6,mix:.32}),X('width',{width:1.3})]},
 {id:'v-lofi',name:'Lo-Fi Vocal',for:['vocal'],vibes:['lofi','vintage'],desc:'Phone-speaker grit with wobble and a dusty plate.',chain:[X('prism',{hp:300,lp:5000,p2_f:1600,p2_g:5}),X('heat',{mode:2,drive:14}),X('dust',{noise:.2,wobble:.3}),X('halo',{mode:2,decay:1.2,mix:.15})]},
 {id:'v-big',name:'Arena Lead',for:['vocal'],vibes:['huge','wide','polished'],desc:'Big chorus-ready vocal: double, wide, hall and a dotted delay.',chain:[X('prism',{hp:100,p1_g:-2.5,p3_g:3,hs_g:4}),X('fet',{in:26,ratio:1}),X('width',{width:1.2,haas:12,mix:.5}),X('echo',{time:3,fb:.3,mix:.16,mode:2}),X('halo',{mode:3,decay:3.2,mix:.24})]},
 // acoustic & nylon
 {id:'a-nylon',name:'Nylon Ambience',for:['acoustic'],vibes:['ambient','dreamy','natural','warm'],desc:'Warm nylon tone with gentle compression, soft chorus and a big reverb. Fingerstyle heaven.',chain:[X('prism',{hp:80,p1_f:220,p1_g:-3,p3_f:3000,p3_g:1.5,hs_g:2}),X('opto',{peak:35,gain:4}),X('chorus',{mode:0,rate:.4,depth:.3,mix:.3,tone:6500}),X('halo',{mode:3,decay:3.5,mix:.3})]},
 {id:'a-sparkle',name:'Acoustic Sparkle',for:['acoustic'],vibes:['bright','polished','natural'],desc:'Steel-string shimmer: mud cut, air boost, glue and a plate.',chain:[X('prism',{hp:75,p1_f:240,p1_g:-4,hs_f:9000,hs_g:5}),X('glue',{thr:-18,ratio:0,make:2}),X('halo',{mode:2,decay:1.6,mix:.18})]},
 {id:'a-swellbed',name:'Ambient Swell Bed',for:['acoustic','electric'],vibes:['ambient','dreamy'],desc:'Picked notes become pads: auto swell into fuzz, tape echo, phaser and bloom. The volume-knob ambience trick, automatic.',chain:[X('swell',{rise:.8}),X('fuzz',{sustain:.45,tone:.4,mids:.6,vol:-10}),X('echo',{time:5,fb:.55,mix:.35}),X('phaser',{rate:.2,depth:.5,mix:.35}),X('halo',{mode:5,decay:8,mix:.5})]},
 // electric
 {id:'e-whiteout',name:'Whiteout Guitar',for:['electric','acoustic'],vibes:['ambient','vintage','dreamy'],desc:'Fuzz straight into a warm tape echo, soft chorus and a huge bloom. Delay rabbit hole included.',chain:[X('fuzz',{sustain:.55,tone:.5,mids:.4,vol:-8}),X('echo',{time:3,fb:.68,mix:.38,wow:.5,drive:.5,tone:2800}),X('chorus',{mode:0,rate:.5,depth:.35,mix:.35}),X('halo',{mode:5,decay:6,mix:.38})]},
 {id:'e-crunch',name:'Crunch Rhythm',for:['electric'],vibes:['punchy','vintage','warm'],desc:'Pushed amp crunch with an overdrive in front. Rock rhythm in one tap.',chain:[X('green',{drive:.2,tone:.55,level:3}),X('amp',{model:2,gain:.55,cab:2}),X('prism',{hp:90,p1_f:300,p1_g:-2}),X('halo',{mode:0,decay:.8,mix:.12})]},
 {id:'e-lead',name:'Singing Lead',for:['electric'],vibes:['aggressive','huge','vintage'],desc:'Saturated lead amp, tape echo and a hall that keeps notes alive.',chain:[X('green',{drive:.55,tone:.55}),X('amp',{model:3,gain:.7,mid:.65,cab:2}),X('echo',{time:5,fb:.35,mix:.22}),X('halo',{mode:3,decay:2.5,mix:.22})]},
 {id:'e-clean',name:'Clean Chime',for:['electric'],vibes:['bright','dreamy','vintage'],desc:'Glassy clean amp with chorus, a slapback and spring-ish room.',chain:[X('opto',{peak:25,gain:3}),X('amp',{model:0,gain:.3,treble:.65,cab:0}),X('chorus',{mode:1,mix:.35}),X('echo',{time:9,ms:120,fb:.1,mix:.18}),X('halo',{mode:1,decay:1.4,mix:.2})]},
 {id:'e-synthgtr',name:'Guitar Through a Synth',for:['electric'],vibes:['aggressive','vintage'],desc:'Drive into a resonant ladder filter with a slow sweep. Moog-style guitar.',chain:[X('heat',{mode:0,drive:16}),X('flux',{type:0,cut:900,res:.5,drive:.4,depth:.3,rate:.25}),X('echo',{time:5,fb:.3,mix:.2})]},
 // keys
 {id:'k-polish',name:'Piano Polish',for:['keys'],vibes:['polished','bright','natural'],desc:'Concert-ready piano: mud cut, gentle glue, a little air and a hall.',inst:X('grand',{model:0}),chain:[X('prism',{p1_f:300,p1_g:-2,hs_g:2.5}),X('glue',{thr:-16,ratio:0,make:2}),X('halo',{mode:3,decay:2.4,mix:.2})]},
 {id:'k-lofi',name:'Lo-Fi Keys',for:['keys'],vibes:['lofi','vintage','warm','dreamy'],desc:'Dusty electric piano: crackle, wobble, tape echo. Late-night beat tape.',inst:X('tines',{model:0,tone:3000,tdepth:.4}),chain:[X('dust',{noise:.3,wobble:.45,tone:5000}),X('echo',{time:5,fb:.3,mix:.18,wow:.5}),X('halo',{mode:1,decay:1.8,mix:.2})]},
 {id:'k-felt',name:'Felt & Space',for:['keys','pad'],vibes:['ambient','intimate','dreamy'],desc:'Soft felt piano drifting into a long bloom. Film-score intimate.',inst:X('grand',{model:2,tone:.25,hammer:.6}),chain:[X('prism',{hs_g:-2,p1_f:280,p1_g:-1.5}),X('halo',{mode:5,decay:7,mix:.4}),X('width',{width:1.3})]},
 {id:'k-organ',name:'Church Organ Room',for:['keys'],vibes:['vintage','huge'],desc:'Full drawbars on a fast rotary into a cathedral.',inst:X('organ',{d0:8,d1:8,d2:8,d3:8,d8:8,leslie:2}),chain:[X('halo',{mode:4,decay:5,mix:.25})]},
 // synth
 {id:'s-lead',name:'Festival Lead',for:['synth'],vibes:['huge','bright','aggressive','wide'],desc:'Supersaw lead, multiband squash, ping-pong delay and a big hall.',inst:X('nova',{aTab:0,aUni:7,aDet:.45,bOct:1,bLvl:.3,bTab:0,cut:5200,spread:1}),chain:[X('multi',{depth:.45}),X('echo',{time:3,fb:.35,mix:.2,mode:2}),X('halo',{mode:3,decay:3,mix:.22})]},
 {id:'s-pluck',name:'Glass Pluck',for:['synth','keys'],vibes:['bright','dreamy','polished'],desc:'Crystalline pluck with a dotted echo and plate.',inst:X('nova',{aTab:8,aPos:.3,bTab:2,bLvl:.25,cut:1800,fEnv:.7,fD:.25,fS:0,aD:.5,aS:0,aR:.35}),chain:[X('echo',{time:3,fb:.4,mix:.25,mode:2}),X('halo',{mode:2,decay:2,mix:.2})]},
 {id:'s-retro',name:'Retro Synthwave',for:['synth'],vibes:['vintage','wide','dreamy'],desc:'Brassy analog stack, deep chorus and a gated-feeling hall.',inst:X('nova',{aTab:0,aUni:3,aDet:.18,bTab:1,bPos:.4,bLvl:.45,cut:900,fEnv:.75,fA:.06,fD:.6,fS:.35}),chain:[X('chorus',{mode:3,mix:.45}),X('halo',{mode:3,decay:2.2,mix:.25})]},
 // bass
 {id:'b-808',name:'808 Weight',for:['bass'],vibes:['huge','punchy','aggressive'],desc:'Long 808 with saturation that reads on phone speakers.',inst:X('sub',{mode:0,length:1.8,drive:.4}),chain:[X('heat',{mode:1,drive:10,mix:.6}),X('prism',{ls_f:55,ls_g:2,p2_f:900,p2_g:2}),X('limit',{gain:2,ceil:-2})]},
 {id:'b-round',name:'Round Analog Bass',for:['bass'],vibes:['warm','vintage','punchy'],desc:'Smooth analog low end that sits under everything.',inst:X('sub',{mode:3,cut:600,res:.3,env:.45}),chain:[X('opto',{peak:45,gain:6,mode:1}),X('prism',{hp:30,p1_f:250,p1_g:-2})]},
 {id:'b-acid',name:'Acid Line',for:['bass','synth'],vibes:['aggressive','vintage'],desc:'Squelchy acid bass with drive and a tempo echo.',inst:X('sub',{mode:2,cut:350,res:.8,env:.75,decay:.25}),chain:[X('heat',{mode:2,drive:12}),X('echo',{time:3,fb:.35,mix:.18,mode:2})]},
 {id:'b-di',name:'Bass Guitar DI',for:['bass'],vibes:['warm','natural','punchy'],desc:'For recorded bass: leveler, warm amp and a little grit.',chain:[X('opto',{peak:50,gain:6,mode:1}),X('amp',{model:4,gain:.35,cab:3,room:0}),X('prism',{hp:35,p1_f:250,p1_g:-2.5,p2_f:800,p2_g:2})]},
 // pads
 {id:'p-shimmer',name:'Shimmer Pad',for:['pad','synth'],vibes:['ambient','dreamy','wide','huge'],desc:'Evolving pad into shimmer reverb. Instant atmosphere.',inst:X('atmos',{src:2,atk:1.2,rel:3,motion:.5}),chain:[X('chorus',{mode:1,mix:.3}),X('halo',{mode:6,decay:8,shim:.5,mix:.45})]},
 {id:'p-strings',name:'Cinematic Strings',for:['pad','keys'],vibes:['huge','warm','natural','wide'],desc:'Ensemble strings with a concert hall.',inst:X('atmos',{src:0,atk:.5,rel:1.5,vib:.35}),chain:[X('prism',{hp:60,p3_g:1.5}),X('halo',{mode:3,decay:3.5,pre:30,mix:.3})]},
 {id:'p-drone',name:'Dark Drone',for:['pad'],vibes:['ambient','aggressive'],desc:'Brooding low drone with filter motion and cathedral space.',inst:X('atmos',{src:4,atk:3,rel:6,bright:.2,motion:.6,rate:.06}),chain:[X('flux',{type:0,cut:600,res:.3,depth:.4,rate:.08}),X('halo',{mode:4,decay:10,mix:.45})]},
 // drums
 {id:'d-punch',name:'Punchy Drums',for:['drums'],vibes:['punchy','polished','aggressive'],desc:'Glue, tape saturation and an EQ that makes kick and snare hit.',chain:[X('prism',{ls_f:60,ls_g:3,p1_f:350,p1_g:-4,p3_f:4000,p3_g:3}),X('glue',{thr:-18,ratio:1,atk:4,rel:4,make:4}),X('heat',{mode:1,drive:8,mix:.7}),X('limit',{gain:2,ceil:-1.5})]},
 {id:'d-boombap',name:'Boom Bap Dust',for:['drums'],vibes:['lofi','vintage','punchy'],desc:'Classic dusty hip-hop drums: crunch, crackle and a short room.',inst:X('beatlab',{kit:0}),chain:[X('heat',{mode:2,drive:12,mix:.6}),X('dust',{noise:.25,wobble:.15,tone:7000}),X('glue',{thr:-16,make:3}),X('halo',{mode:0,decay:.6,mix:.1})]},
 {id:'d-house',name:'House Groove',for:['drums'],vibes:['punchy','bright','polished'],desc:'909 kit with bus glue and a touch of multiband sparkle.',inst:X('beatlab',{kit:2}),chain:[X('glue',{thr:-14,ratio:1,make:3}),X('multi',{depth:.25,up:.4,down:.4})]},
 {id:'d-trap',name:'Trap Knock',for:['drums'],vibes:['aggressive','huge','punchy'],desc:'Long 808 kick, crisp hats, limiter on top.',inst:X('beatlab',{kit:5,kDecay:1.6}),chain:[X('heat',{mode:0,drive:10,mix:.5}),X('prism',{hs_g:3}),X('limit',{gain:4,ceil:-1})]},
 // master
 {id:'m-polish',name:'Master Polish',for:['master'],vibes:['polished','bright','clean'],desc:'Gentle EQ, bus glue, a hint of multiband and a safe limiter.',chain:[X('prism',{hp:25,p1_f:300,p1_g:-1,hs_g:1.5}),X('glue',{thr:-12,ratio:0,atk:5,rel:4,make:2}),X('multi',{depth:.15,up:.35,down:.35}),X('limit',{gain:3,ceil:-1})]},
 {id:'m-warm',name:'Warm Tape Master',for:['master'],vibes:['warm','vintage'],desc:'Tape saturation and console glue for a cohesive analog feel.',chain:[X('heat',{mode:1,drive:6,mix:.7}),X('glue',{thr:-14,ratio:0,make:2}),X('prism',{hs_g:-1,ls_g:1}),X('limit',{gain:3,ceil:-1})]},
 {id:'m-loud',name:'Loud & Wide Master',for:['master'],vibes:['huge','punchy','wide'],desc:'Competitive loudness with width. Watch your dynamics.',chain:[X('prism',{hp:28,hs_g:2}),X('multi',{depth:.3}),X('width',{width:1.25}),X('limit',{gain:8,ceil:-.8,rel:60})]}
];
// Rank packages and single plugins for a target + vibes. Returns {packages:[{pkg,score}], plugins:[{spec,score}]}.
export function findSounds(target,vibes){
  const vs=new Set(vibes||[]);
  const packages=PACKAGES.map(pk=>{let s=0;if(!target||pk.for.includes(target))s+=target?5:1;else return null;pk.vibes.forEach(v=>{if(vs.has(v))s+=3});if(!vs.size)s+=1;return{pkg:pk,score:s}}).filter(Boolean).sort((a,b)=>b.score-a.score);
  const plugins=Object.values(PLUG).map(sp=>{let s=0;if(target&&!sp.best.includes(target))return null;s+=2;(sp.vibes||[]).forEach(v=>{if(vs.has(v))s+=2});return{spec:sp,score:s}}).filter(Boolean).sort((a,b)=>b.score-a.score);
  return{packages,plugins};
}
