// EchoFlow DAW (timeline, editors, mixer, projects). Loaded as a same-origin module: no inline scripts.
import {db} from './db.js';
import {caps,llmRun,spawn,mlm} from './models.js';
import {audit,authorize,openSecurityPanel,safeText,safeColor,safeId,settings as secSettings} from './security.js';

// Refuse to run inside another site's frame (clickjacking); GitHub Pages can't send frame-ancestors.
if(window.top!==window.self){document.body.textContent='EchoFlow can only be opened directly, not inside another website.';throw new Error('framed')}
{
/* ================= helpers ================= */
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const uid=()=>Math.random().toString(36).slice(2,10);
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const NN=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const nName=m=>NN[m%12]+(Math.floor(m/12)-1);
const mtof=m=>440*2**((m-69)/12);
const DRUMS=['Kick','Snare','Hi-hat','Clap'];
const BLACK=[1,3,6,8,10];
const C={purple:'#A74FFF',amber:'#F4A236',mint:'#18E4A8',blue:'#4B8BFF',coral:'#FF6B6B',teal:'#2DD4BF',yellow:'#FACC15',pink:'#F472B6'};
const TYPE_COLOR={audio:C.purple,drums:C.amber,synth:C.mint};
const PALETTE=Object.values(C);
const ROWH=77,HEADW=132,PLO=24,PHI=96,PRH=20;
const KEYS=[];NN.forEach(n=>KEYS.push(n+' Min',n+' Maj'));
const ICON={
 play:'<path d="M8 5.5v13l10-6.5z" fill="currentColor" stroke="none"/>',
 pause:'<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor" stroke="none"/>',
 stop:'<rect x="6.5" y="6.5" width="11" height="11" rx="2" fill="currentColor" stroke="none"/>',
 rec:'<circle cx="12" cy="12" r="6.5" fill="currentColor" stroke="none"/>',
 metro:'<path d="M9 3h6l3.5 17h-13z"/><path d="M12 15l5-9"/>',
 loop:'<path d="M17 2l3 3-3 3"/><path d="M4 11V9a4 4 0 0 1 4-4h12"/><path d="M7 22l-3-3 3-3"/><path d="M20 13v2a4 4 0 0 1-4 4H4"/>',
 undo:'<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
 redo:'<path d="M15 14l5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
 lib:'<path d="M4 4h4v16H4zM10 4h4v16h-4z"/><path d="M16 5l3.5-1 2.5 15.5-3.5 1z"/>',
 gear:'<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
 moon:'<path d="M20.5 13.5A8.5 8.5 0 1 1 10.5 3.5a6.5 6.5 0 0 0 10 10z"/>',
 mic:'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
 wave:'<path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 10v4"/>',
 pads:'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 10h16M4 14h16M10 4v16M14 4v16"/>',
 keys:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 4v10M12 4v10M16 4v10"/>',
 synth:'<path d="M9 9V6a3 3 0 1 0-3 3zM15 9V6a3 3 0 1 1 3 3zM9 15v3a3 3 0 1 1-3-3zM15 15v3a3 3 0 1 0 3-3zM9 9h6v6H9z"/>',
 sliders:'<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 mute:'<path d="M11 5L6 9H3v6h3l5 4z"/><path d="M22 9l-6 6M16 9l6 6"/>',
 solo:'<path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1v-6h3zM3 19a2 2 0 0 0 2 2h1v-6H3z"/>',
 splice:'<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8 16l8-8"/>',
 quant:'<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/><circle cx="12" cy="12" r="3.5"/>',
 spark:'<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.7 1.8 1.8.7-1.8.7L19 20l-.7-1.8-1.8-.7 1.8-.7z"/>',
 x:'<path d="M6 6l12 12M18 6L6 18"/>',
 expand:'<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
 left:'<path d="M15 6l-6 6 6 6"/>',right:'<path d="M9 6l6 6-6 6"/>',
 search:'<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4-4"/>',
 trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
 copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/>',
 edit:'<path d="M4 20h4L19 9l-4-4L4 16z"/>',
 dl:'<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
 folder:'<path d="M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
 save:'<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v5h7V3M8 14h8v7H8z"/>',
 plug:'<path d="M9 2v6M15 2v6M6 8h12v4a6 6 0 0 1-12 0zM12 18v4"/>',
 midi:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 9h3M9 13h5M13 16h4"/>',
 pin:'<path d="M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11z"/><circle cx="12" cy="10" r="2"/>'
};
const ic=(n,s='')=>`<svg class="i" ${s} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]}</svg>`;
const typeIcon=t=>t==='audio'?'wave':t==='drums'?'pads':'synth';
function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('on'),2400)}
function scaleSet(key){const [r,q]=key.split(' '),root=NN.indexOf(r),iv=q==='Maj'?[0,2,4,5,7,9,11]:[0,2,3,5,7,8,10];return new Set(iv.map(i=>(root+i)%12))}

/* ================= sounds & content ================= */
const SYNTH={wave:'sawtooth',ftype:'lowpass',detune:8,attack:.005,decay:.25,sustain:.6,release:.25,cutoff:2400,res:3,lfoRate:4,lfoDepth:0,gain:.6};
const FX={eqLow:0,eqLowF:120,eqMid:0,eqMidF:1000,eqMidQ:1,eqHigh:0,eqHighF:6000,distOn:false,drive:20,delayOn:false,delayTime:.75,feedback:.35,delayMix:.25,revOn:false,revSize:2.5,revMix:.3,rack:[]};
const KIT={tune:0,decay:1};
const SYN_PRESETS={
 'Grand Piano':{wave:'triangle',ftype:'lowpass',detune:4,attack:.002,decay:.9,sustain:.12,release:.45,cutoff:4200,res:.7,lfoRate:4,lfoDepth:0,gain:.8},
 'Rhodes':{wave:'sine',ftype:'lowpass',detune:7,attack:.004,decay:1.3,sustain:.25,release:.6,cutoff:2600,res:1,lfoRate:5,lfoDepth:.06,gain:.9},
 'Analog Bass':{wave:'sawtooth',ftype:'lowpass',detune:5,attack:.003,decay:.2,sustain:.4,release:.1,cutoff:700,res:6,lfoRate:4,lfoDepth:0,gain:.75},
 '808 Bass':{wave:'sine',ftype:'lowpass',detune:0,attack:.002,decay:1.2,sustain:.55,release:.35,cutoff:500,res:1,lfoRate:4,lfoDepth:0,gain:1},
 'Synth Pad':{wave:'sawtooth',ftype:'lowpass',detune:14,attack:.6,decay:1,sustain:.8,release:1.4,cutoff:1400,res:1.5,lfoRate:.3,lfoDepth:.4,gain:.35},
 'Saw Lead':{wave:'sawtooth',ftype:'lowpass',detune:10,attack:.01,decay:.3,sustain:.7,release:.2,cutoff:3200,res:4,lfoRate:5,lfoDepth:.05,gain:.45},
 'Pluck':{wave:'square',ftype:'lowpass',detune:6,attack:.001,decay:.25,sustain:0,release:.2,cutoff:2200,res:5,lfoRate:4,lfoDepth:0,gain:.5},
 'Vox Chop':{wave:'sawtooth',ftype:'bandpass',detune:6,attack:.02,decay:.2,sustain:.7,release:.15,cutoff:900,res:6,lfoRate:5.5,lfoDepth:.12,gain:1}
};
const KIT_PRESETS={'Hip-Hop Kit':{tune:-2,decay:1.1},'808 Club':{tune:-5,decay:1.8},'Lo-Fi Kit':{tune:-3,decay:.8},'House Kit':{tune:0,decay:.9}};
const N=(p,s,d,v=.8)=>({id:uid(),pitch:p,start:s,duration:d,velocity:v});
const chordAt=(ps,s,d,v)=>ps.map(p=>N(p,s,d,v));
function pat(k,s,h,c){return[k,s,h,c].map((row,r)=>{const a=Array(16).fill(0);(row||[]).forEach(x=>{const[i,v]=Array.isArray(x)?x:[x,r===2&&x%4?.5:.9];a[i]=v});return a})}
const PATS={
 boombap:pat([0,7,[10,.7]],[4,12],[0,2,4,6,8,10,12,14],[]),
 boombap2:pat([0,[3,.6],8,[10,.8]],[4,12,[15,.45]],[...Array(16).keys()].map(i=>[i,i%2?.35:.8]),[[12,.5]]),
 four:pat([0,4,8,12],[],[2,6,10,14].map(i=>[i,.7]),[4,12]),
 lofi:pat([0,[7,.6],10],[4,12],[0,2,4,6,8,10,12,14].map(i=>[i,i%4?.4:.65]),[]),
 trap:pat([0,[7,.8],11],[8],[...Array(16).keys()].map(i=>[i,i%2?.45:.8]),[8])
};
/* rendered loops (audio samples made inside the app) */
const SAMPLES=[
 {id:'vox',name:'Vox Chop Loop',cat:'Vocal',color:C.purple,type:'synth',preset:'Vox Chop',bars:2,fx:{revOn:true,revMix:.25},notes:[[67,0,.5],[70,.5,.5],[72,1,.75],[70,2,.5],[67,2.5,.5],[65,3,1],[63,4,.5],[65,4.5,.5],[67,5,1],[70,6.5,.5],[67,7,.75]]},
 {id:'lofi',name:'Lo-Fi Drum Loop',cat:'Drums',color:C.amber,type:'drums',preset:'Lo-Fi Kit',bars:1,steps:'lofi',fx:{revOn:true,revMix:.12,revSize:1}},
 {id:'club',name:'808 Club Loop',cat:'Drums',color:C.amber,type:'drums',preset:'808 Club',bars:1,steps:'four'},
 {id:'bass',name:'Analog Bass Loop',cat:'Bass',color:C.blue,type:'synth',preset:'Analog Bass',bars:2,notes:[[36,0,.5],[36,.75,.25],[48,1.5,.5],[36,2,.5],[39,3,.5],[32,4,.5],[32,4.75,.25],[44,5.5,.5],[34,6,.5],[34,7,.5]]},
 {id:'pad',name:'Synth Pad Swell',cat:'Pads',color:C.teal,type:'synth',preset:'Synth Pad',bars:2,fx:{revOn:true,revMix:.45,revSize:3.5},notes:[[48,0,7.6],[55,0,7.6],[60,0,7.6],[63,0,7.6]]},
 {id:'rhodes',name:'Rhodes Chords',cat:'Keys',color:C.mint,type:'synth',preset:'Rhodes',bars:2,fx:{revOn:true,revMix:.2},notes:[[48,0,3.5],[58,0,3.5],[63,0,3.5],[67,0,3.5],[44,4,3.5],[55,4,3.5],[60,4,3.5],[63,4,3.5]]}
];
const LIB_MIDI=[
 {name:'Lo-fi chords',type:'synth',preset:'Rhodes',bars:4,notes:()=>[[60,63,67,70],[56,60,63,67],[55,58,63,67],[55,58,62,65]].flatMap((ch,b)=>chordAt(ch,b*4,3.5,.6))},
 {name:'Trap 808 line',type:'synth',preset:'808 Bass',bars:2,notes:()=>[N(36,0,1.5,1),N(36,1.75,.25,.7),N(39,2,1,.9),N(34,4,1.5,1),N(34,5.75,.25,.6),N(31,6,1.5,.9)]},
 {name:'Bright arp',type:'synth',preset:'Pluck',bars:2,notes:()=>[60,63,67,72,67,63,60,63,58,62,65,70,65,62,58,62].map((p,i)=>N(p,i/2,.45,i%4?.6:.9))},
 {name:'House stabs',type:'synth',preset:'Saw Lead',bars:2,notes:()=>[0,1,2,3,4,5,6,7].flatMap(b=>chordAt(b<4?[60,63,67]:[58,62,65],b+.5,.25,.7))},
 {name:'Boom bap beat',type:'drums',preset:'Hip-Hop Kit',bars:1,steps:'boombap'},
 {name:'Four on the floor',type:'drums',preset:'House Kit',bars:1,steps:'four'},
 {name:'Trap hats',type:'drums',preset:'808 Club',bars:1,steps:'trap'}
];
const STYLES=[
 {name:'Lo-Fi Drums',type:'drums',preset:'Lo-Fi Kit',prompt:'Dusty lo-fi hip-hop drums, lazy swung hats, soft snare'},
 {name:'Analog Bass',type:'synth',preset:'Analog Bass',prompt:'Funky analog bassline that locks with the kick'},
 {name:'Synth Pad',type:'synth',preset:'Synth Pad',prompt:'Slow evolving synth pad chords, wide and dreamy'},
 {name:'Trap 808',type:'drums',preset:'808 Club',prompt:'Trap beat with rolling hi-hats and sparse 808 kicks'},
 {name:'Rhodes Chords',type:'synth',preset:'Rhodes',prompt:'Smooth lo-fi rhodes chord progression, warm and jazzy'},
 {name:'Dreamy Arp',type:'synth',preset:'Pluck',prompt:'Sparkly arpeggio in 16th notes'}
];

