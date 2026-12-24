// EchoFlow drum kit: the catalogue of drums and cymbals and the sounds the Beat Lab engine doesn't have.
// Like plugins.js it only builds Web Audio nodes from numbers: no samples, network, storage or page access.
const G=(c,v=1)=>{const g=c.createGain();g.gain.value=v;return g};
const BQ=(c,type,f,q=.707)=>{const b=c.createBiquadFilter();b.type=type;b.frequency.value=f;b.Q.value=q;return b};
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));

// row: played by the track's drum engine (kick, snare, hat, clap), so it changes with the chosen kit.
// chokes: closing the hi-hat cuts an open one short.
export const VOICES={
 kick:{name:'Kick',cat:'Drums',look:'kick',size:46,row:0},
 kick808:{name:'808 kick',cat:'Drums',look:'kick',size:44},
 snare:{name:'Snare',cat:'Drums',look:'drum',size:38,row:1},
 rim:{name:'Rimshot',cat:'Drums',look:'drum',size:32},
 tomH:{name:'High tom',cat:'Drums',look:'drum',size:32},
 tomM:{name:'Mid tom',cat:'Drums',look:'drum',size:34},
 tomL:{name:'Floor tom',cat:'Drums',look:'drum',size:42},
 hat:{name:'Closed hat',cat:'Cymbals',look:'cym',size:29,row:2,chokes:true},
 open:{name:'Open hat',cat:'Cymbals',look:'cym',size:29,choked:true},
 pedal:{name:'Pedal hat',cat:'Cymbals',look:'cym',size:28,chokes:true},
 crash:{name:'Crash',cat:'Cymbals',look:'cym',size:40},
 ride:{name:'Ride',cat:'Cymbals',look:'cym',size:44},
 bell:{name:'Ride bell',cat:'Cymbals',look:'cym',size:28},
 splash:{name:'Splash',cat:'Cymbals',look:'cym',size:30},
 china:{name:'China',cat:'Cymbals',look:'cym',size:40},
 clap:{name:'Clap',cat:'Percussion',look:'perc',size:28,row:3},
 snap:{name:'Finger snap',cat:'Percussion',look:'perc',size:26},
 tamb:{name:'Tambourine',cat:'Percussion',look:'perc',size:28},
 shaker:{name:'Shaker',cat:'Percussion',look:'perc',size:26},
 cowbell:{name:'Cowbell',cat:'Percussion',look:'perc',size:28},
 block:{name:'Wood block',cat:'Percussion',look:'perc',size:26},
 tri:{name:'Triangle',cat:'Percussion',look:'perc',size:26},
 congaH:{name:'High conga',cat:'Hand drums',look:'drum',size:32},
 congaL:{name:'Low conga',cat:'Hand drums',look:'drum',size:36},
 bongoH:{name:'High bongo',cat:'Hand drums',look:'drum',size:26},
 bongoL:{name:'Low bongo',cat:'Hand drums',look:'drum',size:30}
};
export const VOICE_CATS=['Drums','Cymbals','Percussion','Hand drums'];
export const MAX_PIECES=16;
// The first four keep the order older songs saved their patterns in.
export const LEGACY=['kick','snare','hat','clap'];
const LAYOUT=[['kick',53,72],['snare',31,70],['hat',9,55],['clap',93,74],['open',9,85],['tomH',39,20],['tomM',60,20],['tomL',75,70],['crash',17,22],['ride',84,24]];
export const piece=(v,x=50,y=50,o={})=>({v,x,y,z:VOICES[v].size,tune:0,decay:1,level:1,...o});
export const defaultPieces=()=>LAYOUT.map(([v,x,y])=>piece(v,x,y));
export function cleanPieces(a){
  if(!Array.isArray(a))return defaultPieces();
  const n=(v,lo,hi,d)=>{v=+v;return Number.isFinite(v)?clamp(v,lo,hi):d};
  const out=a.filter(p=>p&&typeof p==='object'&&Object.hasOwn(VOICES,p.v)).slice(0,MAX_PIECES)
    .map(p=>piece(p.v,n(p.x,0,100,50),n(p.y,0,100,50),{z:n(p.z,18,70,VOICES[p.v].size),tune:Math.round(n(p.tune,-12,12,0)),decay:n(p.decay,.3,3,1),level:n(p.level,0,1.5,1)}));
  return out.length?out:defaultPieces();
}
export function pieceName(list,i){const p=list[i];if(!p)return'';const same=list.filter(q=>q.v===p.v);return VOICES[p.v].name+(same.length>1?' '+(same.indexOf(p)+1):'')}
// The emptiest spot on the kit, for a newly added piece.
export function freeSpot(list){
  let best=[50,50],bd=-1;
  for(let x=8;x<=92;x+=4)for(let y=14;y<=86;y+=6){const d=Math.min(99,...list.map(p=>Math.hypot((p.x-x)*1.9,p.y-y)-p.z/2));if(d>bd){bd=d;best=[x,y]}}
  return best;
}