/* ================= project model ================= */
function newTrack(type,name,color,preset){
  const t={id:uid(),name,type,color:color||TYPE_COLOR[type],volume:.8,pan:0,muted:false,soloed:false,preset:preset||(type==='drums'?'Hip-Hop Kit':type==='synth'?'Grand Piano':''),synth:{...SYNTH},kit:{...KIT},fx:{...FX,rack:[]}};
  if(type==='synth')Object.assign(t.synth,SYN_PRESETS[t.preset]||{});
  if(type==='drums')Object.assign(t.kit,KIT_PRESETS[t.preset]||{});
  return t;
}
function newClip(t,start,dur,name){
  const c={id:uid(),trackId:t.id,start,duration:dur,name:name||t.preset||t.name,loopLen:t.type==='drums'?4:Math.min(dur,16),offset:0};
  if(t.type==='synth')c.notes=[];
  if(t.type==='drums')c.steps=DRUMS.map(()=>Array(16).fill(0));
  return c;
}
function genClip(t,s,start,bpm){const c=newClip(t,start,s.bars*4,s.name);c.gen=s.id;c.genBpm=bpm;c.lenSec=s.bars*4*60/bpm;c.bufKey=s.id+'@'+bpm;return c}
function base(title,bpm,key){return{id:uid(),title,bpm,key,loop:true,loopStart:0,loopEnd:16,snap:1,master:.8,metro:false,pos:0,tracks:[],clips:[],selTrack:null,selClip:null,lyrics:{lines:[''],scheme:'AABB',vibe:''},updated:Date.now()}}
const DEMOS=[
 {title:'My First Beat',sub:'Hip-hop · 120 BPM · C Min',make(){
   const p=base('My First Beat',120,'C Min');
   const v=newTrack('audio','Audio Lead / Mic'),d=newTrack('drums','Drum / Beats',null,'Hip-Hop Kit'),m=newTrack('synth','MIDI / Synth',null,'Grand Piano'),b=newTrack('synth','Bass',C.blue,'Analog Bass');
   v.fx.revOn=true;v.fx.revMix=.2;v.fx.rack=['rev'];m.volume=.72;b.volume=.75;
   const vs=SAMPLES[0],v1=genClip(v,vs,0,120);v1.name='Lead Vocal';v1.lyrics=["Lost in the rhythm, I'm finding my way"];
   const v2=genClip(v,vs,8,120);v2.name='Lead Vocal';
   const d1=newClip(d,0,16,'Hip-Hop Kit');d1.steps=PATS.boombap;const d2=newClip(d,16,16,'Hip-Hop Kit');d2.steps=PATS.boombap2;
   const pc=newClip(m,0,32,'Grand Piano');pc.loopLen=16;
   [[60,63,67],[56,60,63],[55,58,63],[55,58,62]].forEach((ch,bar)=>{pc.notes.push(...chordAt(ch,bar*4,1.5,.7),...chordAt(ch,bar*4+2.5,1,.55));pc.notes.push(N(ch[2]+12,bar*4+1.5,.5,.5),N(ch[1]+12,bar*4+3.5,.5,.45))});
   const bc=newClip(b,0,32,'Bassline');bc.loopLen=16;
   [36,32,39,34].forEach((r,bar)=>[[0,.5,1,0],[.75,.25,.6,0],[1.5,.5,.9,0],[2,.5,.8,0],[2.5,.5,1,12],[3.5,.5,.7,0]].forEach(([s,l,vv,o])=>bc.notes.push(N(r+o,bar*4+s,l,vv))));
   p.tracks=[v,d,m,b];p.clips=[v1,v2,d1,d2,pc,bc];p.selTrack=m.id;p.selClip=pc.id;return p}},
 {title:'Lo-Fi Night',sub:'Chill · 84 BPM · A Min',make(){
   const p=base('Lo-Fi Night',84,'A Min');
   const k=newTrack('synth','Rhodes',null,'Rhodes'),d=newTrack('drums','Lo-Fi Drums',null,'Lo-Fi Kit'),pd=newTrack('audio','Texture'),bs=newTrack('synth','Bass',C.blue,'Analog Bass');
   k.fx={...k.fx,revOn:true,revMix:.3,delayOn:true,delayMix:.15,rack:['rev','delay'],eqHigh:-4,eqHighF:5000};bs.synth.cutoff=450;
   const kc=newClip(k,0,32,'Rhodes Keys');kc.loopLen=16;
   [[57,60,64,67],[53,57,60,65],[53,57,60,64],[52,56,59,62]].forEach((ch,b)=>kc.notes.push(...chordAt(ch,b*4,3.2,.6)));
   const dc=newClip(d,0,32,'Lo-Fi Kit');dc.steps=PATS.lofi;
   const pc=genClip(pd,SAMPLES[4],0,84);const pc2=genClip(pd,SAMPLES[4],16,84);
   const bc=newClip(bs,0,32,'Bass');bc.loopLen=16;[45,41,41,40].forEach((r,b)=>bc.notes.push(N(r,b*4,1.5,.9),N(r,b*4+2.5,1,.7)));
   p.tracks=[k,d,pd,bs];p.clips=[kc,dc,pc,pc2,bc];p.selTrack=k.id;p.selClip=kc.id;return p}},
 {title:'Club Starter',sub:'House · 124 BPM · F Min',make(){
   const p=base('Club Starter',124,'F Min');
   const d=newTrack('drums','Drums',null,'808 Club'),b=newTrack('synth','Bass',C.blue,'Analog Bass'),l=newTrack('synth','Stabs',null,'Saw Lead'),a=newTrack('audio','Vox',null);
   l.fx={...l.fx,delayOn:true,delayMix:.25,revOn:true,revMix:.2,rack:['delay','rev']};l.volume=.6;
   const dc=newClip(d,0,32,'Club Groove');dc.steps=PATS.four;
   const bc=newClip(b,0,32,'Offbeat Bass');bc.loopLen=16;[41,37,44,39].forEach((r,bar)=>[.5,1.5,2.5,3.5].forEach(s=>bc.notes.push(N(r,bar*4+s,.4,.85))));
   const lc=newClip(l,0,32,'Stabs');lc.loopLen=16;[[65,68,72],[65,68,73],[63,68,72],[63,67,70]].forEach((ch,bar)=>[0,.75,2.5].forEach(s=>lc.notes.push(...chordAt(ch,bar*4+s,.3,.65))));
   const ac=genClip(a,SAMPLES[0],16,124);
   p.tracks=[d,b,l,a];p.clips=[dc,bc,lc,ac];p.selTrack=d.id;p.selClip=dc.id;return p}}
];
function emptyProject(){const p=base('Untitled song',120,'C Min');const v=newTrack('audio','Audio Lead / Mic'),d=newTrack('drums','Drum / Beats'),m=newTrack('synth','MIDI / Synth');p.tracks=[v,d,m];p.selTrack=m.id;return p}
const num=(v,a,b,d)=>{v=+v;return Number.isFinite(v)?clamp(v,a,b):d};
const numObj=(src,def,lim=20000)=>{const o={...def};if(src&&typeof src==='object')for(const k in def){const v=src[k];if(typeof def[k]==='number'&&Number.isFinite(+v)&&Math.abs(+v)<=lim)o[k]=+v;else if(typeof def[k]==='boolean'&&typeof v==='boolean')o[k]=v}return o};
// Strict validation for anything loaded from storage or an imported file: known fields only, clamped numbers,
// sanitized strings, safe colours/ids. Nothing in a project is ever executed.
function normalize(p){
  if(!p||typeof p!=='object'||!Array.isArray(p.tracks)||!Array.isArray(p.clips))return null;
  if(p.tracks.length>64||p.clips.length>3000)return null;
  const b=base('Untitled song',120,'C Min');
  const o={...b,id:safeId(p.id)||uid(),title:safeText(p.title,60).trim()||b.title,bpm:Math.round(num(p.bpm,60,240,120)),key:KEYS.includes(p.key)?p.key:'C Min',
    loop:p.loop!==false,loopStart:num(p.loopStart,0,4096,0),loopEnd:num(p.loopEnd,1,4096,16),snap:[0,.25,.5,1,4].includes(p.snap)?p.snap:1,master:num(p.master,0,1,.8),
    metro:p.metro===true,pos:num(p.pos,0,4096,0),updated:num(p.updated,0,9e15,Date.now()),selTrack:safeId(p.selTrack),selClip:safeId(p.selClip)};
  if(o.loopEnd<=o.loopStart)o.loopEnd=o.loopStart+4;
  const L=p.lyrics&&typeof p.lyrics==='object'?p.lyrics:{};
  o.lyrics={lines:(Array.isArray(L.lines)?L.lines:['']).slice(0,4).map(x=>safeText(x,90)),scheme:['AABB','ABAB','ABCB','Free'].includes(L.scheme)?L.scheme:'AABB',vibe:safeText(L.vibe,80)};
  if(!o.lyrics.lines.length)o.lyrics.lines=[''];
  const types={};
  o.tracks=p.tracks.filter(t=>t&&['audio','drums','synth'].includes(t.type)).map(t=>{
    const id=safeId(t.id)||uid();types[id]=t.type;
    const synth=numObj(t.synth,SYNTH);synth.wave=['sine','triangle','square','sawtooth'].includes(t.synth&&t.synth.wave)?t.synth.wave:SYNTH.wave;synth.ftype=['lowpass','bandpass','highpass'].includes(t.synth&&t.synth.ftype)?t.synth.ftype:'lowpass';
    const fx=numObj(t.fx,{...FX,rack:undefined});fx.rack=Array.isArray(t.fx&&t.fx.rack)?[...new Set(t.fx.rack.filter(k=>['dist','delay','rev'].includes(k)))]:['dist','delay','rev'].filter(k=>fx[k+'On']);
    return{id,name:safeText(t.name,40).trim()||'Track',type:t.type,color:safeColor(t.color,TYPE_COLOR[t.type]),volume:num(t.volume,0,1,.8),pan:num(t.pan,-1,1,0),muted:t.muted===true,soloed:t.soloed===true,preset:safeText(t.preset,40),synth,kit:numObj(t.kit,KIT),fx};
  });
  o.clips=p.clips.filter(c=>c&&types[c.trackId]).map(c=>{
    const ty=types[c.trackId],x={id:safeId(c.id)||uid(),trackId:c.trackId,start:num(c.start,0,4096,0),duration:num(c.duration,.0625,4096,4),name:safeText(c.name,40).trim()||'Clip',loopLen:num(c.loopLen,.25,64,4),offset:num(c.offset,0,36000,0)};
    if(ty==='synth')x.notes=(Array.isArray(c.notes)?c.notes:[]).slice(0,5000).filter(n=>n&&typeof n==='object').map(n=>({id:safeId(n.id)||uid(),pitch:Math.round(num(n.pitch,0,127,60)),start:num(n.start,0,64,0),duration:num(n.duration,.01,64,.5),velocity:num(n.velocity,0,1,.8)}));
    if(ty==='drums')x.steps=[0,1,2,3].map(r=>Array.from({length:16},(_,i)=>num(Array.isArray(c.steps)&&Array.isArray(c.steps[r])?c.steps[r][i]:0,0,1,0)));
    if(ty==='audio'){
      if(typeof c.bufKey==='string'&&/^[a-z0-9@._-]{1,80}$/i.test(c.bufKey))x.bufKey=c.bufKey;
      if(SAMPLES.some(sm=>sm.id===c.gen)){x.gen=c.gen;x.genBpm=Math.round(num(c.genBpm,60,240,o.bpm));x.bufKey=x.gen+'@'+x.genBpm}
      if(c.lenSec!=null)x.lenSec=num(c.lenSec,0,36000,0);
      if(Array.isArray(c.markers))x.markers=c.markers.slice(0,400).filter(m=>m&&typeof m==='object').map(m=>({t:num(m.t,0,36000,0),text:safeText(m.text,200)}));
    }
    if(Array.isArray(c.lyrics))x.lyrics=c.lyrics.slice(0,4).map(y=>safeText(y,90));
    return x;
  });
  return o;
}

/* ================= state, storage, history ================= */
let S=null,buffers={},playing=false;
const ui={d:'inst',ppb:26,pppb:48,noteLen:.5,pSel:null,pClip:null,oct:3,aiOpen:true,theme:'dark',dragging:false,noClick:0,lastTap:null,laneTap:null,rec:null,confirm:null,lastVel:.8,style:null,aiBars:2,aiBusy:5,lineFocus:0,scrub:null,dictOn:false};
const STORE='echoflow.projects.v2',UIK='echoflow.ui';
let store={current:null,list:{}};
function loadStore(){
  try{const s=JSON.parse(localStorage.getItem(STORE));if(s&&s.list&&typeof s.list==='object'){store={current:safeId(s.current),list:{},trash:{}};for(const[k,v]of Object.entries(s.list)){const p=normalize(v);if(p){p.id=k.match(/^[a-z0-9_-]{1,48}$/i)?k:p.id;store.list[p.id]=p}}for(const[k,v]of Object.entries(s.trash||{})){const p=normalize(v&&v.p);if(p)store.trash[p.id]={p,at:num(v.at,0,9e15,Date.now())}}}}catch(e){}
  if(!store.trash)store.trash={};
  if(!Object.keys(store.list).length){try{const o=normalize(JSON.parse(localStorage.getItem('echoflow.v1')));if(o){o.title='My Old Song';store.list[o.id]=o}}catch(e){}}
  try{Object.assign(ui,JSON.parse(localStorage.getItem(UIK))||{})}catch(e){}
  ui.dragging=false;ui.rec=null;ui.confirm=null;ui.scrub=null;ui.dictOn=false;
}
function saveUI(){try{localStorage.setItem(UIK,JSON.stringify({theme:ui.theme,aiOpen:ui.aiOpen,oct:ui.oct,ppb:ui.ppb,dh:ui.dh}))}catch(e){}}
function saveNow(){S.updated=Date.now();store.list[S.id]=S;store.current=S.id;try{localStorage.setItem(STORE,JSON.stringify(store))}catch(e){toast('Phone storage is full — delete an old project')}}
let saveT=0,hist=[],hi=-1;
function save(){clearTimeout(saveT);saveT=setTimeout(()=>{pushHist();saveNow()},350)}
function pushHist(){const j=JSON.stringify(S);if(hist[hi]===j)return;hist=hist.slice(0,hi+1);hist.push(j);if(hist.length>80)hist.shift();hi=hist.length-1;renderUndo()}
function restore(j){S=JSON.parse(j);syncGraphs();ensureBuffers();renderAll();saveNow()}
function undo(){clearTimeout(saveT);pushHist();if(hi>0){hi--;restore(hist[hi]);renderUndo()}}
function redo(){if(hi<hist.length-1){hi++;restore(hist[hi]);renderUndo()}}
function renderUndo(){$('#bUndo').disabled=hi<=0;$('#bRedo').disabled=hi>=hist.length-1}
const trackOf=id=>S.tracks.find(t=>t.id===id);
const clipOf=id=>S.clips.find(c=>c.id===id);
const curTrack=()=>trackOf(S.selTrack)||S.tracks[0];
const audible=t=>{const solo=S.tracks.some(x=>x.soloed);return !t.muted&&(!solo||t.soloed)};
const snapB=b=>S.snap?Math.round(b/S.snap)*S.snap:b;
const gainOf=v=>v*v*1.25;

/* ================= audio engine ================= */
let ctx=null,RT=null,master,limiter,mAn,live=[];
function mkNoise(c){const b=c.createBuffer(1,c.sampleRate,c.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;return b}
const mkEngine=(c,out)=>({ctx:c,out,nodes:{},noise:mkNoise(c)});
function initAudio(){
  if(ctx){if(ctx.state!=='running')ctx.resume();return}
  const AC=window.AudioContext||window.webkitAudioContext;
  ctx=new AC({latencyHint:'interactive'});
  master=ctx.createGain();master.gain.value=S.master;
  limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-3;limiter.knee.value=0;limiter.ratio.value=20;limiter.attack.value=.002;limiter.release.value=.12;
  mAn=ctx.createAnalyser();mAn.fftSize=2048;
  master.connect(limiter);limiter.connect(mAn);mAn.connect(ctx.destination);
  RT=mkEngine(ctx,master);S.tracks.forEach(t=>buildGraph(RT,t));
  if(ctx.state!=='running')ctx.resume();
}
function curve(k){const n=2048,c=new Float32Array(n),d=Math.PI/180;for(let i=0;i<n;i++){const x=i*2/n-1;c[i]=(3+k)*x*20*d/(Math.PI+k*Math.abs(x))}return c}
function impulse(c,sec){const r=c.sampleRate,len=Math.floor(r*sec),b=c.createBuffer(2,len,r);for(let ch=0;ch<2;ch++){const d=b.getChannelData(ch);for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*(1-i/len)**2.6}return b}
function buildGraph(E,t){
  const c=E.ctx,g={};
  g.input=c.createGain();
  g.low=c.createBiquadFilter();g.low.type='lowshelf';
  g.mid=c.createBiquadFilter();g.mid.type='peaking';
  g.high=c.createBiquadFilter();g.high.type='highshelf';
  g.shaper=c.createWaveShaper();g.shaper.oversample='4x';
  g.post=c.createGain();g.dry=c.createGain();
  g.dSend=c.createGain();g.dL=c.createDelay(4);g.dR=c.createDelay(4);g.fb=c.createGain();g.merge=c.createChannelMerger(2);
  g.rSend=c.createGain();g.conv=c.createConvolver();g.rWet=c.createGain();
  g.pan=c.createStereoPanner?c.createStereoPanner():c.createGain();
  g.fader=c.createGain();g.an=c.createAnalyser();g.an.fftSize=512;
  g.input.connect(g.low);g.low.connect(g.mid);g.mid.connect(g.high);g.high.connect(g.shaper);g.shaper.connect(g.post);
  g.post.connect(g.dry);g.dry.connect(g.pan);
  g.post.connect(g.dSend);g.dSend.connect(g.dL);g.dL.connect(g.merge,0,0);g.dL.connect(g.dR);g.dR.connect(g.merge,0,1);g.dR.connect(g.fb);g.fb.connect(g.dL);g.merge.connect(g.pan);
  g.post.connect(g.rSend);g.rSend.connect(g.conv);g.conv.connect(g.rWet);g.rWet.connect(g.pan);
  g.pan.connect(g.fader);g.fader.connect(E.out);g.fader.connect(g.an);
  g.drive=null;g.rev=null;E.nodes[t.id]=g;applyE(E,t,true);
}
function dropGraph(id){const g=RT&&RT.nodes[id];if(g){try{g.fader.disconnect()}catch(e){}delete RT.nodes[id]}}
function syncGraphs(){if(!RT)return;Object.keys(RT.nodes).forEach(id=>{if(!id.startsWith('__')&&!trackOf(id))dropGraph(id)});S.tracks.forEach(t=>RT.nodes[t.id]?applyE(RT,t):buildGraph(RT,t));if(master)master.gain.value=S.master}
function applyE(E,t,instant){
  const g=E.nodes[t.id];if(!g)return;
  const f=t.fx,c=E.ctx,now=c.currentTime,sm=(p,v)=>instant?(p.value=v):p.setTargetAtTime(v,now,.015);
  sm(g.low.frequency,f.eqLowF);sm(g.mid.frequency,f.eqMidF);sm(g.mid.Q,f.eqMidQ);sm(g.high.frequency,f.eqHighF);
  sm(g.low.gain,f.eqLow);sm(g.mid.gain,f.eqMid);sm(g.high.gain,f.eqHigh);
  const dk=f.distOn?f.drive:-1;if(g.drive!==dk){g.drive=dk;g.shaper.curve=f.distOn?curve(f.drive):null}
  sm(g.post.gain,f.distOn?.55:1);
  const dt=f.delayTime*60/S.bpm;sm(g.dL.delayTime,dt);sm(g.dR.delayTime,dt);sm(g.fb.gain,f.feedback);sm(g.dSend.gain,f.delayOn?f.delayMix:0);
  if(f.revOn&&g.rev!==f.revSize){g.rev=f.revSize;const nc=c.createConvolver();nc.buffer=impulse(c,f.revSize);try{g.rSend.disconnect(g.conv);g.conv.disconnect()}catch(e){}g.conv=nc;g.rSend.connect(nc);nc.connect(g.rWet)}
  sm(g.rSend.gain,f.revOn?f.revMix:0);
  if(g.pan.pan)sm(g.pan.pan,t.pan);
  sm(g.fader.gain,(t.id.startsWith('__')||audible(t))?gainOf(t.volume):0);
}
const applyT=t=>RT&&applyE(RT,t);
function track(E,v){if(E===RT)live.push(v)}
function synthVoice(E,t,midi,time,dur,vel,hold){
  const c=E.ctx,g=E.nodes[t.id];if(!g)return null;const p=t.synth;
  time=Math.max(time,c.currentTime);
  const o1=c.createOscillator(),o2=c.createOscillator(),f=c.createBiquadFilter(),a=c.createGain();
  o1.type=o2.type=p.wave;o1.frequency.value=o2.frequency.value=mtof(midi);o2.detune.value=p.detune;
  f.type=p.ftype||'lowpass';f.frequency.value=p.cutoff;f.Q.value=p.res;
  const pk=vel*p.gain*.35,atkEnd=time+(hold?p.attack:Math.min(p.attack,Math.max(dur,.005)));
  a.gain.setValueAtTime(0,time);a.gain.linearRampToValueAtTime(pk,atkEnd);a.gain.setTargetAtTime(pk*p.sustain,atkEnd,p.decay/3+.001);
  o1.connect(f);o2.connect(f);f.connect(a);a.connect(g.input);
  const oscs=[o1,o2];
  if(p.lfoDepth>0){const l=c.createOscillator(),lg=c.createGain();l.frequency.value=p.lfoRate;lg.gain.value=p.lfoDepth*p.cutoff*.9;l.connect(lg);lg.connect(f.frequency);oscs.push(l)}
  const end=hold?time+30:Math.max(time+dur,atkEnd+.005),stopAt=end+p.release*1.6+.05;
  if(!hold)a.gain.setTargetAtTime(0,end,p.release/4+.001);
  oscs.forEach(o=>{o.start(time);o.stop(stopAt)});
  const kill=at=>{if(a.gain.cancelAndHoldAtTime)a.gain.cancelAndHoldAtTime(at);else{const v=a.gain.value;a.gain.cancelScheduledValues(at);a.gain.setValueAtTime(v,at)}};
  track(E,{end:stopAt,stop(){const n=c.currentTime;kill(n);a.gain.setTargetAtTime(0,n,.01);oscs.forEach(o=>{try{o.stop(n+.06)}catch(e){}})}});
  return{release(){const n=c.currentTime;kill(n);a.gain.setTargetAtTime(0,n,p.release/4+.001);oscs.forEach(o=>{try{o.stop(n+p.release*1.6+.05)}catch(e){}})}};
}
function drum(E,t,row,time,vel){
  const c=E.ctx,g=E.nodes[t.id];if(!g)return;
  time=Math.max(time,c.currentTime);
  const k=t.kit,dec=k.decay,tf=2**(k.tune/12),out=g.input,srcs=[];
  const env=(gn,v,len)=>{gn.gain.setValueAtTime(v,time);gn.gain.exponentialRampToValueAtTime(.001,time+len)};
  const noise=len=>{const s=c.createBufferSource();s.buffer=E.noise;s.start(time);s.stop(time+len);srcs.push(s);return s};
  if(row===0){const o=c.createOscillator(),a=c.createGain();o.frequency.setValueAtTime(160*tf,time);o.frequency.exponentialRampToValueAtTime(42*tf,time+.12);env(a,vel,.45*dec);o.connect(a);a.connect(out);o.start(time);o.stop(time+.5*dec+.05);srcs.push(o)}
  else if(row===1){const n=noise(.4),hp=c.createBiquadFilter(),a=c.createGain();hp.type='highpass';hp.frequency.value=1200*tf;env(a,vel*.6,.2*dec);n.connect(hp);hp.connect(a);a.connect(out);
    const o=c.createOscillator(),b=c.createGain();o.type='triangle';o.frequency.value=190*tf;env(b,vel*.5,.1*dec);o.connect(b);b.connect(out);o.start(time);o.stop(time+.2);srcs.push(o)}
  else if(row===2){const n=noise(.2),hp=c.createBiquadFilter(),a=c.createGain();hp.type='highpass';hp.frequency.value=7000*tf;env(a,vel*.32,.05*dec);n.connect(hp);hp.connect(a);a.connect(out)}
  else{const n=noise(.45),bp=c.createBiquadFilter(),a=c.createGain();bp.type='bandpass';bp.frequency.value=1500*tf;bp.Q.value=1;a.gain.setValueAtTime(0,time);
    for(let j=0;j<3;j++){a.gain.setValueAtTime(vel*.8,time+j*.012);a.gain.exponentialRampToValueAtTime(.05,time+j*.012+.01)}
    a.gain.setValueAtTime(vel*.6,time+.036);a.gain.exponentialRampToValueAtTime(.001,time+.036+.18*dec);n.connect(bp);bp.connect(a);a.connect(out)}
  track(E,{end:time+.6*dec,stop(){srcs.forEach(s=>{try{s.stop()}catch(e){}})}});
}
function playBuf(E,t,buf,time,off,dur){
  const c=E.ctx,g=E.nodes[t.id];if(!g)return;
  const s=c.createBufferSource();s.buffer=buf;s.connect(g.input);
  off=clamp(off,0,buf.duration);const d=Math.max(.01,Math.min(dur,buf.duration-off));
  s.start(Math.max(time,c.currentTime),off,d);track(E,{end:time+d+.1,stop(){try{s.stop()}catch(e){}}});
}
function click(time,acc){const o=ctx.createOscillator(),g=ctx.createGain();o.frequency.value=acc?1760:1180;g.gain.setValueAtTime(acc?.35:.22,time);g.gain.exponentialRampToValueAtTime(.001,time+.05);o.connect(g);g.connect(limiter);o.start(time);o.stop(time+.06)}
function stopVoices(){live.forEach(v=>v.stop());live=[]}

/* ================= scheduler & transport ================= */
let t0=0,p0=0,schedE=0,freshNext=true,timer=0;
const elapsedAt=time=>(time-t0)*S.bpm/60;
function arrAt(e){let x=p0+e;if(S.loop&&p0<S.loopEnd&&x>=S.loopEnd){const L=S.loopEnd-S.loopStart;x=S.loopStart+((x-S.loopEnd)%L)}return x}
function curPos(){if(ui.scrub!=null)return ui.scrub;if(!playing||!ctx)return S.pos;const e=elapsedAt(ctx.currentTime);return e<0?p0:Math.max(0,arrAt(e))}
function clipEvents(c,t){if(t.type==='synth')return c.notes;const ev=[];c.steps.forEach((row,r)=>row.forEach((v,i)=>{if(v>0)ev.push({start:i/4,pitch:r,velocity:v,duration:.25})}));return ev}
function scheduleArr(E,a1,a2,toTime,fresh){
  const spb=60/S.bpm;
  for(const c of S.clips){
    const t=trackOf(c.trackId);if(!t||!audible(t)||!E.nodes[t.id])continue;
    const cs=c.start,ce=c.start+c.duration;if(ce<=a1||cs>=a2)continue;
    if(t.type==='audio'){const B=buffers[c.bufKey];if(!B)continue;
      if(cs>=a1&&cs<a2)playBuf(E,t,B.buf,toTime(cs),c.offset,c.duration*spb);
      else if(fresh&&cs<a1)playBuf(E,t,B.buf,toTime(a1),c.offset+(a1-cs)*spb,(ce-a1)*spb);
      continue}
    const L=c.loopLen,evs=clipEvents(c,t),r1=Math.max(a1,cs)-cs,r2=Math.min(a2,ce)-cs;
    for(let k=Math.floor(r1/L);k*L<r2;k++)for(const n of evs){
      if(n.start>=L)continue;const r=k*L+n.start;if(r<r1||r>=r2)continue;const time=toTime(cs+r);
      if(t.type==='synth')synthVoice(E,t,n.pitch,time,Math.min(n.duration,L-n.start,c.duration-r)*spb,n.velocity);else drum(E,t,n.pitch,time,n.velocity);
    }
  }
  if(E===RT&&S.metro)for(let b=Math.ceil(a1-1e-9);b<a2;b++)click(toTime(b),b%4===0);
}
function tick(){
  const e2=elapsedAt(ctx.currentTime+.12);if(e2<=schedE)return;
  const spb=60/S.bpm;let e=schedE,guard=0;
  while(e<e2-1e-9&&guard++<64){
    const a=arrAt(e),fresh=freshNext;freshNext=false;
    const segEnd=(S.loop&&p0<S.loopEnd&&a<S.loopEnd)?S.loopEnd:Infinity,len=Math.min(e2-e,segEnd-a),ee=e;
    if(len>1e-7)scheduleArr(RT,a,a+len,ab=>t0+(ee+(ab-a))*spb,fresh);
    if(segEnd!==Infinity&&a+len>=segEnd-1e-9)freshNext=true;
    e+=Math.max(len,1e-7);
  }
  schedE=e2;const n=ctx.currentTime;live=live.filter(v=>v.end>n-.1);
}
function play(){initAudio();if(playing)return;playing=true;p0=S.pos;t0=ctx.currentTime+.06;schedE=0;freshNext=true;timer=setInterval(tick,25);tick();renderTransport()}
function pause(){if(!playing)return;S.pos=curPos();playing=false;clearInterval(timer);stopVoices();if(ui.rec)commitRec();renderTransport();save()}
function stopAll(){pause();S.pos=0;const tl=$('#tl');if(tl)tl.scrollLeft=0;renderTransport();save()}
function relocate(pos){pos=Math.max(0,pos);S.pos=pos;if(!playing)return;stopVoices();p0=pos;t0=ctx.currentTime+.03;schedE=0;freshNext=true}
function setBpm(v){
  v=clamp(Math.round(v)||120,60,240);if(v===S.bpm)return;
  const cur=curPos(),old=S.bpm;S.bpm=v;$('#bpm').value=v;
  S.clips.forEach(c=>{if(c.gen){c.offset=c.offset*old/v;c.genBpm=v;c.bufKey=c.gen+'@'+v;c.lenSec=c.duration*60/v}else if(c.lenSec)c.duration=c.lenSec*v/60});
  S.tracks.forEach(applyT);if(playing)relocate(cur);ensureBuffers();renderTL();renderTop();save();
}

/* ================= recording (MIDI from keys and pads) ================= */
function toggleRec(){
  if(ui.rec){commitRec();renderTransport();return}
  const t=curTrack();
  if(!t||t.type==='audio'){toast(t?'Microphone recording isn\'t available here — pick a MIDI or drum track to record':'Add a track first');return}
  initAudio();ui.rec={track:t.id,notes:[],held:{}};if(!playing)play();renderTransport();
  toast('Recording — play the '+(t.type==='drums'?'pads':'keyboard'));
}
function commitRec(){
  const r=ui.rec;ui.rec=null;renderTransport();if(!r||!r.notes.length)return;
  const t=trackOf(r.track);if(!t)return;
  const s0=Math.floor(Math.min(...r.notes.map(n=>n.start))/4)*4,e1=Math.max(...r.notes.map(n=>n.start+(n.duration||.25)));
  const bars=Math.max(1,Math.ceil((e1-s0)/4)),c=newClip(t,s0,bars*4,'Recorded');
  if(t.type==='synth'){c.loopLen=bars*4;r.notes.forEach(n=>c.notes.push(N(n.pitch,Math.round((n.start-s0)*16)/16,Math.max(.0625,n.duration),n.velocity)))}
  else r.notes.forEach(n=>{const i=Math.round(((n.start-s0)%4)*4)%16;c.steps[n.pitch][i]=Math.max(c.steps[n.pitch][i],Math.round(n.velocity*10)/10)});
  S.clips.push(c);S.selClip=c.id;renderTL();renderDrawer();save();toast(`Recorded ${r.notes.length} ${t.type==='drums'?'hits':'notes'}`);
}
function ensureGraph(t){initAudio();if(!RT.nodes[t.id])buildGraph(RT,t)}
const held={};
function noteOn(id,t,pitch,vel){
  ensureGraph(t);const h=synthVoice(RT,t,pitch,ctx.currentTime,0,vel,true);
  held[id]={h,pitch,vel,start:ui.rec&&ui.rec.track===t.id&&playing?curPos():null};
}
function noteOff(id){
  const n=held[id];if(!n)return;delete held[id];n.h&&n.h.release();
  if(n.start!=null&&ui.rec){let d=curPos()-n.start;if(d<=0)d=.25;ui.rec.notes.push({pitch:n.pitch,start:n.start,duration:d,velocity:n.vel})}
}
function hit(t,row,vel){ensureGraph(t);drum(RT,t,row,ctx.currentTime,vel);if(ui.rec&&ui.rec.track===t.id&&playing)ui.rec.notes.push({pitch:row,start:curPos(),velocity:vel})}

/* ================= rendered loops & imported audio ================= */
function peaksOf(buf){const ch=buf.getChannelData(0),n=600,blk=Math.max(1,Math.floor(ch.length/n)),pk=new Array(n).fill(0);let mx=0;
  for(let i=0;i<n;i++){let m=0;for(let j=i*blk;j<(i+1)*blk&&j<ch.length;j+=8){const v=Math.abs(ch[j]);if(v>m)m=v}pk[i]=m;if(m>mx)mx=m}
  if(mx>0)for(let i=0;i<n;i++)pk[i]/=mx;return pk}
const rendering={};
async function renderSample(s,bpm){
  const key=s.id+'@'+bpm;if(buffers[key])return buffers[key];if(rendering[key])return rendering[key];
  rendering[key]=(async()=>{
    const spb=60/bpm,len=Math.ceil(s.bars*4*spb*44100),oc=new OfflineAudioContext(2,len,44100);
    const E=mkEngine(oc,oc.destination),t=newTrack(s.type,'r',null,s.preset);t.id='r';t.volume=.95;Object.assign(t.fx,s.fx||{});
    const prev=S.bpm;S.bpm=bpm;buildGraph(E,t);S.bpm=prev;
    if(s.type==='synth')s.notes.forEach(([p,st,d,v=.85])=>synthVoice(E,t,p,st*spb,d*spb,v));
    else{const st=PATS[s.steps];for(let b=0;b<s.bars;b++)st.forEach((row,r)=>row.forEach((v,i)=>{if(v)drum(E,t,r,(b*4+i/4)*spb,v)}))}
    const buf=await oc.startRendering();return buffers[key]={buf,peaks:peaksOf(buf)};
  })();
  try{return await rendering[key]}finally{delete rendering[key]}
}
async function ensureBuffers(){
  const need=S.clips.filter(c=>c.bufKey&&!buffers[c.bufKey]);if(!need.length)return;
  for(const c of need){
    if(c.gen){const s=SAMPLES.find(x=>x.id===c.gen);if(s)await renderSample(s,c.genBpm||S.bpm)}
    else{try{const b=await db.getAudio(c.bufKey);if(b)buffers[c.bufKey]={buf:b,peaks:peaksOf(b)}}catch(e){}}
  }
  renderTL();
}
$('#file').addEventListener('change',async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;initAudio();toast('Loading '+f.name+'…');
  try{
    const ab=await f.arrayBuffer(),buf=await new Promise((res,rej)=>{const p=ctx.decodeAudioData(ab,res,rej);if(p&&p.then)p.then(res,rej)});
    const key='imp-'+uid();buffers[key]={buf,peaks:peaksOf(buf)};
    const t=targetTrack('audio');const c=newClip(t,Math.floor(curPos()/4)*4,buf.duration*S.bpm/60,f.name.replace(/\.[^.]+$/,'').slice(0,40));
    c.bufKey=key;c.lenSec=buf.duration;db.putAudio(key,buf).catch(()=>{});S.clips.push(c);S.selClip=c.id;S.selTrack=t.id;closeSheet();renderAll();save();toast('Imported '+c.name);
  }catch(err){toast('Could not read that audio file')}
});
function targetTrack(type,preset){
  let t=curTrack();if(t&&t.type===type)return t;
  t=S.tracks.find(x=>x.type===type);if(t)return t;
  t=newTrack(type,type==='audio'?'Audio '+(S.tracks.length+1):type==='drums'?'Drums':'Synth',null,preset);S.tracks.push(t);if(RT)buildGraph(RT,t);return t;
}

/* ================= top bar ================= */
function renderTop(){
  $('#sub').textContent=`${S.title} • ${S.bpm} BPM • 4/4 • ${S.key}`;
  $('#bpm').value=S.bpm;$('#keyTxt').textContent=S.key;$('#keySel').value=S.key;
  $('#bTheme').innerHTML=ic(ui.theme==='dark'?'sun':'moon');
  renderTransport();renderUndo();
}
function renderTransport(){
  $('#bPlay').innerHTML=ic(playing?'pause':'play');$('#bPlay').setAttribute('aria-label',playing?'Pause':'Play');
  $('#bRec').classList.toggle('on',!!ui.rec);$('#bRec').setAttribute('aria-pressed',!!ui.rec);
  $('#bMetro').classList.toggle('on',!!S.metro);$('#bLoop').classList.toggle('on',!!S.loop);
  const r=$('#loopr');if(r)r.classList.toggle('off',!S.loop);
}
function initTop(){
  $('#keySel').innerHTML=KEYS.map(k=>`<option>${k}</option>`).join('');
  [['bUndo','undo'],['bRedo','redo'],['bStop','stop'],['bRec','rec'],['bMetro','metro'],['bLoop','loop'],['bLib','lib'],['bSet','gear']].forEach(([id,n])=>$('#'+id).innerHTML=ic(n));
  $('#bPlay').onclick=()=>{initAudio();playing?pause():play()};
  $('#bStop').onclick=stopAll;
  $('#bRec').onclick=toggleRec;
  $('#bMetro').onclick=()=>{S.metro=!S.metro;renderTransport();save()};
  $('#bLoop').onclick=()=>{S.loop=!S.loop;renderTransport();if(playing)relocate(curPos());save()};
  $('#bUndo').onclick=undo;$('#bRedo').onclick=redo;
  $('#bTheme').onclick=()=>{ui.theme=ui.theme==='dark'?'light':'dark';document.body.classList.toggle('light',ui.theme==='light');renderTop();saveUI();if(ui.d==='fx')drawEq()};
  $('#bLib').onclick=()=>openSheet('library');$('#bSet').onclick=()=>openSheet('settings');
  $('#projBtn').onclick=()=>openSheet('project');
  $('#aiPill').onclick=()=>{location.hash='#/lab/musicgen'};
  $('#bpm').addEventListener('change',e=>setBpm(+e.target.value));
  $('#bpm').addEventListener('input',e=>{const v=+e.target.value;if(v>=60&&v<=240)setBpm(v)});
  $('#keySel').addEventListener('change',e=>{S.key=e.target.value;renderTop();if(ui.d==='midi')renderDrawer();save()});
}