// Balances the cymbals and percussion against the engine's own hat and snare.
const TRIM={open:.6,pedal:.45,crash:.6,splash:.5,china:.6,ride:.8,bell:.6,tri:.6,cowbell:.65,tamb:.8};
const METAL=[205.3,304.4,369.6,522.7,540,800];
export function playVoice(c,out,noise,id,time,vel,o={}){
  const v=clamp(vel,.05,1),tf=2**((o.tune||0)/12),dk=o.decay||1,mg=G(c,(o.level??1)*(TRIM[id]||1)),srcs=[];let end=time+.2;mg.connect(out);
  const env=(g,a,len,at=time)=>{g.gain.setValueAtTime(Math.max(a,.0006),at);g.gain.exponentialRampToValueAtTime(.0005,at+len);end=Math.max(end,at+len)};
  const run=(s,len)=>{s.start(time);s.stop(time+len+.03);srcs.push(s)};
  const osc=(type,f,a,len,sweep,st)=>{const s=c.createOscillator(),g=G(c,0);s.type=type;if(sweep){s.frequency.setValueAtTime(f*sweep,time);s.frequency.exponentialRampToValueAtTime(f,time+(st||.05))}else s.frequency.value=f;s.connect(g);g.connect(mg);env(g,a,len);run(s,len)};
  const nz=(type,f,q,a,len,atk=0,at=time)=>{const s=c.createBufferSource(),b=BQ(c,type,f,q),g=G(c,0);s.buffer=noise;s.loop=true;s.connect(b);b.connect(g);g.connect(mg);
    if(atk){g.gain.setValueAtTime(.0006,at);g.gain.linearRampToValueAtTime(a,at+atk);g.gain.exponentialRampToValueAtTime(.0005,at+atk+len);end=Math.max(end,at+atk+len)}else env(g,a,len,at);
    s.start(at,Math.random()*.9);s.stop(at+atk+len+.03);srcs.push(s)};
  const metal=(k,bp,hp,a,len)=>{const b=BQ(c,'bandpass',bp*tf,.6),h=BQ(c,'highpass',hp*tf),g=G(c,0);METAL.forEach(f=>{const s=c.createOscillator();s.type='square';s.frequency.value=f*k*tf;s.connect(b);run(s,len)});b.connect(h);h.connect(g);g.connect(mg);env(g,a,len)};
  switch(id){
   case'kick808':osc('sine',44*tf,v*1.05,1.3*dk,3.2,.06);nz('highpass',3000,.7,v*.12,.012);break;
   case'rim':osc('triangle',820*tf,v*.6,.05*dk,1.2,.01);osc('triangle',480*tf,v*.5,.06*dk);nz('bandpass',2600*tf,1.2,v*.7,.06*dk);break;
   case'tomH':case'tomM':case'tomL':{const f={tomH:185,tomM:138,tomL:92}[id]*tf,len={tomH:.42,tomM:.5,tomL:.7}[id]*dk;osc('sine',f,v*.9,len,1.55,.07);osc('triangle',f*1.52,v*.16,len*.4);nz('lowpass',1800,.7,v*.3,.05);break}
   case'open':metal(1,9500,6500,v*.5,.5*dk);nz('highpass',7500*tf,.7,v*.22,.42*dk);break;
   case'pedal':metal(.95,8200,5200,v*.36,.07*dk);nz('bandpass',5200*tf,.8,v*.2,.05*dk);break;
   case'crash':metal(1.34,7000,3200,v*.42,1.5*dk);nz('highpass',4200*tf,.6,v*.42,1.9*dk);nz('bandpass',2600*tf,.6,v*.3,.35*dk);break;
   case'ride':metal(1.62,8800,5200,v*.26,1.3*dk);osc('triangle',3150*tf,v*.13,.55*dk);osc('sine',4720*tf,v*.08,.4*dk);nz('highpass',8000*tf,.7,v*.16,.7*dk);break;
   case'bell':osc('triangle',1980*tf,v*.3,.9*dk);osc('sine',2970*tf,v*.2,.7*dk);osc('sine',4410*tf,v*.12,.45*dk);metal(1.62,8800,6000,v*.1,.6*dk);break;
   case'splash':metal(1.7,8800,4800,v*.34,.5*dk);nz('highpass',5600*tf,.6,v*.4,.6*dk);break;
   case'china':metal(1.13,4300,1900,v*.5,.9*dk);nz('bandpass',3600*tf,.5,v*.6,.9*dk);break;
   case'snap':nz('bandpass',2300*tf,2.6,v*1.2,.09*dk);nz('bandpass',1500*tf,3,v*.6,.03*dk);osc('sine',1750*tf,v*.18,.03*dk);break;
   case'tamb':[0,.022,.05].forEach((d,i)=>nz('highpass',7800*tf,.9,v*[.32,.2,.42][i],[.05,.05,.2][i]*dk,0,time+d));metal(2.6,9800,8000,v*.16,.18*dk);break;
   case'shaker':nz('bandpass',6200*tf,.9,v*.62,.09*dk,.022);break;
   case'cowbell':{const b=BQ(c,'bandpass',860*tf,1.4),g=G(c,0);[562,845].forEach(f=>{const s=c.createOscillator();s.type='square';s.frequency.value=f*tf;s.connect(b);run(s,.34*dk)});b.connect(g);g.connect(mg);env(g,v*.5,.34*dk);break}
   case'block':osc('sine',1050*tf,v*.8,.07*dk,1.15,.01);osc('triangle',1710*tf,v*.25,.04*dk);break;
   case'tri':osc('sine',4010*tf,v*.22,1.3*dk);osc('sine',5480*tf,v*.14,1*dk);osc('sine',8230*tf,v*.08,.6*dk);nz('highpass',9000,.7,v*.1,.01);break;
   case'congaH':case'congaL':case'bongoH':case'bongoL':{const f={congaH:318,congaL:208,bongoH:450,bongoL:338}[id]*tf,len={congaH:.24,congaL:.36,bongoH:.13,bongoL:.18}[id]*dk;osc('sine',f,v*.9,len,1.18,.025);osc('triangle',f*2.1,v*.13,len*.35);nz('bandpass',f*5,.9,v*.3,.02);break}
   default:return null;
  }
  const fade=(at,tc)=>{mg.gain.setTargetAtTime(0,at,tc);srcs.forEach(s=>{try{s.stop(at+tc*7)}catch(e){}})};
  return{end:end+.05,release(){},stop(){fade(c.currentTime,.01)},choke(at){fade(Math.max(at,c.currentTime),.012)}};
}