/* ================= timeline ================= */
function songBeats(){let m=0;S.clips.forEach(c=>m=Math.max(m,c.start+c.duration));return Math.max(64,Math.ceil((Math.max(m,S.loopEnd)+16)/16)*16)}
function preview(c,t){
  const D=c.duration;let s='';
  if(t.type==='audio'){
    const B=buffers[c.bufKey];if(!B)return c.gen?'<em>Rendering…</em>':'<em>Audio not loaded — import it again</em>';
    const n0=B.peaks.length,i0=Math.floor(c.offset/B.buf.duration*n0),i1=Math.min(n0,Math.ceil((c.offset+c.lenSec)/B.buf.duration*n0)),n=Math.max(1,i1-i0);
    let d='M0 1';for(let i=0;i<n;i++)d+=`L${i} ${(1-.92*(B.peaks[i0+i]||0)).toFixed(3)}`;for(let i=n-1;i>=0;i--)d+=`L${i} ${(1+.92*(B.peaks[i0+i]||0)).toFixed(3)}`;
    return`<svg viewBox="0 0 ${n} 2" preserveAspectRatio="none"><path d="${d}Z" stroke="none"/></svg>`;
  }
  const L=c.loopLen;
  for(let k=1;k*L<D;k++)s+=`<line x1="${k*L}" x2="${k*L}" y1="0" y2="10" vector-effect="non-scaling-stroke"/>`;
  if(t.type==='synth'){
    if(c.notes.length){const ps=c.notes.map(n=>n.pitch),lo=Math.min(...ps)-1,hi=Math.max(...ps)+1,R=hi-lo;
      for(let k=0;k*L<D;k++)for(const n of c.notes){if(n.start>=L)continue;const x=k*L+n.start;if(x>=D)continue;
        s+=`<rect x="${x}" y="${((hi-n.pitch-.5)/R*10).toFixed(2)}" width="${Math.max(.08,Math.min(n.duration,D-x)-.04)}" height="${Math.max(.7,8/R).toFixed(2)}" rx=".08" stroke="none"/>`}}
  }else{
    const amp=[4.6,3.4,1.6,2.8],w=[.9,.45,.12,.35];
    for(let k=0;k*L<D;k++)c.steps.forEach((row,r)=>row.forEach((v,i)=>{const x=k*L+i/4;if(v&&x<D){const a=(amp[r]*(.4+v*.6)).toFixed(2),ww=Math.min(w[r],D-x);s+=`<path d="M${x} 5L${(x+.03).toFixed(2)} ${(5-a).toFixed(2)}L${(x+ww).toFixed(2)} 5L${(x+.03).toFixed(2)} ${(5+ +a).toFixed(2)}Z" stroke="none" opacity="${(.5+v*.5).toFixed(2)}"/>`}}));
  }
  return`<svg viewBox="0 0 ${D} 10" preserveAspectRatio="none">${s}</svg>`;
}
function clipHTML(c,t){
  const mk=c.markers&&t.type==='audio'?c.markers.map(m=>{const x=(m.t-(c.offset||0))*S.bpm/60*ui.ppb;return x>=0&&x<c.duration*ui.ppb-8?`<span class="mk" style="left:${x}px">${esc(m.text)}</span>`:''}).join(''):'';
  const lyr=c.lyrics&&c.lyrics.length?`<div class="lyr"><b>Lyrics ·</b> ${esc(c.lyrics[0])}${c.lyrics.length>1?' …':''}</div>`:'';
  return`<div class="clip${c.id===S.selClip?' sel':''}" data-c="${c.id}" style="left:${c.start*ui.ppb}px;width:${Math.max(10,c.duration*ui.ppb)}px;--c:${t.color}"><div class="ch">${esc(c.name)}</div>${preview(c,t)}${mk}${lyr}<i class="tr l"></i><i class="tr r"></i></div>`;
}
function renderTL(){
  const B=songBeats(),W=B*ui.ppb,grid=$('#grid');if(!grid)return;
  let h=`<div class="row rr"><div class="head corner"><button data-a="add" aria-label="Add track">${ic('plus')}</button><button data-a="mixer" aria-label="Open mixer">${ic('sliders')}</button></div><div class="ruler" id="ruler" style="width:${W}px">`;
  h+=`<div class="loop${S.loop?'':' off'}" id="loopr" style="left:${S.loopStart*ui.ppb}px;width:${(S.loopEnd-S.loopStart)*ui.ppb}px"><i class="lh l"></i><i class="lh r"></i></div>`;
  for(let b=0;b<B/4;b++)h+=`<span class="bn" style="left:${b*4*ui.ppb}px">${b+1}</span>`;
  h+=`<i id="phh"></i></div></div>`;
  S.tracks.forEach((t,i)=>{
    h+=`<div class="row${t.id===S.selTrack?' sel':''}" data-t="${t.id}"><div class="head" style="--c:${t.color}"><div class="hr"><span class="tn">${esc(t.name)}</span><span class="tnum">${i+1}</span></div><input type="range" class="mini" min="0" max="1" step="0.01" value="${t.volume}" style="--p:${t.volume*100}%" aria-label="${esc(t.name)} volume"><div class="hr"><button class="pl m${t.muted?' on':''}" data-a="mute" aria-label="Mute">M</button><button class="pl s${t.soloed?' on':''}" data-a="solo" aria-label="Solo">S</button><button class="pl ti" data-a="opts" aria-label="Track options">${ic(typeIcon(t.type))}</button></div></div><div class="lane" style="width:${W}px">`;
    for(const c of S.clips)if(c.trackId===t.id)h+=clipHTML(c,t);
    h+=`</div></div>`;
  });
  h+=`<div class="row fill"><div class="head" style="--c:transparent;justify-content:center"><button data-a="add" class="hint" style="background:none;border:1px dashed var(--hair)">${ic('plus')} Track</button></div><div class="lane" style="width:${W}px"></div></div><div class="ph" id="ph"></div>`;
  grid.innerHTML=h;grid.style.setProperty('--ppb',ui.ppb+'px');
  renderCbar();renderTransport();
}
function renderCbar(){
  const c=clipOf(S.selClip),el=$('#cbar');
  if(!c){el.classList.remove('on');return}
  const t=trackOf(c.trackId);
  el.innerHTML=`${t.type!=='audio'?`<button data-ca="edit">${ic('edit')}Edit</button>`:''}<button data-ca="dup">${ic('copy')}Duplicate</button><button data-ca="del" class="del">${ic('trash')}Delete</button>`;
  el.classList.add('on');
}
const beatAtX=x=>(x-$('#ruler').getBoundingClientRect().left)/ui.ppb;
function cloneClip(c){const n=JSON.parse(JSON.stringify(c));n.id=uid();if(n.notes)n.notes.forEach(x=>x.id=uid());return n}
function rotate(c,t,by){
  const L=c.loopLen,ph=((by%L)+L)%L;
  if(t.type==='synth')c.notes=c.notes.filter(x=>x.start<L).map(x=>({...x,start:((x.start-ph)%L+L)%L}));
  else if(t.type==='drums'){const s=Math.round(ph*4)%16;c.steps=c.steps.map(r=>r.slice(s).concat(r.slice(0,s)))}
}
function splitClip(c,at){
  const rel=at-c.start;if(rel<=.01||rel>=c.duration-.01)return false;
  const t=trackOf(c.trackId),n=cloneClip(c);n.start=at;n.duration=c.duration-rel;c.duration=rel;
  if(t.type==='audio'){const spb=60/S.bpm;n.offset=c.offset+rel*spb;n.lenSec=n.duration*spb;c.lenSec=rel*spb}else rotate(n,t,rel);
  delete n.lyrics;S.clips.push(n);return true;
}
function openEditor(c){S.selClip=c.id;S.selTrack=c.trackId;setDrawer('midi')}
function clipDown(e,el){
  e.preventDefault();
  const c=clipOf(el.dataset.c),t=trackOf(c.trackId),side=e.target.classList.contains('tr')?(e.target.classList.contains('l')?'l':'r'):null;
  const o={start:c.start,dur:c.duration,off:c.offset};let moved=false,dy=0;
  if(S.selClip!==c.id||S.selTrack!==t.id){S.selClip=c.id;S.selTrack=t.id;$$('.clip.sel').forEach(x=>x.classList.remove('sel'));el.classList.add('sel');$$('.row.sel').forEach(x=>x.classList.remove('sel'));el.closest('.row').classList.add('sel');renderCbar();if(ui.d!=='lyr')renderDrawer()}
  const minD=S.snap||.25;
  drag(e,(dx,ddy)=>{
    if(!moved&&Math.hypot(dx,ddy)<6)return;moved=true;const db=dx/ui.ppb;
    if(side==='r'){let d=Math.max(minD,snapB(o.dur+db));if(t.type==='audio'){const B=buffers[c.bufKey];if(B)d=Math.min(d,(B.buf.duration-c.offset)*S.bpm/60)}c.duration=d;el.style.width=d*ui.ppb+'px'}
    else if(side==='l'){let ns=clamp(snapB(o.start+db),0,o.start+o.dur-minD);if(t.type==='audio')ns=Math.max(ns,o.start-o.off*S.bpm/60);c.start=ns;c.duration=o.start+o.dur-ns;el.style.left=ns*ui.ppb+'px';el.style.width=c.duration*ui.ppb+'px'}
    else{c.start=Math.max(0,snapB(o.start+db));el.style.left=c.start*ui.ppb+'px';dy=ddy;el.style.transform=`translateY(${ddy}px)`}
  },()=>{
    if(!moved){const now=performance.now();if(ui.lastTap&&ui.lastTap.id===c.id&&now-ui.lastTap.t<380){ui.lastTap=null;if(t.type!=='audio')openEditor(c)}else ui.lastTap={id:c.id,t:now};return}
    if(side==='l'){const d=c.start-o.start;if(t.type==='audio'){c.offset=o.off+d*60/S.bpm;c.lenSec=c.duration*60/S.bpm}else rotate(c,t,d)}
    if(side==='r'&&t.type==='audio')c.lenSec=c.duration*60/S.bpm;
    if(!side){const nt=S.tracks[S.tracks.indexOf(t)+Math.round(dy/ROWH)];if(nt&&nt!==t&&nt.type===t.type){c.trackId=nt.id;S.selTrack=nt.id}}
    renderTL();save();
  });
}
function rulerDown(e){
  e.preventDefault();
  const lh=e.target.closest('.lh');
  if(lh){const left=lh.classList.contains('l'),q=Math.max(1,S.snap||1),sn=b=>Math.round(b/q)*q,o={s:S.loopStart,e:S.loopEnd};
    drag(e,dx=>{const db=dx/ui.ppb;if(left)S.loopStart=clamp(sn(o.s+db),0,S.loopEnd-q);else S.loopEnd=Math.max(S.loopStart+q,sn(o.e+db));const r=$('#loopr');r.style.left=S.loopStart*ui.ppb+'px';r.style.width=(S.loopEnd-S.loopStart)*ui.ppb+'px'},()=>{if(playing)relocate(curPos());save()});return}
  const at=ev=>Math.max(0,snapB(beatAtX(ev.clientX)));
  ui.scrub=at(e);
  drag(e,(dx,dy,ev)=>{ui.scrub=at(ev)},()=>{const p=ui.scrub;ui.scrub=null;relocate(p);save()});
}
function initTL(){
  const grid=$('#grid');
  grid.addEventListener('pointerdown',e=>{
    if(e.button>0)return;const cl=e.target.closest('.clip');if(cl)return clipDown(e,cl);
    if(e.target.closest('#ruler'))return rulerDown(e);
  });
  grid.addEventListener('input',e=>{if(!e.target.classList.contains('mini'))return;const t=trackOf(e.target.closest('.row').dataset.t);t.volume=+e.target.value;e.target.style.setProperty('--p',t.volume*100+'%');applyT(t);save()});
  grid.addEventListener('click',e=>{
    if(!clickOk())return;
    const a=e.target.closest('[data-a]'),row=e.target.closest('.row[data-t]');
    if(a){const k=a.dataset.a;
      if(k==='add')return openSheet('addtrack');if(k==='mixer')return openSheet('mixer');
      const t=trackOf(row.dataset.t);
      if(k==='mute'){t.muted=!t.muted;S.tracks.forEach(applyT);renderTL();renderTools();save();return}
      if(k==='solo'){t.soloed=!t.soloed;S.tracks.forEach(applyT);renderTL();renderTools();save();return}
      if(k==='opts'){S.selTrack=t.id;return openSheet('track')}
    }
    if(!row)return;
    if(e.target.closest('.head')){S.selTrack=row.dataset.t;renderTL();renderDrawer();renderTools();return}
    if(e.target.classList.contains('lane')){
      const t=trackOf(row.dataset.t),now=performance.now(),b=Math.floor(beatAtX(e.clientX)/4)*4;
      if(ui.laneTap&&ui.laneTap.t===t.id&&now-ui.laneTap.at<380){
        ui.laneTap=null;
        if(t.type==='audio'){S.selTrack=t.id;openSheet('library','Samples');return}
        const c=newClip(t,b,4);c.loopLen=4;S.clips.push(c);S.selClip=c.id;S.selTrack=t.id;renderTL();renderDrawer();save();toast('New clip — double-tap it to edit');return;
      }
      ui.laneTap={t:t.id,at:now};S.selTrack=t.id;S.selClip=null;renderTL();renderDrawer();renderTools();
    }
  });
  $('#cbar').addEventListener('click',e=>{
    const b=e.target.closest('[data-ca]');if(!b)return;const c=clipOf(S.selClip);if(!c)return;
    if(b.dataset.ca==='edit')openEditor(c);
    else if(b.dataset.ca==='dup'){const n=cloneClip(c);n.start=c.start+c.duration;S.clips.push(n);S.selClip=n.id;renderTL();save()}
    else{S.clips=S.clips.filter(x=>x!==c);S.selClip=null;renderTL();renderDrawer();save()}
  });
  pinch($('#tl'),()=>ui.ppb,v=>{const tl=$('#tl'),mid=(tl.scrollLeft+tl.clientWidth/2-HEADW)/ui.ppb;ui.ppb=clamp(v,8,90);renderTL();tl.scrollLeft=mid*ui.ppb+HEADW-tl.clientWidth/2;saveUI()});
}

/* ================= generic gestures ================= */
function drag(e,move,up){
  const sx=e.clientX,sy=e.clientY;ui.dragging=true;
  const mv=ev=>{ev.preventDefault();move(ev.clientX-sx,ev.clientY-sy,ev)};
  const end=ev=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',end);removeEventListener('pointercancel',end);ui.dragging=false;ui.noClick=performance.now();up&&up(ev)};
  addEventListener('pointermove',mv,{passive:false});addEventListener('pointerup',end);addEventListener('pointercancel',end);
}
const clickOk=()=>performance.now()-ui.noClick>300;
function pinch(el,get,set){
  let d0=0,v0=0,raf=0,want=0;
  el.addEventListener('touchstart',e=>{if(e.touches.length===2){d0=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY)||1;v0=get()}},{passive:true});
  el.addEventListener('touchmove',e=>{if(e.touches.length===2&&d0){e.preventDefault();want=v0*(Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY)||1)/d0;if(!raf)raf=requestAnimationFrame(()=>{raf=0;set(want)})}},{passive:false});
  el.addEventListener('touchend',e=>{if(e.touches.length<2)d0=0},{passive:true});
}
function twoTap(key,btn,fn){
  if(ui.confirm===key){ui.confirm=null;fn();return}
  ui.confirm=key;const old=btn.innerHTML;btn.textContent='Tap again to confirm';
  setTimeout(()=>{if(ui.confirm===key){ui.confirm=null;btn.innerHTML=old}},2600);
}

/* ================= drawer ================= */
function setDrawer(d){ui.d=d;$$('#dtabs button').forEach(b=>{const on=b.dataset.d===d;b.classList.toggle('on',on);b.setAttribute('aria-selected',on)});$('#drawer').classList.remove('mini');renderDrawer()}
function renderDrawer(){({inst:renderInst,midi:renderMidi,fx:renderFx,lyr:renderLyr})[ui.d]()}
const trackChips=sel=>`<div class="chips" style="margin-bottom:8px">${S.tracks.map(x=>`<button class="chip tchip${x.id===sel?' on':''}" data-sel="${x.id}" style="--c:${x.color}">${esc(x.name)}</button>`).join('')}</div>`;
function fmt(v,u){
  if(u==='s')return v<1?Math.round(v*1000)+' ms':v.toFixed(2)+' s';
  if(u==='Hz')return v>=1000?(v/1000).toFixed(1)+' kHz':v.toFixed(v<10?1:0)+' Hz';
  if(u==='%')return Math.round(v*100)+'%';if(u==='dB')return(v>0?'+':'')+(+v).toFixed(1)+' dB';
  if(u==='st')return(v>0?'+':'')+v+' st';if(u==='ct')return v+' ct';if(u==='x')return(+v).toFixed(2)+'×';
  return(+v).toFixed(v<10?1:0);
}
const SPEC={
 synth:[['detune','Detune',0,50,1,'ct'],['attack','Attack',.001,2,0,'s',1],['decay','Decay',.01,2,0,'s',1],['sustain','Sustain',0,1,.01,'%'],['release','Release',.01,3,0,'s',1],['cutoff','Cutoff',60,12000,0,'Hz',1],['res','Resonance',.1,20,.1,''],['lfoRate','LFO rate',.1,20,0,'Hz',1],['lfoDepth','LFO depth',0,1,.01,'%'],['gain','Level',0,1,.01,'%']],
 kit:[['tune','Tune',-12,12,1,'st'],['decay','Decay',.3,2,.01,'x']],
 dist:[['drive','Drive',0,100,1,'']],
 delay:[['feedback','Feedback',0,.9,.01,'%'],['delayMix','Mix',0,1,.01,'%']],
 rev:[['revSize','Size',.3,6,.1,'s'],['revMix','Mix',0,1,.01,'%']],
 mix:[['volume','Volume',0,1,.01,'%'],['pan','Pan',-1,1,.01,'pan']]
};
const SPECMAP={};Object.entries(SPEC).forEach(([o,l])=>l.forEach(s=>SPECMAP[o+'.'+s[0]]=s));
const fmtP=(v,u)=>u==='pan'?(Math.abs(v)<.01?'Center':(v<0?'L ':'R ')+Math.round(Math.abs(v)*100)):fmt(v,u);
function sliders(o,data,spec){
  return spec.map(([k,label,min,max,step,u,log])=>{const v=data[k],val=log?Math.round(Math.log(v/min)/Math.log(max/min)*1000):v;
    return`<label class="sl"><span>${label}</span><input type="range" data-o="${o}" data-k="${k}" min="${log?0:min}" max="${log?1000:max}" step="${log?1:step}" value="${val}"><output>${fmtP(v,u)}</output></label>`}).join('');
}
function sliderInput(e,t){
  const el=e.target;if(!el.dataset||!el.dataset.k||el.type!=='range')return false;
  const o=el.dataset.o,k=el.dataset.k,sp=SPECMAP[o+'.'+k];if(!sp)return false;
  let v=+el.value;if(sp[6])v=sp[2]*(sp[3]/sp[2])**(v/1000);
  const obj=o==='mix'?t:t[o];obj[k]=v;el.nextElementSibling.textContent=fmtP(v,sp[5]);
  if(o!=='synth'){applyT(t);if(o==='mix')renderTLsoon()}
  if(o==='kit')drawEnv();save();return true;
}
let tlT=0;const renderTLsoon=()=>{clearTimeout(tlT);tlT=setTimeout(renderTL,200)};

/* ---------- Instrument tab ---------- */
function renderInst(){
  const t=curTrack(),b=$('#dbody');
  if(!t){b.innerHTML='<p class="hint">Add a track to start.</p>';return}
  let h=`<div class="dh" style="--c:${t.color}">`;
  if(t.type==='synth')h+=`<select id="preset" class="psel" aria-label="${esc(t.name)} instrument preset">${Object.keys(SYN_PRESETS).map(p=>`<option${t.preset===p?' selected':''}>${p}</option>`).join('')}${t.preset&&!SYN_PRESETS[t.preset]?`<option selected>${esc(t.preset)}</option>`:''}</select><div class="oct"><button data-oct="-1" aria-label="Octave down">${ic('left')}</button><span>Octave ${ui.oct}</span><button data-oct="1" aria-label="Octave up">${ic('right')}</button></div>`;
  else if(t.type==='drums')h+=`<select id="preset" class="psel" aria-label="${esc(t.name)} drum kit">${Object.keys(KIT_PRESETS).map(p=>`<option${t.preset===p?' selected':''}>${p}</option>`).join('')}</select>`;
  h+=`${t.type==='audio'?`<b style="flex:1">${esc(t.name)}</b>`:''}<button class="chip${ui.aiOpen?' on':''}" id="aiTog" style="margin-left:auto">${ic('spark')} AI</button></div>`;
  if(t.type==='synth'){
    h+=`<div class="kb" id="kb" style="--c:${t.color}">${kbd()}</div>`;
    if(ui.aiOpen)h+=aiCard(t);
    h+=`<details class="snd"><summary>Edit sound</summary><div class="seg" style="margin-bottom:8px">${['sine','triangle','square','sawtooth'].map(w=>`<button data-wave="${w}" class="${t.synth.wave===w?'on':''}">${w==='sawtooth'?'Saw':w[0].toUpperCase()+w.slice(1)}</button>`).join('')}</div>${sliders('synth',t.synth,SPEC.synth)}</details>`;
  }else if(t.type==='drums'){
    h+=`<div class="pads" id="pads">${DRUMS.map((d,i)=>`<button class="pad" data-pad="${i}" style="--c:${t.color}">${d}<small class="hint">${['Q','W','E','R'][i]}</small></button>`).join('')}</div>`;
    h+=`<div class="card env"><canvas id="envc" aria-label="Drum envelope"></canvas><div>${sliders('kit',t.kit,SPEC.kit)}</div></div>`;
    h+=drumClipCard(t);
    if(ui.aiOpen)h+=aiCard(t);
  }else{
    h+=`<div class="card"><h3>${ic('wave')} Audio track</h3><p class="hint">Add a ready-made loop from the Library, or import a sound file from your phone. Microphone recording isn't available in this page.</p><div class="brow"><button class="cta" id="openLib">${ic('lib')} Open Library</button><label class="btn" for="file">${ic('dl','style="transform:rotate(180deg)"')} Import audio</label></div></div>`;
    if(ui.aiOpen)h+=aiCard(t);
  }
  b.innerHTML=h;
  if(t.type==='drums')requestAnimationFrame(drawEnv);
}
function kbd(){
  const W=[0,2,4,5,7,9,11,12,14,16,17,19,21,23],w=100/W.length,bl=[];
  W.forEach((s,i)=>{if([0,2,5,7,9].includes(s%12)&&i<W.length)bl.push([s+1,i])});
  return W.map((s,i)=>`<div class="wk" data-s="${s}" style="left:calc(${i*w}% + 1px);width:calc(${w}% - 2px)">${s%12===0?`<small>C${ui.oct+Math.floor(s/12)}</small>`:''}</div>`).join('')+bl.map(([s,i])=>`<div class="bk" data-s="${s}" style="left:${(i+1)*w-w*.31}%;width:${w*.62}%"></div>`).join('');
}
function drumClipCard(t){
  let c=clipOf(S.selClip);if(!c||c.trackId!==t.id)c=S.clips.find(x=>x.trackId===t.id);
  if(!c)return`<div class="card"><h3>Step sequencer</h3><p class="hint">This track has no pattern clip yet.</p><button class="cta" id="newPat">${ic('plus')} Create pattern clip</button></div>`;
  return`<div class="card"><div class="ch3"><h3>${esc(c.name)} <small>1-bar pattern, repeats</small></h3><button class="tg" data-clr="${c.id}">Clear</button></div>${stepGrid(c,t)}</div>`;
}
function stepGrid(c,t){
  let h=`<div class="seq" style="--c:${t.color}" data-clip="${c.id}">`;
  c.steps.forEach((row,r)=>{h+=`<div class="dl">${DRUMS[r]}</div>`;row.forEach((v,i)=>h+=`<button class="st${v?' on':''}${Math.floor(i/4)%2?' q':''}" data-r="${r}" data-i="${i}" style="--v:${v}" aria-label="${DRUMS[r]} step ${i+1}"></button>`)});
  return h+'</div><p class="hint" style="margin:8px 0 0">Tap a step: on → soft → off.</p>';
}
function drawEnv(){
  const cv=$('#envc');if(!cv)return;const t=curTrack();if(!t||t.type!=='drums')return;
  const dpr=devicePixelRatio||1,W=cv.clientWidth,H=cv.clientHeight;cv.width=W*dpr;cv.height=H*dpr;const g=cv.getContext('2d');g.scale(dpr,dpr);
  const amb=getComputedStyle(document.body).getPropertyValue('--amber').trim()||'#F4A236',dec=t.kit.decay,tune=t.kit.tune;
  g.strokeStyle='rgba(139,144,166,.18)';g.lineWidth=1;for(let i=1;i<4;i++){g.beginPath();g.moveTo(i*W/4,0);g.lineTo(i*W/4,H);g.stroke()}
  const pts=[];for(let i=0;i<=60;i++){const x=i/60,y=x<.04?x/.04:Math.exp(-(x-.04)*6/dec);pts.push([8+x*(W-16),H-8-y*(H-16)*(.75+tune/48)])}
  const gr=g.createLinearGradient(0,0,0,H);gr.addColorStop(0,amb+'88');gr.addColorStop(1,amb+'00');
  g.beginPath();g.moveTo(8,H-8);pts.forEach(p=>g.lineTo(p[0],p[1]));g.lineTo(W-8,H-8);g.closePath();g.fillStyle=gr;g.fill();
  g.beginPath();pts.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.strokeStyle=amb;g.lineWidth=2.5;g.shadowColor=amb;g.shadowBlur=10;g.stroke();g.shadowBlur=0;
  g.fillStyle='#8B90A6';g.font='11px Inter';g.fillText('Amp envelope',10,16);
}
function aiCard(t){
  return`<div class="card ai"><div class="ch3"><h3>${ic('spark','style="color:var(--acc2)"')} MusicGen Audio Lab <small>on-device AI</small></h3><button class="xb" id="aiX" aria-label="Hide">${ic('x')}</button></div>
  <p class="hint" style="margin:0 0 10px">Generate a 4–12 second stem on your phone, record guitar against it, shape it with the FX rack, then Move to DAW.</p>
  <div class="brow" style="margin-top:0"><button class="cta" id="openMg">${ic('spark')} Open MusicGen Lab</button><button id="openLy">Lyric Lab</button><button id="openWh">Whisper Lab</button></div></div>`;
}
/* ---------- MIDI editor tab ---------- */
let rowBg='';
function renderMidi(){
  const b=$('#dbody'),c=clipOf(S.selClip),t=c&&trackOf(c.trackId);
  if(!c||t.type==='audio'){
    const list=S.clips.filter(x=>{const tt=trackOf(x.trackId);return tt&&tt.type!=='audio'});
    b.innerHTML=`<p class="hint" style="margin-top:0">Pick a clip to edit (or double-tap one on the timeline).</p><div class="pick">${list.map(x=>{const tt=trackOf(x.trackId);return`<button data-pick="${x.id}" style="--c:${tt.color}">${esc(tt.name)} · ${esc(x.name)}</button>`}).join('')||'<span class="hint">No MIDI or drum clips yet — double-tap an empty lane to make one.</span>'}</div>`;return}
  if(t.type==='drums'){b.innerHTML=`<div class="dh"><b style="color:${t.color}">${esc(t.name)} · ${esc(c.name)}</b><span class="sp"></span><button class="tg" data-clr="${c.id}">Clear</button></div>${stepGrid(c,t)}`;return}
  const old=$('#roll'),keep=old&&ui.pClip===c.id?{l:old.scrollLeft,t:old.scrollTop}:null,sel=c.notes.find(n=>n.id===ui.pSel),sc=scaleSet(S.key);
  const L=c.loopLen,W=L*ui.pppb,H=(PHI-PLO+1)*PRH;
  {const st=[];for(let i=0;i<12;i++){const m=PHI-i,col=sc.has(m%12)?'rgba(139,144,166,.10)':'rgba(0,0,0,.22)';st.push(`${col} ${i*PRH}px ${(i+1)*PRH}px`)}rowBg=`repeating-linear-gradient(180deg,${st.join(',')})`}
  let keys='',notes='',vb='';
  for(let m=PHI;m>=PLO;m--)keys+=`<div class="key${BLACK.includes(m%12)?' blk':''}" data-m="${m}">${m%12===0?nName(m):''}</div>`;
  for(const n of c.notes){if(n.start>=L)continue;const s=n.id===ui.pSel?' sel':'';
    notes+=`<div class="note${s}" data-n="${n.id}" style="left:${n.start*ui.pppb}px;top:${(PHI-n.pitch)*PRH}px;width:${Math.max(6,Math.min(n.duration,L-n.start)*ui.pppb-1)}px;opacity:${(.5+n.velocity*.5).toFixed(2)}"><i class="rz"></i></div>`;
    vb+=`<i class="vb${s}" data-n="${n.id}" style="left:${n.start*ui.pppb}px;height:${n.velocity*100}%"></i>`}
  const bg=`linear-gradient(90deg,rgba(139,144,166,.35) 1px,transparent 1px) 0 0/${ui.pppb*4}px 100%,linear-gradient(90deg,rgba(139,144,166,.12) 1px,transparent 1px) 0 0/${ui.pppb}px 100%,linear-gradient(0deg,rgba(139,144,166,.07) 1px,transparent 1px) 0 0/100% ${PRH}px,${rowBg},var(--bg)`;
  b.innerHTML=`<div class="mwrap" style="--c:${t.color}">
   <div class="dh"><b style="color:${t.color}">${esc(c.name)}</b>
    <select id="pLen" aria-label="Loop length">${[1,2,4,8].map(x=>`<option value="${x*4}"${L===x*4?' selected':''}>${x} bar${x>1?'s':''}</option>`).join('')}</select>
    <select id="pNote" aria-label="New note length">${[[.25,'1/16'],[.5,'1/8'],[1,'1/4'],[2,'1/2'],[4,'1 bar']].map(([v,l])=>`<option value="${v}"${ui.noteLen===v?' selected':''}>Note ${l}</option>`).join('')}</select>
    <button class="ib" id="pzo" aria-label="Zoom out" style="width:40px;height:40px">−</button><button class="ib" id="pzi" aria-label="Zoom in" style="width:40px;height:40px">+</button>
    <button class="tg" id="pClr">Clear</button></div>
   <div class="aig" style="margin-bottom:8px"><label>Transpose clip <output id="trO">0 st</output><input type="range" id="tr" min="-12" max="12" step="1" value="0"></label><label>Velocity <output id="pVO">${sel?Math.round(sel.velocity*100)+'%':'—'}</output><input type="range" id="pV" min="0.05" max="1" step="0.01" value="${sel?sel.velocity:ui.lastVel}"${sel?'':' disabled'}></label></div>
   <div class="roll" id="roll"><div class="rollin"><div class="keys">${keys}</div><div class="pgrid" id="pgrid" style="width:${W}px;height:${H}px;background:${bg}">${notes}<div class="ph" id="pph" style="display:none"></div></div></div></div>
   <div class="vlane" id="vlane"><div class="vin" style="width:${W}px">${vb}</div></div>
   <p class="hint" style="margin:6px 0 0">${sel?`${nName(sel.pitch)} selected · tap it again to delete · drag its right edge to resize`:'Tap the grid to add a note · pinch to zoom · rows in '+esc(S.key)+' are lighter'}</p></div>`;
  const roll=$('#roll');
  if(keep){roll.scrollLeft=keep.l;roll.scrollTop=keep.t}else{const ps=c.notes.map(n=>n.pitch),avg=ps.length?ps.reduce((a,b2)=>a+b2)/ps.length:60;roll.scrollTop=(PHI-avg)*PRH-roll.clientHeight/2}
  $('#vlane').scrollLeft=roll.scrollLeft;ui.pClip=c.id;
  roll.addEventListener('scroll',()=>{$('#vlane').scrollLeft=roll.scrollLeft});
  pinch(roll,()=>ui.pppb,v=>{ui.pppb=clamp(v,20,160);renderMidi()});
}
function audition(t,m){if(!t||t.type==='audio')return;ensureGraph(t);t.type==='drums'?drum(RT,t,m,ctx.currentTime,.9):synthVoice(RT,t,m,ctx.currentTime,.3,.8)}

/* ---------- Effects tab ---------- */
const EQP={'Flat':[0,120,0,1000,1,0,6000],'Warm':[3,140,-1.5,2500,.8,-3,7000],'Bright':[-1,120,1.5,3000,1,4,7000],'Vocal presence':[-4,160,3,2500,1.2,2,9000],'Lo-Fi':[-6,250,3,1000,.8,-10,3200],'Bass boost':[6,90,-1,600,1,0,6000]};
let eqDrag=null;
function renderFx(){
  const t=curTrack(),b=$('#dbody');if(!t){b.innerHTML='';return}
  const f=t.fx,rack=f.rack||[];
  const PL={dist:['Distortion','distOn',SPEC.dist],delay:['Stereo delay','delayOn',SPEC.delay],rev:['Reverb','revOn',SPEC.rev]};
  let h=trackChips(t.id);
  h+=`<div class="card" style="margin-top:0"><div class="ch3"><h3>Parametric EQ</h3><select id="eqP" aria-label="EQ preset"><option value="">Preset…</option>${Object.keys(EQP).map(k=>`<option>${k}</option>`).join('')}</select></div><canvas class="eqc" id="eqc" aria-label="EQ curve: drag the three points"></canvas><div class="eqr" id="eqr"></div></div>`;
  h+=`<div class="card"><h3 style="margin-bottom:6px">Track mix</h3>${sliders('mix',t,SPEC.mix)}</div>`;
  rack.forEach(k=>{const[name,on,sp]=PL[k];
    h+=`<div class="card"><div class="ch3"><h3>${ic('plug')} ${name}</h3><button class="tg${f[on]?' on':''}" data-tg="${on}" aria-pressed="${!!f[on]}">${f[on]?'On':'Off'}</button><button class="xb" data-rm="${k}" aria-label="Remove ${name}">${ic('x')}</button></div>
    ${k==='delay'?`<label class="sl"><span>Time</span><select data-dt aria-label="Delay time">${[[.25,'1/16'],[.5,'1/8'],[.75,'1/8 dotted'],[1,'1/4'],[1.5,'1/4 dotted']].map(([v,l])=>`<option value="${v}"${f.delayTime===v?' selected':''}>${l}</option>`).join('')}</select><output></output></label>`:''}${sliders('fx',f,sp)}</div>`});
  h+=`<div class="brow"><button class="cta" id="addPlug">${ic('plus')} Add plugin</button><button id="openMix">${ic('sliders')} Mixer</button></div>`;
  b.innerHTML=h;requestAnimationFrame(drawEq);
}
let eqC=null;
function eqMath(){if(!eqC)eqC=new (window.OfflineAudioContext||window.webkitOfflineAudioContext)(1,128,44100);return eqC}
function eqBands(f){return[{k:'Low',g:'eqLow',fr:'eqLowF',col:'#A74FFF',type:'lowshelf',lo:30,hi:800},{k:'Mid',g:'eqMid',fr:'eqMidF',col:'#2DD4BF',type:'peaking',lo:120,hi:8000},{k:'High',g:'eqHigh',fr:'eqHighF',col:'#F4A236',type:'highshelf',lo:1500,hi:16000}]}
function drawEq(){
  const cv=$('#eqc');if(!cv)return;const t=curTrack(),f=t.fx;
  const dpr=devicePixelRatio||1,W=cv.clientWidth,H=cv.clientHeight;if(!W)return;cv.width=W*dpr;cv.height=H*dpr;const g=cv.getContext('2d');g.scale(dpr,dpr);
  const xf=fr=>Math.log(fr/20)/Math.log(1000)*W,yd=db=>H/2-db/15*(H/2-14);
  g.strokeStyle='rgba(139,144,166,.16)';g.lineWidth=1;g.fillStyle='#8B90A6';g.font='10px Inter';
  [50,100,200,500,1000,2000,5000,10000].forEach(fr=>{const x=xf(fr);g.beginPath();g.moveTo(x,0);g.lineTo(x,H);g.stroke();if([100,1000,10000].includes(fr))g.fillText(fr>=1000?fr/1000+'k':fr,x+3,H-5)});
  [-12,-6,6,12].forEach(d=>{const y=yd(d);g.beginPath();g.moveTo(0,y);g.lineTo(W,y);g.stroke()});
  g.strokeStyle='rgba(139,144,166,.35)';g.beginPath();g.moveTo(0,H/2);g.lineTo(W,H/2);g.stroke();
  const n=Math.max(64,Math.floor(W)),fq=new Float32Array(n),tot=new Float32Array(n),mag=new Float32Array(n),ph=new Float32Array(n),oc=eqMath();
  for(let i=0;i<n;i++)fq[i]=20*1000**(i/(n-1));
  eqBands(f).forEach(b=>{const q=oc.createBiquadFilter();q.type=b.type;q.frequency.value=f[b.fr];q.gain.value=f[b.g];if(b.type==='peaking')q.Q.value=f.eqMidQ;q.getFrequencyResponse(fq,mag,ph);for(let i=0;i<n;i++)tot[i]+=20*Math.log10(mag[i]||1e-6)});
  const gr=g.createLinearGradient(0,0,W,0);gr.addColorStop(0,'#A74FFF');gr.addColorStop(.38,'#4B8BFF');gr.addColorStop(.68,'#2DD4BF');gr.addColorStop(1,'#F4A236');
  g.beginPath();g.moveTo(0,H/2);for(let i=0;i<n;i++)g.lineTo(i/(n-1)*W,yd(clamp(tot[i],-18,18)));g.lineTo(W,H/2);g.closePath();g.globalAlpha=.32;g.fillStyle=gr;g.fill();g.globalAlpha=1;
  g.beginPath();for(let i=0;i<n;i++){const x=i/(n-1)*W,y=yd(clamp(tot[i],-18,18));i?g.lineTo(x,y):g.moveTo(x,y)}g.strokeStyle=gr;g.lineWidth=2.5;g.shadowColor='#8B5CF6';g.shadowBlur=14;g.stroke();g.shadowBlur=0;
  eqBands(f).forEach(b=>{const x=xf(f[b.fr]),y=yd(f[b.g]);g.beginPath();g.arc(x,y,10,0,7);g.fillStyle=b.col;g.shadowColor=b.col;g.shadowBlur=12;g.fill();g.shadowBlur=0;g.fillStyle='#0F111A';g.font='bold 10px Inter';g.textAlign='center';g.fillText(b.k[0],x,y+3.5);g.textAlign='left'});
  const r=$('#eqr');if(r)r.innerHTML=eqBands(f).map(b=>`<span><b style="color:${b.col}">${b.k}</b>${fmt(f[b.fr],'Hz')} · ${fmt(f[b.g],'dB')}</span>`).join('');
}
function eqDown(e){
  const cv=e.currentTarget,t=curTrack(),f=t.fx,r=cv.getBoundingClientRect(),W=r.width,H=r.height;
  const xf=fr=>Math.log(fr/20)/Math.log(1000)*W,yd=db=>H/2-db/15*(H/2-14),px=e.clientX-r.left,py=e.clientY-r.top;
  let best=null,bd=40;eqBands(f).forEach(b=>{const d=Math.hypot(xf(f[b.fr])-px,yd(f[b.g])-py);if(d<bd){bd=d;best=b}});
  if(!best){const bs=eqBands(f);best=bs.reduce((a,b)=>Math.abs(xf(f[b.fr])-px)<Math.abs(xf(f[a.fr])-px)?b:a)}
  e.preventDefault();
  const set=ev=>{const x=clamp(ev.clientX-r.left,0,W),y=clamp(ev.clientY-r.top,0,H);f[best.fr]=Math.round(clamp(20*1000**(x/W),best.lo,best.hi));f[best.g]=Math.round(clamp((H/2-y)/(H/2-14)*15,-15,15)*2)/2;applyT(t);drawEq()};
  set(e);drag(e,(dx,dy,ev)=>set(ev),save);
}

/* ---------- AI Co-Writer tab ---------- */
function syl(word){let w=word.toLowerCase().replace(/[^a-z]/g,'');if(!w)return 0;if(w.length<=3)return 1;w=w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/,'').replace(/^y/,'');const m=w.match(/[aeiouy]{1,2}/g);return Math.max(1,m?m.length:1)}
const sylLine=l=>l.split(/\s+/).reduce((a,w)=>a+syl(w),0);
const rhymeTags=sc=>({AABB:['A','A','B','B'],ABAB:['A','B','A','B'],ABCB:['A','B','C','B']}[sc]||['–','–','–','–']);
function renderLyr(){
  const L=S.lyrics,b=$('#dbody'),tags=rhymeTags(L.scheme),c=clipOf(S.selClip);
  b.innerHTML=`<div class="card" style="margin-top:0"><div class="ch3"><h3>${ic('mic','style="color:var(--acc2)"')} Lyric booth</h3><span class="guard">1–4 lines</span></div>
   <div class="seg" style="margin-bottom:10px" role="group" aria-label="Rhyme scheme">${['AABB','ABAB','ABCB','Free'].map(s=>`<button data-sch="${s}" class="${L.scheme===s?'on':''}">${s}</button>`).join('')}</div>
   ${L.lines.map((l,i)=>`<div class="ln"><span class="rl">${tags[i]}</span><input class="in" data-l="${i}" value="${esc(l)}" maxlength="90" placeholder="${i?'Next line…':'Write a line'}"><span class="syl"><b>${sylLine(l)}</b>syl</span><button class="xb" data-rml="${i}" aria-label="Remove line"${L.lines.length<2?' disabled':''}>${ic('x')}</button></div>`).join('')}
   <div class="brow" style="margin-top:2px"><button id="addLine"${L.lines.length>=4?' disabled':''}>${ic('plus')} Line</button><button class="cta" id="openLyLab">${ic('spark')} Write with AI</button></div>
   <input class="in" id="vibe" style="margin-top:10px" placeholder="Topic or mood (optional)" value="${esc(L.vibe||'')}" maxlength="80">
   <div class="brow"><button id="pinL"${c?'':' disabled'}>${ic('pin')} ${c?'Pin to "'+esc(c.name)+'"':'Select a clip to pin lyrics'}</button>${c&&c.lyrics?`<button id="unpinL">Unpin</button>`:''}</div></div>
   <div class="card"><div class="ch3"><h3>${ic('sliders')} Arrangement assistant</h3></div>
   <p class="hint" style="margin:0 0 8px">Reads your tracks and clips and suggests a layout: section order, where guitar, drums and bass sit, layering and transitions. Runs on your phone with the lyric model.</p>
   <div class="brow" style="margin-top:0"><button class="cta" id="asstGo"${ui.asstBusy?' disabled':''}>${ic('spark')} Get layout pointers</button>${ui.asstBusy?'<button id="asstStop">Stop</button>':''}</div>
   <div class="msg" id="asstMsg">${esc(ui.asstMsg||'')}</div><div class="asst" id="asstOut"${ui.asstOut?'':' hidden'}>${esc(ui.asstOut||'')}</div></div>`;
}
function songSummary(){
  const bar=b=>Math.floor(b/4)+1,end=Math.max(4,...S.clips.map(c=>c.start+c.duration));
  return `Tempo ${S.bpm} BPM, key ${S.key}, 4/4, ${Math.ceil(end/4)} bars so far.\nTracks:\n`+S.tracks.map((t,i)=>{const cs=S.clips.filter(c=>c.trackId===t.id).sort((a,b)=>a.start-b.start);
    return `${i+1}. ${t.name} (${t.type==='synth'?'MIDI '+t.preset:t.type==='drums'?'drums, '+t.preset:'audio'})${t.muted?' [muted]':''}: ${cs.length?cs.map(c=>`"${c.name}" bars ${bar(c.start)}-${bar(c.start+c.duration-.01)}`).join(', '):'no clips yet'}`}).join('\n')
    +(S.lyrics.lines.some(x=>x.trim())?`\nLyric idea: ${S.lyrics.lines.filter(x=>x.trim()).join(' / ')}`:'');
}
function labLLMPref(){try{return(JSON.parse(localStorage.getItem('echoflow.labs.v1'))||{}).prefs?.llm||'auto'}catch(e){return'auto'}}
async function asstRun(){
  ui.asstBusy=true;ui.asstOut='';ui.asstMsg='Starting the lyric model…';renderLyr();
  const say=m=>{ui.asstMsg=m;const el=$('#asstMsg');if(el)el.textContent=m};
  try{
    const r=await llmRun({
      messages:[{role:'system',content:'You are a music producer helping someone arrange a song in a phone DAW. Give short, practical, numbered pointers that name the actual tracks and bar numbers. No preamble.'},
        {role:'user',content:songSummary()+'\n\nSuggest how to lay this song out in the DAW: a section order with bar ranges (Intro, Verse, Chorus, Bridge, Outro), where the guitar goes versus the drum and bass parts, layering and spacing, and transitions. At most 8 short points.'}],
      maxTokens:380,temperature:.6,pref:labLLMPref(),
      onProgress:m=>{if(m.stage==='download'&&m.total)say(`Downloading the lyric model · ${(m.loaded/1048576).toFixed(0)} / ${(m.total/1048576).toFixed(0)} MB (one time only)`);else if(m.stage==='loading')say('Loading the model on '+(m.device==='webgpu'?'GPU':'CPU')+'…');else if(m.stage==='fallback')say(m.message)},
      onToken:m=>{ui.asstOut=m.text;const o=$('#asstOut');if(o){o.hidden=false;o.textContent=m.text}say('Thinking…')}
    });
    ui.asstOut=r.text.trim();ui.asstMsg='Done on '+(r.device==='webgpu'?'GPU':'CPU')+'.';
  }catch(e){if(e.code!=='unloaded')ui.asstMsg='Couldn’t finish: '+String(e.message||e).slice(0,160)}
  finally{ui.asstBusy=false;if(ui.d==='lyr')renderLyr()}
}
/* ---------- drawer events ---------- */
function initDrawer(){
  const b=$('#dbody');
  $('#dtabs').addEventListener('click',e=>{const x=e.target.closest('[data-d]');if(x)setDrawer(x.dataset.d)});
  $('#grab').addEventListener('pointerdown',e=>{
    e.preventDefault();const dr=$('#drawer'),wh=$('#work').clientHeight,h0=dr.getBoundingClientRect().height;
    let mv=false;drag(e,(dx,dy)=>{if(Math.abs(dy)>4)mv=true;const h=clamp(h0-dy,64,wh-90);dr.style.setProperty('--dh',h+'px');dr.classList.toggle('mini',h<120)},()=>{if(!mv){const h=h0>wh*.7?wh*.46:wh-90;dr.style.setProperty('--dh',h+'px');dr.classList.remove('mini')}ui.dh=parseFloat($('#drawer').style.getPropertyValue('--dh'))/wh;saveUI();if(ui.d==='fx')drawEq();if(ui.d==='inst')drawEnv()});
  });
  b.addEventListener('click',e=>{
    const t=curTrack(),x=e.target.closest('button');
    const sel=e.target.closest('[data-sel]');if(sel){S.selTrack=sel.dataset.sel;const c=clipOf(S.selClip);if(c&&c.trackId!==S.selTrack)S.selClip=null;renderTL();renderDrawer();renderTools();return}
    const pk=e.target.closest('[data-pick]');if(pk){const c=clipOf(pk.dataset.pick);S.selClip=c.id;S.selTrack=c.trackId;renderTL();renderMidi();return}
    const key=e.target.closest('.key');if(key){const c=clipOf(S.selClip);audition(c&&trackOf(c.trackId),+key.dataset.m);return}
    const st=e.target.closest('.st');if(st){const c=clipOf(st.closest('.seq').dataset.clip),tt=trackOf(c.trackId),r=+st.dataset.r,i=+st.dataset.i,v=c.steps[r][i],nv=v===0?.9:v>.7?.5:0;
      c.steps[r][i]=nv;st.classList.toggle('on',nv>0);st.style.setProperty('--v',nv);if(nv)audition(tt,r);renderTLsoon();save();return}
    if(e.target.id==='pgrid'&&clickOk()){const c=clipOf(S.selClip);if(!c||!c.notes)return;
      const r=e.target.getBoundingClientRect(),g=Math.min(.25,ui.noteLen),m=PHI-Math.floor((e.clientY-r.top)/PRH),s=Math.floor((e.clientX-r.left)/ui.pppb/g)*g;
      if(s>=c.loopLen||m<PLO||m>PHI)return;const n=N(m,s,Math.min(ui.noteLen,c.loopLen-s),ui.lastVel);c.notes.push(n);ui.pSel=n.id;audition(trackOf(c.trackId),m);renderMidi();renderTLsoon();save();return}
    if(!x)return;
    if(x.dataset.oct){ui.oct=clamp(ui.oct+ +x.dataset.oct,0,6);saveUI();renderInst();return}
    if(x.id==='aiTog'){ui.aiOpen=!ui.aiOpen;saveUI();renderInst();return}
    if(x.id==='aiX'){ui.aiOpen=false;saveUI();renderInst();return}
    if(x.id==='dExp'){const dr=$('#drawer'),wh=$('#work').clientHeight,cur=dr.getBoundingClientRect().height,h=cur>wh*.75?wh*.52:wh-90;dr.style.setProperty('--dh',h+'px');dr.classList.remove('mini');ui.dh=h/wh;saveUI();return}
    if(x.id==='openMg')return window.EFLabs.open('musicgen');
    if(x.id==='openLy'||x.id==='openLyLab')return window.EFLabs.open('lyrics');
    if(x.id==='openWh')return window.EFLabs.open('whisper');
    if(x.id==='asstGo')return asstRun();
    if(x.id==='asstStop'){mlm.cancel('llm');return}
    if(x.dataset.wave){t.synth.wave=x.dataset.wave;$$('[data-wave]').forEach(w=>w.classList.toggle('on',w===x));audition(t,(ui.oct+1)*12+12);save();return}
    if(x.id==='newPat'){const c=newClip(t,Math.floor(curPos()/4)*4,16,t.preset||'Pattern');S.clips.push(c);S.selClip=c.id;renderTL();renderInst();save();return}
    if(x.dataset.clr){const c=clipOf(x.dataset.clr);twoTap('clr',x,()=>{if(c.steps)c.steps=DRUMS.map(()=>Array(16).fill(0));else c.notes=[];renderDrawer();renderTL();save()});return}
    if(x.id==='openLib')return openSheet('library','Samples');
    if(x.id==='pClr'){const c=clipOf(S.selClip);twoTap('pclr',x,()=>{c.notes=[];ui.pSel=null;renderMidi();renderTL();save()});return}
    if(x.id==='pzi'||x.id==='pzo'){ui.pppb=clamp(ui.pppb*(x.id==='pzi'?1.25:.8),20,160);renderMidi();return}
    if(x.dataset.tg){t.fx[x.dataset.tg]=!t.fx[x.dataset.tg];applyT(t);renderFx();save();return}
    if(x.dataset.rm){const k=x.dataset.rm;t.fx.rack=t.fx.rack.filter(z=>z!==k);t.fx[k+'On']=false;applyT(t);renderFx();save();return}
    if(x.id==='addPlug')return openSheet('plugins');
    if(x.id==='openMix')return openSheet('mixer');
    if(x.dataset.sch){S.lyrics.scheme=x.dataset.sch;renderLyr();save();return}
    if(x.id==='addLine'){if(S.lyrics.lines.length<4){S.lyrics.lines.push('');ui.lineFocus=S.lyrics.lines.length-1;renderLyr();const i=$(`[data-l="${ui.lineFocus}"]`);i&&i.focus();save()}return}
    if(x.dataset.rml!=null){S.lyrics.lines.splice(+x.dataset.rml,1);if(!S.lyrics.lines.length)S.lyrics.lines=[''];renderLyr();save();return}
    if(x.id==='pinL'){const c=clipOf(S.selClip),ls=S.lyrics.lines.map(s=>s.trim()).filter(Boolean);if(!c)return;if(!ls.length){toast('Write a line first');return}c.lyrics=ls;renderTL();renderLyr();save();toast('Lyrics pinned to '+c.name);return}
    if(x.id==='unpinL'){const c=clipOf(S.selClip);delete c.lyrics;renderTL();renderLyr();save();return}
  });
  b.addEventListener('input',e=>{
    const t=curTrack(),el=e.target;
    if(sliderInput(e,t))return;
    if(el.id==='aiPrompt'){ui.aiPrompt=el.value;return}
    if(el.id==='aiBars'){ui.aiBars=+el.value;$('#aiBarsO').textContent=ui.aiBars+' bar'+(ui.aiBars>1?'s':'');return}
    if(el.id==='aiBusy'){ui.aiBusy=+el.value;$('#aiBusyO').textContent=ui.aiBusy+'/10';return}
    if(el.dataset.l!=null){S.lyrics.lines[+el.dataset.l]=el.value;el.nextElementSibling.firstElementChild.textContent=sylLine(el.value);save();return}
    if(el.id==='vibe'){S.lyrics.vibe=el.value;save();return}
    if(el.id==='pV'){const c=clipOf(S.selClip),n=c&&c.notes.find(x=>x.id===ui.pSel);if(!n)return;n.velocity=+el.value;ui.lastVel=n.velocity;$('#pVO').textContent=Math.round(n.velocity*100)+'%';const ne=$(`.note[data-n="${n.id}"]`);if(ne)ne.style.opacity=(.5+n.velocity*.5).toFixed(2);const vb=$(`.vb[data-n="${n.id}"]`);if(vb)vb.style.height=n.velocity*100+'%';save();return}
    if(el.id==='tr'){$('#trO').textContent=(el.value>0?'+':'')+el.value+' st';return}
  });
  b.addEventListener('change',e=>{
    const t=curTrack(),el=e.target;
    if(el.id==='preset'){t.preset=el.value;if(t.type==='synth')Object.assign(t.synth,SYN_PRESETS[el.value]);else Object.assign(t.kit,KIT_PRESETS[el.value]);renderInst();audition(t,t.type==='drums'?0:(ui.oct+1)*12+12);save();return}
    if(el.id==='pLen'){const c=clipOf(S.selClip);c.loopLen=+el.value;if(c.duration<c.loopLen)c.duration=c.loopLen;renderMidi();renderTL();save();return}
    if(el.id==='pNote'){ui.noteLen=+el.value;return}
    if(el.id==='tr'){const c=clipOf(S.selClip),d=+el.value;if(c&&d){c.notes.forEach(n=>n.pitch=clamp(n.pitch+d,PLO,PHI));toast(`Transposed ${d>0?'+':''}${d}`);renderMidi();renderTL();save()}return}
    if(el.id==='eqP'&&el.value){const[a,b2,c2,d,q,f2,g]=EQP[el.value];Object.assign(t.fx,{eqLow:a,eqLowF:b2,eqMid:c2,eqMidF:d,eqMidQ:q,eqHigh:f2,eqHighF:g});applyT(t);drawEq();save();return}
    if(el.dataset.dt!=null){t.fx.delayTime=+el.value;applyT(t);save();return}
  });
  b.addEventListener('focusin',e=>{if(e.target.dataset.l!=null)ui.lineFocus=+e.target.dataset.l});
  b.addEventListener('pointerdown',e=>{
    const t=curTrack();
    if(e.target.id==='eqc')return eqDown(e);
    const k=e.target.closest('.wk,.bk');
    if(k){e.preventDefault();const r=k.getBoundingClientRect(),v=clamp(.3+.7*(e.clientY-r.top)/r.height,.2,1),pitch=(ui.oct+1)*12+ +k.dataset.s;
      k.style.setProperty('--v',v);k.classList.add('dn');noteOn('p'+e.pointerId,t,pitch,v);
      const up=ev=>{if(ev.pointerId!==e.pointerId)return;removeEventListener('pointerup',up);removeEventListener('pointercancel',up);k.classList.remove('dn');noteOff('p'+e.pointerId)};
      addEventListener('pointerup',up);addEventListener('pointercancel',up);return}
    const pad=e.target.closest('.pad');
    if(pad){e.preventDefault();const r=pad.getBoundingClientRect(),v=clamp(.45+.55*(e.clientY-r.top)/r.height,.3,1);hit(t,+pad.dataset.pad,v);pad.classList.add('hit');setTimeout(()=>pad.classList.remove('hit'),140);return}
    const el=e.target.closest('.note');
    if(el){
      e.preventDefault();const c=clipOf(S.selClip),n=c.notes.find(x=>x.id===el.dataset.n),tt=trackOf(c.trackId);
      const was=ui.pSel===n.id,rz=e.target.classList.contains('rz'),o={...n},g=Math.min(.25,ui.noteLen);let moved=false;
      if(!was){ui.pSel=n.id;$$('.note.sel,.vb.sel').forEach(x=>x.classList.remove('sel'));el.classList.add('sel');audition(tt,n.pitch)}
      drag(e,(dx,dy)=>{
        if(!moved&&Math.hypot(dx,dy)<5)return;moved=true;
        if(rz){n.duration=clamp(Math.round((o.duration+dx/ui.pppb)/g)*g,g,c.loopLen-n.start);el.style.width=n.duration*ui.pppb-1+'px'}
        else{n.start=clamp(Math.round((o.start+dx/ui.pppb)/g)*g,0,c.loopLen-g);const p=clamp(o.pitch-Math.round(dy/PRH),PLO,PHI);if(p!==n.pitch){n.pitch=p;audition(tt,p)}el.style.left=n.start*ui.pppb+'px';el.style.top=(PHI-n.pitch)*PRH+'px'}
      },()=>{if(!moved&&was){c.notes=c.notes.filter(x=>x!==n);ui.pSel=null}renderMidi();renderTLsoon();save()});
      return;
    }
    const vl=e.target.closest('#vlane');
    if(vl){const c=clipOf(S.selClip);if(!c||!c.notes)return;e.preventDefault();const vin=vl.firstElementChild;let tg=null;
      const setV=ev=>{const r=vin.getBoundingClientRect(),x=ev.clientX-r.left,v=clamp(1-(ev.clientY-r.top)/r.height,.05,1);
        if(!tg){let best=14;for(const n of c.notes){const d=Math.abs(n.start*ui.pppb-x);if(n.start<c.loopLen&&d<best){best=d;tg=n}}}
        if(!tg)return;tg.velocity=v;ui.lastVel=v;const bb=vin.querySelector(`[data-n="${tg.id}"]`);if(bb)bb.style.height=v*100+'%';const ne=$(`.note[data-n="${tg.id}"]`);if(ne)ne.style.opacity=(.5+v*.5).toFixed(2)};
      setV(e);drag(e,(dx,dy,ev)=>setV(ev),()=>{if(tg){ui.pSel=tg.id;renderMidi();save()}})}
  });
  addEventListener('keydown',e=>{
    if(/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName))return;
    if(e.code==='Space'){e.preventDefault();initAudio();playing?pause():play();return}
    const t=curTrack();if(!t||e.repeat)return;
    if(t.type==='drums'){const i='qwer'.indexOf(e.key.toLowerCase());if(i>=0)hit(t,i,.9);return}
    if(t.type==='synth'){const i='awsedftgyhujk'.indexOf(e.key.toLowerCase());if(i>=0)noteOn('k'+e.key.toLowerCase(),t,(ui.oct+1)*12+i,.8)}
  });
  addEventListener('keyup',e=>noteOff('k'+e.key.toLowerCase()));
}
/* ================= bottom tools ================= */
function renderTools(){
  const t=curTrack(),c=clipOf(S.selClip);
  const L={mute:['mute','Mute'],solo:['solo','Solo'],splice:['splice','Splice'],quant:['quant','Quantize'],add:['plus','Add Track']};
  $$('#tools .tb').forEach(b=>{const k=b.dataset.t;b.innerHTML=ic(L[k][0])+L[k][1];
    b.classList.toggle('on',!!t&&((k==='mute'&&t.muted)||(k==='solo'&&t.soloed)));
    b.disabled=(k==='mute'||k==='solo')?!t:k==='splice'?!c:k==='quant'?!(c&&c.notes):false});
}
function initTools(){
  $('#tools').addEventListener('click',e=>{
    const b=e.target.closest('.tb');if(!b)return;const k=b.dataset.t,t=curTrack(),c=clipOf(S.selClip);
    if(k==='add')return openSheet('addtrack');
    if(k==='mute'&&t){t.muted=!t.muted;S.tracks.forEach(applyT);renderTL();renderTools();save();toast(t.name+(t.muted?' muted':' unmuted'));return}
    if(k==='solo'&&t){t.soloed=!t.soloed;S.tracks.forEach(applyT);renderTL();renderTools();save();toast(t.name+(t.soloed?' soloed':' unsoloed'));return}
    if(k==='splice'&&c){const p=snapB(curPos());if(splitClip(c,p)){renderTL();save();toast('Clip split at the playhead')}else toast('Move the playhead inside the selected clip to split it');return}
    if(k==='quant'&&c&&c.notes){let n=0;c.notes.forEach(x=>{const s=Math.round(x.start*4)/4,d=Math.max(.25,Math.round(x.duration*4)/4);if(s!==x.start||d!==x.duration)n++;x.start=Math.min(s,c.loopLen-.25);x.duration=d});renderTL();if(ui.d==='midi')renderMidi();save();toast(n?`Quantized ${n} note${n>1?'s':''} to 1/16`:'Already on the grid')}
  });
}

/* ================= sheets ================= */
function closeSheet(){$('#ov').className='ov';$('#sh').innerHTML='';ui.sheet=null}
function shHead(title,closable=true){return`<div class="shh"><h2>${title}</h2>${closable?`<button class="xb" data-close aria-label="Close">${ic('x')}</button>`:''}</div>`}
function thumbSVG(p){
  const end=Math.max(16,...p.clips.map(c=>c.start+c.duration)),n=p.tracks.length||1;let s='';
  p.clips.forEach(c=>{const i=p.tracks.findIndex(t=>t.id===c.trackId);if(i<0)return;const col=p.tracks[i].color;s+=`<rect x="${c.start/end*100+.4}" y="${i/n*40+2}" width="${Math.max(1,c.duration/end*100-.8)}" height="${40/n-3}" rx="1.5" fill="${col}" opacity=".85"/>`});
  return`<svg viewBox="0 0 100 42" preserveAspectRatio="none" aria-hidden="true">${s}</svg>`;
}
function miniNotes(notes,len,col){if(!notes.length)return'';const ps=notes.map(n=>n.pitch),lo=Math.min(...ps)-1,hi=Math.max(...ps)+1;return`<svg class="th" viewBox="0 0 ${len} 10" preserveAspectRatio="none" style="--c:${col}">${notes.map(n=>`<rect x="${n.start}" y="${((hi-n.pitch-.5)/(hi-lo)*10).toFixed(2)}" width="${Math.max(.1,n.duration-.05)}" height="${Math.max(.8,8/(hi-lo)).toFixed(2)}"/>`).join('')}</svg>`}
function miniSteps(st,col){let s='';st.forEach((row,r)=>row.forEach((v,i)=>{if(v)s+=`<rect x="${i}" y="${r*2.5+.3}" width=".7" height="2" opacity="${.4+v*.6}"/>`}));return`<svg class="th" viewBox="0 0 16 10" preserveAspectRatio="none" style="--c:${col}">${s}</svg>`}
function miniWave(B,col){if(!B)return`<svg class="th" viewBox="0 0 10 2" style="--c:${col}"></svg>`;const p=B.peaks,n=60,st=p.length/n;let d='M0 1';for(let i=0;i<n;i++)d+=`L${i} ${(1-.9*p[Math.floor(i*st)]).toFixed(2)}`;for(let i=n-1;i>=0;i--)d+=`L${i} ${(1+.9*p[Math.floor(i*st)]).toFixed(2)}`;return`<svg class="th" viewBox="0 0 ${n} 2" preserveAspectRatio="none" style="--c:${col}"><path d="${d}Z"/></svg>`}
function openSheet(kind,arg){
  ui.sheet=kind;const ov=$('#ov'),sh=$('#sh');ov.className='ov on'+(kind==='library'?' side':kind==='hub'?' full':'');
  const t=curTrack();let h='';
  if(kind==='project'){
    h=shHead('Project')+`<label class="hint">Title</label><input class="in" id="pTitle" value="${esc(S.title)}" maxlength="40" style="margin:4px 0 12px"><div class="big">
      <button id="pSave" style="--c:var(--mint)">${ic('save')}<span>Save now<small>Your work also saves automatically on this device</small></span></button>
      <button id="pWav" style="--c:var(--blue)">${ic('dl')}<span>Export WAV<small>Renders the whole song to a sound file</small></span></button>
      <button id="pHub" style="--c:var(--acc2)">${ic('folder')}<span>Projects hub<small>Switch songs, start new, open demos</small></span></button>
      <button id="pExp" style="--c:var(--solo)">${ic('dl')}<span>Export project file<small>A .json backup of this song (notes, patterns, settings — not audio)</small></span></button>
      <button id="pImp" style="--c:var(--amber)">${ic('folder')}<span>Import project file<small>Opens a .json project as a new project; it's checked before loading</small></span></button>
      <button id="pLabs" style="--c:var(--mint)">${ic('spark')}<span>AI Labs<small>MusicGen, lyrics and Whisper, running on this phone</small></span></button></div><div class="msg" id="pMsg"></div>`;
  }else if(kind==='settings'){
    h=shHead('Settings')+`<label class="sl"><span>Master</span><input type="range" id="sMaster" min="0" max="1" step="0.01" value="${S.master}"><output>${Math.round(S.master*100)}%</output></label>
     <label class="sl"><span>Snap</span><select id="sSnap">${[[4,'1 bar'],[1,'1/4 beat'],[.5,'1/8'],[.25,'1/16'],[0,'Off']].map(([v,l])=>`<option value="${v}"${S.snap===v?' selected':''}>${l}</option>`).join('')}</select><output></output></label>
     <div class="brow"><button id="sMetro" class="${S.metro?'tg on':''}">${ic('metro')} Metronome ${S.metro?'on':'off'}</button><button id="sTheme">${ic(ui.theme==='dark'?'sun':'moon')} ${ui.theme==='dark'?'Light':'Dark'} mode</button><button id="sMix">${ic('sliders')} Mixer</button><button id="sSec">Security &amp; privacy</button></div>
     <div class="card"><h3>Tips</h3><p class="hint">Double-tap a clip to edit it, or an empty lane to make one. Drag clip edges to trim, drag the ruler to scrub, pinch to zoom. Record captures what you play on the keys or pads into a new clip. On a keyboard: Space plays, A–K play notes, Q–R hit drums.</p></div>`;
  }else if(kind==='library'){
    const tab=arg||ui.libTab||'Samples';ui.libTab=tab;
    h=shHead('Library')+`<div class="ltabs">${['Samples','Plugins','MIDI','AI Presets'].map(x=>`<button class="chip${x===tab?' on':''}" data-lt="${x}">${x}</button>`).join('')}</div><label style="position:relative;display:block"><input class="in" id="lq" placeholder="Search ${tab.toLowerCase()}" value="${esc(ui.lq||'')}" style="padding-left:40px"><span style="position:absolute;left:12px;top:11px;color:var(--dim)">${ic('search')}</span></label><div class="lst" id="lst" style="overflow:auto;flex:1"></div>`;
  }else if(kind==='hub'){
    const ps=Object.values(store.list).sort((a,b)=>b.updated-a.updated);
    h=`<div style="max-width:900px;margin:0 auto"><div class="shh"><div class="logo">${$('.logo').innerHTML}</div><h2>EchoFlow</h2>${S?`<button class="xb" data-close aria-label="Close">${ic('x')}</button>`:''}</div>
     <button class="cta newp" id="hNew">${ic('plus')} Create new project</button>
     <h3 class="hubh">Your projects</h3><div class="pgrid2">${ps.map(p=>`<div class="pc" data-open="${p.id}" role="button" tabindex="0">${thumbSVG(p)}<b>${esc(p.title)}</b><small>${new Date(p.updated).toLocaleDateString(undefined,{month:'short',day:'numeric'})} · ${p.bpm} BPM${p.id===S?.id?' · open':''}</small><button class="x" data-delp="${p.id}" aria-label="Delete ${esc(p.title)}">${ic('trash','style="width:16px;height:16px"')}</button></div>`).join('')||'<p class="hint">No projects yet.</p>'}</div>
     ${Object.keys(store.trash||{}).length?`<h3 class="hubh">Recently deleted</h3><div class="lst">${Object.values(store.trash).sort((a,b)=>b.at-a.at).map(t=>`<div class="li" style="grid-template-columns:minmax(0,1fr) auto auto"><div><b>${esc(t.p.title)}</b><small>Deleted ${new Date(t.at).toLocaleDateString(undefined,{month:'short',day:'numeric'})} · ${t.p.bpm} BPM</small></div><button data-restp="${t.p.id}" style="width:auto;padding:0 12px">Restore</button><button data-purge="${t.p.id}" style="width:auto;padding:0 12px;color:var(--rec)">Delete forever</button></div>`).join('')}</div>`:''}
     <h3 class="hubh">Explore demo projects</h3><div class="pgrid2">${DEMOS.map((d,i)=>`<div class="pc" data-demo="${i}" role="button" tabindex="0">${thumbSVG(d.make())}<b>${d.title}</b><small>${d.sub}</small></div>`).join('')}</div></div>`;
  }else if(kind==='track'){
    h=shHead('Track options')+`<input class="in" id="tName" value="${esc(t.name)}" maxlength="28" aria-label="Track name"><div class="sw" style="margin:12px 0">${PALETTE.map(c=>`<button data-col="${c}" class="${t.color===c?'on':''}" style="--c:${c}" aria-label="Color"></button>`).join('')}</div>
      ${sliders('mix',t,SPEC.mix)}<p class="hint">${t.type==='audio'?'Audio track':t.type==='drums'?'Drum track · '+esc(t.preset):'MIDI synth track · '+esc(t.preset)}</p>
      <div class="brow"><button id="tSound">${ic('keys')} Instrument</button><button id="tFx">${ic('plug')} Effects</button><button id="tDup">${ic('copy')} Duplicate</button><button id="tDel" style="color:var(--rec)">${ic('trash')} Delete</button></div>`;
  }else if(kind==='addtrack'){
    h=shHead('Add track')+`<div class="big">
      <button data-nt="audio" style="--c:${C.purple}">${ic('wave')}<span>Audio Lead / Mic<small>Loops from the Library or your own sound files</small></span></button>
      <button data-nt="drums" style="--c:${C.amber}">${ic('pads')}<span>Drum / Beats<small>Pads and a step sequencer</small></span></button>
      <button data-nt="synth" style="--c:${C.mint}">${ic('synth')}<span>MIDI / Synth<small>Piano, bass, pads and leads with a piano roll</small></span></button></div>`;
  }else if(kind==='plugins'){
    const r=t.fx.rack||[];
    h=shHead('Add plugin to '+esc(t.name))+`<div class="big">${[['dist','Distortion','Warm drive to full crunch',C.coral],['delay','Stereo delay','Ping-pong echoes synced to tempo',C.blue],['rev','Reverb','Room to hall-sized space',C.teal]].map(([k,n,d,c])=>`<button data-plug="${k}" style="--c:${c}"${r.includes(k)?' disabled':''}>${ic('plug')}<span>${n}${r.includes(k)?' · added':''}<small>${d}</small></span></button>`).join('')}</div>`;
  }else if(kind==='mixer'){
    h=shHead('Mixer')+`<div class="mix" id="mix">${S.tracks.map(x=>`<div class="strip" data-t="${x.id}" style="--c:${x.color}"><div class="sn">${esc(x.name)}</div><div class="knob" role="slider" tabindex="0" aria-label="${esc(x.name)} pan"><i style="transform:rotate(${x.pan*135}deg)"></i></div><div class="pv">${fmtP(x.pan,'pan')}</div><div class="fz"><canvas class="mtr" width="9" height="200"></canvas><input type="range" class="fad" min="0" max="1" step="0.005" value="${x.volume}" aria-label="${esc(x.name)} volume"></div><div class="db">${dbTxt(x.volume)}</div><div class="hr"><button class="pl m${x.muted?' on':''}" data-a="mute">M</button><button class="pl s${x.soloed?' on':''}" data-a="solo">S</button></div></div>`).join('')}
      <div class="strip" data-t="master" style="--c:var(--acc2)"><div class="sn">Master</div><div class="pv" style="height:44px;display:grid;place-items:center">Limiter</div><div class="pv">&nbsp;</div><div class="fz"><canvas class="mtr" width="9" height="200"></canvas><input type="range" class="fad" min="0" max="1" step="0.005" value="${S.master}" aria-label="Master volume"></div><div class="db">${(20*Math.log10(Math.max(S.master,1e-5))).toFixed(1)} dB</div></div></div>`;
  }
  sh.innerHTML=h;
  if(kind==='library')renderLib();
}
const dbTxt=v=>{const g=gainOf(v);return g<1e-4?'−∞ dB':(20*Math.log10(g)).toFixed(1)+' dB'};
async function renderLib(){
  const tab=ui.libTab,q=(ui.lq||'').toLowerCase(),el=$('#lst');if(!el)return;
  const m=x=>!q||x.toLowerCase().includes(q);let h='';
  if(tab==='Samples'){
    SAMPLES.filter(s=>m(s.name+s.cat)).forEach(s=>{const B=buffers[s.id+'@'+S.bpm];h+=`<div class="li" style="--c:${s.color}">${miniWave(B,s.color)}<div><b>${s.name}</b><small>${s.cat} · ${s.bars} bar${s.bars>1?'s':''} · ${S.bpm} BPM</small></div><button data-pv="${s.id}" aria-label="Preview">${ic('play')}</button><button class="add" data-add="${s.id}" aria-label="Add to track">${ic('plus')}</button></div>`});
    h+=`<label class="btn" for="file" style="margin-top:4px">${ic('dl','style="transform:rotate(180deg)"')} Import your own audio file</label>`;
  }else if(tab==='MIDI'){
    LIB_MIDI.forEach((x,i)=>{if(!m(x.name))return;const col=x.type==='drums'?C.amber:C.mint;h+=`<div class="li" style="--c:${col}">${x.type==='drums'?miniSteps(PATS[x.steps],col):miniNotes(x.notes(),x.bars*4,col)}<div><b>${x.name}</b><small>${x.type==='drums'?'Drums':'MIDI'} · ${x.preset} · ${x.bars} bar${x.bars>1?'s':''}</small></div><button data-pvm="${i}" aria-label="Preview">${ic('play')}</button><button class="add" data-addm="${i}" aria-label="Add">${ic('plus')}</button></div>`});
  }else if(tab==='Plugins'){
    [['eq','Parametric EQ','On every track',C.purple],['dist','Distortion','Drive and crunch',C.coral],['delay','Stereo delay','Tempo-synced echoes',C.blue],['rev','Reverb','Space and depth',C.teal]].filter(x=>m(x[1])).forEach(([k,n,d,c])=>h+=`<div class="li" style="--c:${c}"><svg class="th" viewBox="0 0 24 24" style="padding:8px;stroke:${c};fill:none;stroke-width:1.5">${ICON.plug}</svg><div><b>${n}</b><small>${d}</small></div><span></span><button class="add" data-plugl="${k}" aria-label="Add ${n} to selected track">${ic('plus')}</button></div>`);
  }else{
    STYLES.forEach((s,i)=>{if(!m(s.name+s.prompt))return;h+=`<div class="li" style="--c:${s.type==='drums'?C.amber:C.mint}"><svg class="th" viewBox="0 0 24 24" style="padding:8px;stroke:var(--acc2);fill:none;stroke-width:1.5">${ICON.spark}</svg><div><b>${s.name}</b><small>${esc(s.prompt)}</small></div><span></span><button class="add" data-aip="${i}" aria-label="Use preset">${ic('right')}</button></div>`});
  }
  el.innerHTML=h||'<p class="hint">Nothing matches.</p>';
  if(tab==='Samples'&&SAMPLES.some(s=>!buffers[s.id+'@'+S.bpm])){for(const s of SAMPLES)await renderSample(s,S.bpm);if(ui.sheet==='library'&&ui.libTab==='Samples')renderLib()}
}
let pvSrc=null;
function stopPv(){if(pvSrc){try{pvSrc.stop()}catch(e){}pvSrc=null}}
function initSheets(){
  const ov=$('#ov'),sh=$('#sh');
  ov.addEventListener('click',e=>{if(e.target===ov&&ui.sheet!=='hub')closeSheet()});
  sh.addEventListener('click',async e=>{
    const x=e.target.closest('button,[data-open],[data-demo]');if(!x)return;const t=curTrack();
    if(x.hasAttribute('data-close')){stopPv();return closeSheet()}
    if(x.id==='pSave'){saveNow();toast('Saved');return}
    if(x.id==='pHub')return openSheet('hub');
    if(x.id==='pLabs'){closeSheet();return window.EFLabs.open('musicgen')}
    if(x.id==='pWav')return exportWav();
    if(x.id==='pExp'){const url=URL.createObjectURL(new Blob([JSON.stringify({app:'EchoFlow',version:1,project:S})],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=(S.title||'EchoFlow').replace(/[^\w \-]/g,'').trim()+'.echoflow.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),8000);audit('export.project',{title:S.title});toast('Project file saved to Downloads');return}
    if(x.id==='pImp'){const inp=document.createElement('input');inp.type='file';inp.accept='.json,application/json';inp.onchange=async()=>{const f=inp.files[0];if(!f)return;
      if(f.size>5*1048576){toast('That file is too large to be an EchoFlow project');return}
      try{const j=JSON.parse(await f.text()),p=normalize(j&&j.project?j.project:j);if(!p)throw 0;p.id=uid();p.title=safeText(p.title,52)+' (imported)';loadProject(p,true);closeSheet();audit('import.project',{tracks:p.tracks.length,clips:p.clips.length});toast('Imported as a new project')}
      catch(er){toast('That file isn’t a valid EchoFlow project')}};inp.click();return}
    if(x.id==='sMetro'){S.metro=!S.metro;renderTransport();openSheet('settings');save();return}
    if(x.id==='sTheme'){$('#bTheme').click();openSheet('settings');return}
    if(x.id==='sMix'||x.id==='openMix')return openSheet('mixer');
    if(x.id==='sSec'){closeSheet();return openSecurityPanel(spawn)}
    if(x.dataset.lt){ui.libTab=x.dataset.lt;stopPv();return openSheet('library',x.dataset.lt)}
    if(x.dataset.pv){initAudio();stopPv();const s=SAMPLES.find(z=>z.id===x.dataset.pv),B=await renderSample(s,S.bpm);const src=ctx.createBufferSource();src.buffer=B.buf;src.connect(master);src.start();pvSrc=src;return}
    if(x.dataset.add){const s=SAMPLES.find(z=>z.id===x.dataset.add),tt=targetTrack('audio'),c=genClip(tt,s,Math.floor(curPos()/4)*4,S.bpm);S.clips.push(c);S.selClip=c.id;S.selTrack=tt.id;if(RT&&!RT.nodes[tt.id])buildGraph(RT,tt);await renderSample(s,S.bpm);renderAll();save();toast(`${s.name} added to ${tt.name}`);return}
    if(x.dataset.pvm!=null){const it=LIB_MIDI[+x.dataset.pvm];initAudio();const pt=pvTrack(it);const spb=60/S.bpm,now=ctx.currentTime+.05;
      if(it.type==='drums')PATS[it.steps].forEach((row,r)=>row.forEach((v,i)=>{if(v)drum(RT,pt,r,now+i/4*spb,v)}));else it.notes().forEach(n=>synthVoice(RT,pt,n.pitch,now+n.start*spb,n.duration*spb,n.velocity));return}
    if(x.dataset.addm!=null){const it=LIB_MIDI[+x.dataset.addm],tt=targetTrack(it.type,it.preset),c=newClip(tt,Math.floor(curPos()/4)*4,Math.max(it.bars*4,it.type==='drums'?8:4),it.name);
      if(it.type==='drums')c.steps=JSON.parse(JSON.stringify(PATS[it.steps]));else{c.loopLen=it.bars*4;c.notes=it.notes()}
      S.clips.push(c);S.selClip=c.id;S.selTrack=tt.id;renderAll();save();toast(`${it.name} added to ${tt.name}`);return}
    if(x.dataset.plugl){if(x.dataset.plugl==='eq'){closeSheet();setDrawer('fx');return}addPlugin(t,x.dataset.plugl);closeSheet();setDrawer('fx');return}
    if(x.dataset.plug){addPlugin(t,x.dataset.plug);closeSheet();renderFx();return}
    if(x.dataset.aip!=null){closeSheet();window.EFLabs.open('musicgen',{prompt:STYLES[+x.dataset.aip].prompt});return}
    if(x.dataset.nt){const ty=x.dataset.nt,cnt=S.tracks.filter(z=>z.type===ty).length+1,nm={audio:'Audio',drums:'Drums',synth:'Synth'}[ty]+' '+cnt;const tt=newTrack(ty,nm,cnt>1?PALETTE[(S.tracks.length+3)%PALETTE.length]:null);S.tracks.push(tt);if(RT)buildGraph(RT,tt);S.selTrack=tt.id;closeSheet();renderAll();save();toast(nm+' added');return}
    if(x.dataset.col){t.color=x.dataset.col;$$('.sw button').forEach(b=>b.classList.toggle('on',b===x));renderTL();save();return}
    if(x.id==='tSound'){closeSheet();setDrawer('inst');return}
    if(x.id==='tFx'){closeSheet();setDrawer('fx');return}
    if(x.id==='tDup'){const n=JSON.parse(JSON.stringify(t));n.id=uid();n.name=t.name+' copy';S.tracks.splice(S.tracks.indexOf(t)+1,0,n);S.clips.filter(c=>c.trackId===t.id).forEach(c=>{const cc=cloneClip(c);cc.trackId=n.id;S.clips.push(cc)});if(RT)buildGraph(RT,n);S.selTrack=n.id;closeSheet();renderAll();save();return}
    if(x.id==='tDel'){twoTap('tdel',x,()=>{S.clips=S.clips.filter(c=>c.trackId!==t.id);S.tracks=S.tracks.filter(z=>z!==t);dropGraph(t.id);if(S.selClip&&!clipOf(S.selClip))S.selClip=null;S.selTrack=S.tracks[0]?S.tracks[0].id:null;closeSheet();renderAll();save();toast('Track deleted (Undo brings it back)');audit('track.delete',{type:t.type})});return}
    if(x.dataset.delp){e.stopPropagation();const id=x.dataset.delp,p=store.list[id];if(!p)return;
      store.trash[id]={p,at:Date.now()};delete store.list[id];audit('project.trash',{title:p.title});
      if(S&&S.id===id){const rest=Object.values(store.list);loadProject(rest[0]||DEMOS[0].make(),true)}else{try{localStorage.setItem(STORE,JSON.stringify(store))}catch(er){}}
      toast('Moved to Recently deleted — you can restore it');openSheet('hub');return}
    if(x.dataset.restp){const t=store.trash[x.dataset.restp];if(!t)return;store.list[t.p.id]=t.p;delete store.trash[t.p.id];audit('project.restore',{title:t.p.title});try{localStorage.setItem(STORE,JSON.stringify(store))}catch(er){}toast('Restored');openSheet('hub');return}
    if(x.dataset.purge){const t=store.trash[x.dataset.purge];if(!t)return;
      const ok=await authorize({title:'Permanently delete project?',what:'This removes the project from this phone for good.',resources:[t.p.title+' · '+t.p.bpm+' BPM · '+t.p.tracks.length+' tracks'],consequences:'Imported audio used only by this project stays in storage until you delete it elsewhere.',irreversible:true});
      if(!ok)return;delete store.trash[t.p.id];audit('project.purge',{title:t.p.title});try{localStorage.setItem(STORE,JSON.stringify(store))}catch(er){}openSheet('hub');return}
    if(x.id==='hNew'){loadProject(emptyProject(),true);closeSheet();toast('New project');return}
    if(x.dataset.open){const p=store.list[x.dataset.open];if(p){loadProject(normalize(p));closeSheet()}return}
    if(x.dataset.demo!=null){const p=DEMOS[+x.dataset.demo].make();loadProject(p,true);closeSheet();toast(p.title+' opened as a new project');return}
    if(x.dataset.a){const st=x.closest('.strip'),tt=trackOf(st.dataset.t);if(x.dataset.a==='mute')tt.muted=!tt.muted;else tt.soloed=!tt.soloed;S.tracks.forEach(applyT);x.classList.toggle('on');renderTL();renderTools();save();return}
  });
  sh.addEventListener('input',e=>{
    const el=e.target,t=curTrack();
    if(el.id==='pTitle'){S.title=el.value||'Untitled song';renderTop();save();return}
    if(el.id==='sMaster'){setMaster(+el.value);el.nextElementSibling.textContent=Math.round(S.master*100)+'%';return}
    if(el.id==='lq'){ui.lq=el.value;renderLib();return}
    if(el.id==='tName'){t.name=el.value||'Track';renderTL();save();return}
    if(sliderInput(e,t))return;
    if(el.classList.contains('fad')){const st=el.closest('.strip'),v=+el.value;if(st.dataset.t==='master'){setMaster(v);st.querySelector('.db').textContent=(20*Math.log10(Math.max(v,1e-5))).toFixed(1)+' dB';return}const tt=trackOf(st.dataset.t);tt.volume=v;applyT(tt);st.querySelector('.db').textContent=dbTxt(v);renderTLsoon();save()}
  });
  sh.addEventListener('change',e=>{if(e.target.id==='sSnap'){S.snap=+e.target.value;save()}});
  let lastKnob=0;
  sh.addEventListener('pointerdown',e=>{
    const k=e.target.closest('.knob');if(!k)return;e.preventDefault();
    const st=k.closest('.strip'),t=trackOf(st.dataset.t),o=t.pan,now=performance.now();
    const set=p=>{t.pan=Math.abs(p)<.04?0:Math.round(p*100)/100;k.firstElementChild.style.transform=`rotate(${t.pan*135}deg)`;st.querySelector('.pv').textContent=fmtP(t.pan,'pan');applyT(t)};
    if(now-lastKnob<350){set(0);save();lastKnob=0;return}lastKnob=now;drag(e,(dx,dy)=>set(clamp(o-dy/120+dx/240,-1,1)),save);
  });
  sh.addEventListener('keydown',e=>{if(e.key==='Enter'){const p=e.target.closest('[data-open],[data-demo]');if(p)p.click()}});
  addEventListener('keydown',e=>{if(e.key==='Escape'&&ui.sheet&&ui.sheet!=='hub')closeSheet()});
}
function addPlugin(t,k){t.fx.rack=[...new Set([...(t.fx.rack||[]),k])];t.fx[k+'On']=true;applyT(t);save();toast('Added to '+t.name)}
function pvTrack(it){const id='__pv_'+it.type+'_'+it.preset;let t=RT.nodes[id]&&pvTrack[id];if(!t){t=newTrack(it.type,'pv',null,it.preset);t.id=id;t.volume=.8;pvTrack[id]=t;buildGraph(RT,t)}return t}
function setMaster(v){S.master=v;if(master)master.gain.setTargetAtTime(v,ctx.currentTime,.015);save()}

/* ================= WAV export ================= */
async function exportWav(){
  const msg=$('#pMsg');const say=m=>{if(msg)msg.textContent=m};
  const end=Math.max(4,...S.clips.map(c=>c.start+c.duration));const spb=60/S.bpm,sr=44100,len=Math.ceil((end*spb+2)*sr);
  if(len>sr*600){say('Song is over 10 minutes — too long to export here.');return}
  say('Rendering…');await ensureBuffers();
  const oc=new OfflineAudioContext(2,len,sr),m=oc.createGain(),lim=oc.createDynamicsCompressor();m.gain.value=S.master;
  lim.threshold.value=-3;lim.knee.value=0;lim.ratio.value=20;lim.attack.value=.002;lim.release.value=.12;m.connect(lim);lim.connect(oc.destination);
  const E=mkEngine(oc,m);S.tracks.forEach(t=>buildGraph(E,t));
  scheduleArr(E,0,end,ab=>ab*spb,true);
  const buf=await oc.startRendering();
  const n=buf.length,ch=[buf.getChannelData(0),buf.getChannelData(1)],ab=new ArrayBuffer(44+n*4),v=new DataView(ab);
  const ws=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i))};
  ws(0,'RIFF');v.setUint32(4,36+n*4,true);ws(8,'WAVE');ws(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,2,true);v.setUint32(24,sr,true);v.setUint32(28,sr*4,true);v.setUint16(32,4,true);v.setUint16(34,16,true);ws(36,'data');v.setUint32(40,n*4,true);
  let o=44;for(let i=0;i<n;i++)for(let c=0;c<2;c++){const s=clamp(ch[c][i],-1,1);v.setInt16(o,s<0?s*32768:s*32767,true);o+=2}
  const url=URL.createObjectURL(new Blob([ab],{type:'audio/wav'})),a=document.createElement('a');
  a.href=url;a.download=(S.title||'EchoFlow').replace(/[^\w \-]/g,'').trim()+'.wav';document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),8000);say('Exported — check your Downloads.');audit('export.wav',{seconds:Math.round(n/sr)})
}

/* ================= frame loop & meters ================= */
const fbuf=new Float32Array(2048),lv={};
function level(an,key){const n=an.fftSize,b=fbuf.subarray(0,n);an.getFloatTimeDomainData(b);let pk=0;for(let i=0;i<n;i++){const v=b[i]<0?-b[i]:b[i];if(v>pk)pk=v}const f=clamp((20*Math.log10(pk+1e-9)+60)/63,0,1);return lv[key]=Math.max(f,(lv[key]||0)-.012)}
function meterV(cv,v){const g=cv.getContext('2d'),W=cv.width,H=cv.height;g.fillStyle='#0F111A';g.fillRect(0,0,W,H);const gr=g.createLinearGradient(0,H,0,0);gr.addColorStop(0,'#18E4A8');gr.addColorStop(.78,'#FACC15');gr.addColorStop(1,'#FF4D4D');g.fillStyle=gr;g.fillRect(0,H*(1-v),W,H*v)}
let lastStep=-1;
function frame(){
  requestAnimationFrame(frame);if(!S)return;
  const pos=curPos(),tm=$('#time'),txt=`${Math.floor(pos/4)+1}.${Math.floor(pos%4)+1}.${Math.floor((pos%1)*4)+1}`;
  if(tm.textContent!==txt)tm.textContent=txt;
  const ph=$('#ph'),phh=$('#phh');
  if(ph){ph.style.transform=`translateX(${HEADW+pos*ui.ppb}px)`;phh.style.transform=`translateX(${pos*ui.ppb}px)`;
    if(playing&&!ui.dragging&&ui.scrub==null){const tl=$('#tl'),x=HEADW+pos*ui.ppb;if(x>tl.scrollLeft+tl.clientWidth-30||x<tl.scrollLeft+HEADW)tl.scrollLeft=x-HEADW-20}}
  const c=clipOf(S.selClip);
  if(ui.d==='midi'){const p=$('#pph');if(p){if(playing&&c&&c.notes&&pos>=c.start&&pos<c.start+c.duration){p.style.display='block';p.style.transform=`translateX(${((pos-c.start)%c.loopLen)*ui.pppb}px)`}else p.style.display='none'}}
  {const seq=$('.seq');let st=-1;if(seq&&playing){const sc=clipOf(seq.dataset.clip);if(sc&&pos>=sc.start&&pos<sc.start+sc.duration)st=Math.floor(((pos-sc.start)%4)*4)}
    if(st!==lastStep){$$('.st.cur').forEach(e=>e.classList.remove('cur'));if(st>=0)$$(`.st[data-i="${st}"]`).forEach(e=>e.classList.add('cur'));lastStep=st}}
  if(ctx){$('#mline').style.width=level(mAn,'m')*100+'%';
    if(ui.sheet==='mixer')$$('.strip').forEach(s=>{const id=s.dataset.t,an=id==='master'?mAn:RT.nodes[id]&&RT.nodes[id].an;if(an)meterV(s.querySelector('.mtr'),level(an,id))})}
}

/* ================= bridge for the AI Labs ================= */
window.EF={
  ctx(){initAudio();return ctx},
  pause(){pause()},
  bpm:()=>S.bpm,key:()=>S.key,toast,
  getLyrics:()=>S.lyrics,
  setLyrics(lines,scheme,vibe){S.lyrics.lines=(lines&&lines.length?lines:['']).slice(0,4);if(scheme)S.lyrics.scheme=scheme;if(vibe!=null)S.lyrics.vibe=vibe;save();if(ui.d==='lyr')renderLyr()},
  pinLyrics(lines){S.lyrics.lines=lines.slice(0,4);const c=clipOf(S.selClip);if(c){c.lyrics=lines.slice(0,4);renderTL()}save();return!!c},
  addAudio({buffer,name,markers,lyrics,target}){
    initAudio();const key='lab-'+uid();buffers[key]={buf:buffer,peaks:peaksOf(buffer)};db.putAudio(key,buffer).catch(()=>{});
    let t=curTrack();
    if(target!=='selected'||!t||t.type!=='audio'){t=newTrack('audio',(name||'Lab take').slice(0,24),S.tracks.some(x=>x.type==='audio')?PALETTE[S.tracks.length%PALETTE.length]:null);S.tracks.push(t);buildGraph(RT,t)}
    const at=Math.floor(curPos()/4)*4,c=newClip(t,at,buffer.duration*S.bpm/60,(name||'Lab take').slice(0,40));
    c.bufKey=key;c.lenSec=buffer.duration;if(markers&&markers.length)c.markers=markers;if(lyrics&&lyrics.length)c.lyrics=lyrics.slice(0,4);
    S.clips.push(c);S.selClip=c.id;S.selTrack=t.id;renderAll();save();
    return{track:t.name,bar:Math.floor(at/4)+1};
  }
};

/* ================= boot ================= */
function renderAll(){renderTop();renderTL();renderDrawer();renderTools()}
function loadProject(p,fresh){
  pause();stopPv();if(RT)Object.keys(RT.nodes).forEach(id=>{if(!id.startsWith('__'))dropGraph(id)});
  S=normalize(p);if(fresh)S.updated=Date.now();
  syncGraphs();hist=[JSON.stringify(S)];hi=0;ui.pSel=null;ui.pClip=null;
  saveNow();renderAll();ensureBuffers();
}
function start(d){
  loadStore();
  document.body.classList.toggle('light',ui.theme==='light');
  let p=d&&normalize(d.project);
  if(!p&&store.current&&store.list[store.current])p=normalize(store.list[store.current]);
  const first=!p&&!Object.keys(store.list).length;
  if(!p){const any=Object.values(store.list).sort((a,b)=>b.updated-a.updated)[0];p=any?normalize(any):DEMOS[0].make()}
  S=p;
  initTop();initTL();initDrawer();initTools();initSheets();
  if(ui.dh){requestAnimationFrame(()=>{const wh=$('#work').clientHeight;if(wh)$('#drawer').style.setProperty('--dh',clamp(ui.dh*wh,64,wh-90)+'px')})}
  hist=[JSON.stringify(S)];hi=0;saveNow();
  setDrawer(ui.d||'inst');renderAll();ensureBuffers();
  addEventListener('pointerdown',()=>{if(S)initAudio()},{once:true});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&ctx&&ctx.state!=='running')ctx.resume()});
  addEventListener('resize',()=>{if(ui.d==='fx')drawEq();if(ui.d==='inst')drawEnv()});
  requestAnimationFrame(frame);
  if(first)toast('Welcome! This demo song is yours to change — press play');
  caps().then(c=>{$('#aiTxt').textContent='AI Labs · '+(c.webgpu?'WebGPU':'CPU')});
}
start({});
audit('app.start',{offline:secSettings.offline});
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
}
