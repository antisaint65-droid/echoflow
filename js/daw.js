// EchoFlow DAW (timeline, editors, mixer, projects). Loaded as a same-origin module: no inline scripts.
import {db} from './db.js';
import {caps,llmRun,spawn,mlm} from './models.js';
import {audit,authorize,openSecurityPanel,safeText,safeColor,safeId,settings as secSettings} from './security.js';
import {VOICES,VOICE_CATS,MAX_PIECES,LEGACY,piece,defaultPieces,cleanPieces,pieceName,freeSpot,playVoice} from './drums.js';
import {PLUG,createFx,createInst,cleanParams,defaultsOf,presetParams,PACKAGES,TARGETS,VIBES,findSounds,EQ_BANDS,FX_CATS} from './plugins.js';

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
const BLACK=[1,3,6,8,10];
const C={purple:'#9747FF',amber:'#FF5555',mint:'#B3FF00',blue:'#F1B732',coral:'#FF8A3D',teal:'#1FC77E',yellow:'#4FB3F6',pink:'#E356E3'};
const OLDCOL={'#a74fff':C.purple,'#f4a236':C.amber,'#18e4a8':C.mint,'#4b8bff':C.blue,'#ff6b6b':C.coral,'#2dd4bf':C.teal,'#facc15':C.yellow,'#f472b6':C.pink,'#8b5cf6':C.blue,'#8b7cf6':C.blue,
 '#f59e0b':C.purple,'#ff6b35':C.amber,'#3b82f6':C.mint,'#5ac8fa':C.blue,'#e0457b':C.coral,'#26c6da':C.teal,'#eab308':C.yellow,'#a78bfa':C.pink,'#10b981':C.amber,
 '#8c6f47':C.purple,'#397d6f':C.amber,'#3e6b89':C.mint,'#62538c':C.blue,'#8a4f48':C.coral,'#3f7a86':C.teal,'#8c7a47':C.yellow,'#6e5577':C.pink,'#d9a96c':C.purple};
const recol=c=>OLDCOL[String(c||'').toLowerCase()]||c;
const TYPE_COLOR={audio:C.purple,drums:C.amber,synth:C.mint};
const PALETTE=Object.values(C);
const ROWH=52,HEADW=104,PLO=24,PHI=96,PRH=20;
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
 power:'<path d="M12 3v8"/><path d="M6.3 7.5a8 8 0 1 0 11.4 0"/>',up:'<path d="M6 15l6-6 6 6"/>',down:'<path d="M6 9l6 6 6-6"/>',
 box:'<path d="M3 7l9-4 9 4-9 4z"/><path d="M3 7v10l9 4 9-4V7"/><path d="M12 11v10"/>',
 focus:'<circle cx="12" cy="12" r="3"/><path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3"/>',
 mark:'<path d="M5 4v16M19 4v16"/><path d="M9 9l-3 3 3 3M15 9l3 3-3 3"/>',shrink:'<path d="M9 4v5H4M15 4v5h5M20 15h-5v5M4 15h5v5"/>',
 pen:'<path d="M15 4l5 5L9 20H4v-5z"/><path d="M13 6l5 5"/>',check:'<path d="M5 12.5l4.5 4.5L19 7"/>',paste:'<rect x="6" y="5" width="12" height="16" rx="2"/><path d="M9 5V3h6v2M9 12h6M9 16h4"/>',
 lock:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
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
const KITMAP={'Hip-Hop Kit':'Boom bap','808 Club':'808','Lo-Fi Kit':'Lo-Fi dusty','House Kit':'909 house'};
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
  const t={id:uid(),name,type,color:color||TYPE_COLOR[type],volume:.8,pan:0,muted:false,soloed:false,preset:preset||(type==='drums'?'Hip-Hop Kit':type==='synth'?'Grand Piano':''),synth:{...SYNTH},kit:{...KIT},fx:{...FX,rack:[]},chain:[]};
  if(type==='synth')Object.assign(t.synth,SYN_PRESETS[t.preset]||{});
  if(type==='drums'){t.drums=defaultPieces();Object.assign(t.kit,KIT_PRESETS[t.preset]||{});t.inst={id:'beatlab',p:presetParams('beatlab',KITMAP[t.preset]||'Boom bap')||defaultsOf('beatlab')}}
  return t;
}
function newClip(t,start,dur,name){
  const c={id:uid(),trackId:t.id,start,duration:dur,name:name||t.preset||t.name,loopLen:t.type==='drums'?4:Math.min(dur,16),offset:0};
  if(t.type==='synth')c.notes=[];
  if(t.type==='drums')c.steps=t.drums.map(()=>Array(16).fill(0));
  return c;
}
/* Drum patterns: one row per piece of the track's kit, 16 steps to the bar, 1, 2 or 4 bars long. */
const stepLen=c=>c.steps[0]?c.steps[0].length:16;
const fitSteps=(steps,rows,len)=>Array.from({length:rows},(_,r)=>Array.from({length:len},(_,i)=>num(Array.isArray(steps)&&Array.isArray(steps[r])?steps[r][i]:0,0,1,0)));
function addPiece(t,p){if(t.drums.length>=MAX_PIECES)return-1;t.drums.push(p);S.clips.forEach(c=>{if(c.trackId===t.id)c.steps.push(Array(stepLen(c)).fill(0))});return t.drums.length-1}
function removePiece(t,i){if(t.drums.length<2)return false;t.drums.splice(i,1);S.clips.forEach(c=>{if(c.trackId===t.id)c.steps.splice(i,1)});return true}
// Move a pattern written for one kit onto another by matching the drums, adding any the kit is missing.
function mapSteps(steps,from,t){
  const len=steps[0].length,to=[],used=new Set();
  steps.forEach((row,r)=>{if(!row.some(v=>v>0))return;const v=from[r]||'kick';let i=t.drums.findIndex((p,k)=>p.v===v&&!used.has(k));if(i<0){const[x,y]=freeSpot(t.drums);i=addPiece(t,piece(v,x,y))}if(i>=0){used.add(i);to[i]=row}});
  return fitSteps(to,t.drums.length,len);
}
function genClip(t,s,start,bpm){const c=newClip(t,start,s.bars*4,s.name);c.gen=s.id;c.genBpm=bpm;c.lenSec=s.bars*4*60/bpm;c.bufKey=s.id+'@'+bpm;return c}
function base(title,bpm,key){return{id:uid(),title,bpm,key,loop:true,loopStart:0,loopEnd:16,snap:1,master:.8,metro:false,pos:0,tracks:[],clips:[],selTrack:null,selClip:null,lyrics:{lines:[''],scheme:'AABB',vibe:''},sections:[],mchain:[],updated:Date.now()}}
const DEMOS=[
 {title:'My First Beat',sub:'Hip-hop · 120 BPM · C Min',make(){
   const p=base('My First Beat',120,'C Min');
   const v=newTrack('audio','Audio Lead / Mic'),d=newTrack('drums','Drum / Beats',null,'Hip-Hop Kit'),m=newTrack('synth','MIDI / Synth',null,'Grand Piano'),b=newTrack('synth','Bass',C.blue,'Analog Bass');
   v.fx.revOn=true;v.fx.revMix=.2;v.fx.rack=['rev'];m.volume=.72;b.volume=.75;m.inst={id:'grand',p:presetParams('grand','Concert')};b.inst={id:'sub',p:presetParams('sub','Moog round')};b.preset='Moog round';m.chain=[{u:uid(),id:'halo',on:true,p:presetParams('halo','Big hall')}];
   const vs=SAMPLES[0],v1=genClip(v,vs,0,120);v1.name='Lead Vocal';v1.lyrics=["Lost in the rhythm, I'm finding my way"];
   const v2=genClip(v,vs,8,120);v2.name='Lead Vocal';
   const d1=newClip(d,0,16,'Hip-Hop Kit');d1.steps=PATS.boombap;const d2=newClip(d,16,16,'Hip-Hop Kit');d2.steps=PATS.boombap2;
   const pc=newClip(m,0,32,'Grand Piano');pc.loopLen=16;
   [[60,63,67],[56,60,63],[55,58,63],[55,58,62]].forEach((ch,bar)=>{pc.notes.push(...chordAt(ch,bar*4,1.5,.7),...chordAt(ch,bar*4+2.5,1,.55));pc.notes.push(N(ch[2]+12,bar*4+1.5,.5,.5),N(ch[1]+12,bar*4+3.5,.5,.45))});
   const bc=newClip(b,0,32,'Bassline');bc.loopLen=16;
   [36,32,39,34].forEach((r,bar)=>[[0,.5,1,0],[.75,.25,.6,0],[1.5,.5,.9,0],[2,.5,.8,0],[2.5,.5,1,12],[3.5,.5,.7,0]].forEach(([s,l,vv,o])=>bc.notes.push(N(r+o,bar*4+s,l,vv))));
   p.tracks=[v,d,m,b];p.clips=[v1,v2,d1,d2,pc,bc];p.sections=[{id:uid(),name:'Verse',start:0,end:16,color:'#4FB3F6'},{id:uid(),name:'Hook',start:16,end:32,color:'#9747FF'}];p.selTrack=m.id;p.selClip=pc.id;return p}},
 {title:'Lo-Fi Night',sub:'Chill · 84 BPM · A Min',make(){
   const p=base('Lo-Fi Night',84,'A Min');
   const k=newTrack('synth','Rhodes',null,'Rhodes'),d=newTrack('drums','Lo-Fi Drums',null,'Lo-Fi Kit'),pd=newTrack('audio','Texture'),bs=newTrack('synth','Bass',C.blue,'Analog Bass');
   k.fx={...k.fx,revOn:true,revMix:.3,delayOn:true,delayMix:.15,rack:['rev','delay'],eqHigh:-4,eqHighF:5000};bs.synth.cutoff=450;k.inst={id:'tines',p:presetParams('tines','Lo-fi tines')};k.preset='Lo-fi tines';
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
  o.sections=(Array.isArray(p.sections)?p.sections:[]).slice(0,64).filter(x=>x&&typeof x==='object').map(x=>({id:safeId(x.id)||uid(),name:safeText(x.name,24).trim()||'Section',start:num(x.start,0,4096,0),end:num(x.end,0,4096,4),color:recol(safeColor(x.color,'#8B7CF6'))})).filter(x=>x.end>x.start);
  const slots=a=>(Array.isArray(a)?a:[]).slice(0,12).filter(x=>x&&PLUG[x.id]&&PLUG[x.id].kind==='fx').map(x=>({u:safeId(x.u)||uid(),id:x.id,on:x.on!==false,p:cleanParams(x.id,x.p),pre:safeText(x.pre,40)}));
  o.mchain=slots(p.mchain);
  const types={},kits={};
  o.tracks=p.tracks.filter(t=>t&&['audio','drums','synth'].includes(t.type)).map(t=>{
    const id=safeId(t.id)||uid();types[id]=t.type;
    const synth=numObj(t.synth,SYNTH);synth.wave=['sine','triangle','square','sawtooth'].includes(t.synth&&t.synth.wave)?t.synth.wave:SYNTH.wave;synth.ftype=['lowpass','bandpass','highpass'].includes(t.synth&&t.synth.ftype)?t.synth.ftype:'lowpass';
    const fx=numObj(t.fx,{...FX,rack:undefined});fx.rack=Array.isArray(t.fx&&t.fx.rack)?[...new Set(t.fx.rack.filter(k=>['dist','delay','rev'].includes(k)))]:['dist','delay','rev'].filter(k=>fx[k+'On']);
    const I=t.inst&&PLUG[t.inst.id]&&PLUG[t.inst.id].kind==='inst'&&PLUG[t.inst.id].type===t.type?{id:t.inst.id,p:cleanParams(t.inst.id,t.inst.p)}:undefined;
    return{id,name:safeText(t.name,40).trim()||'Track',type:t.type,color:recol(safeColor(t.color,TYPE_COLOR[t.type])),volume:num(t.volume,0,1,.8),pan:num(t.pan,-1,1,0),muted:t.muted===true,soloed:t.soloed===true,preset:safeText(t.preset,40),synth,kit:numObj(t.kit,KIT),fx,inst:I,chain:slots(t.chain),...(t.type==='drums'?{drums:kits[id]=cleanPieces(t.drums)}:{})};
  });
  o.clips=p.clips.filter(c=>c&&types[c.trackId]).map(c=>{
    const ty=types[c.trackId],x={id:safeId(c.id)||uid(),trackId:c.trackId,start:num(c.start,0,4096,0),duration:num(c.duration,.0625,4096,4),name:safeText(c.name,40).trim()||'Clip',loopLen:num(c.loopLen,.25,64,4),offset:num(c.offset,0,36000,0)};
    if(ty==='synth')x.notes=(Array.isArray(c.notes)?c.notes:[]).slice(0,5000).filter(n=>n&&typeof n==='object').map(n=>({id:safeId(n.id)||uid(),pitch:Math.round(num(n.pitch,0,127,60)),start:num(n.start,0,64,0),duration:num(n.duration,.01,64,.5),velocity:num(n.velocity,0,1,.8)}));
    if(ty==='drums'){const n=Array.isArray(c.steps)&&Array.isArray(c.steps[0])?c.steps[0].length:16,bars=n>=64?4:n>=32?2:1;x.steps=fitSteps(c.steps,kits[c.trackId].length,bars*16);x.loopLen=bars*4}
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
const ui={d:'inst',ppb:26,pppb:48,noteLen:.5,pSel:null,pClip:null,oct:3,aiOpen:true,theme:'dark',dragging:false,noClick:0,lastTap:null,laneTap:null,rec:null,confirm:null,lastVel:.8,style:null,aiBars:2,aiBusy:5,lineFocus:0,scrub:null,dictOn:false,rowh:68,dOpen:true,pw:0,holdMs:450,penHover:true,autoFull:true,gest:{},fmPos:null,ptab:'find',touches:0};
const STORE='echoflow.projects.v2',UIK='echoflow.ui';
let store={current:null,list:{}};
function loadStore(){
  try{const s=JSON.parse(localStorage.getItem(STORE));if(s&&s.list&&typeof s.list==='object'){store={current:safeId(s.current),list:{},trash:{}};for(const[k,v]of Object.entries(s.list)){const p=normalize(v);if(p){p.id=k.match(/^[a-z0-9_-]{1,48}$/i)?k:p.id;store.list[p.id]=p}}for(const[k,v]of Object.entries(s.trash||{})){const p=normalize(v&&v.p);if(p)store.trash[p.id]={p,at:num(v.at,0,9e15,Date.now())}}}}catch(e){}
  if(!store.trash)store.trash={};
  if(!Object.keys(store.list).length){try{const o=normalize(JSON.parse(localStorage.getItem('echoflow.v1')));if(o){o.title='My Old Song';store.list[o.id]=o}}catch(e){}}
  try{Object.assign(ui,JSON.parse(localStorage.getItem(UIK))||{})}catch(e){}
  ui.dragging=false;ui.rec=null;ui.confirm=null;ui.scrub=null;ui.dictOn=false;ui.focus=null;ui.fm=null;ui.mark=false;ui.sheet=null;ui.clipboard=null;ui.touches=0;ui.openSlot=null;ui.jam=null;ui.layers=null;ui.kitEdit=false;ui.kitSel=0;ui.kitErase=false;ui.stepBar=0;if(![.25,.5,1].includes(ui.jamQ))ui.jamQ=.25;
  if(ui.lv!==2){ui.lv=2;ui.rowh=52;ui.pw=0}ui.lOpen=false;ui.rOpen=false;ui.dOpen=false;
  ui.ppb=clamp(+ui.ppb||26,3,170);ui.rowh=clamp(+ui.rowh||52,40,150);if(!['inst','midi','fx','lyr','plug'].includes(ui.d))ui.d='inst';
}
function saveUI(){try{localStorage.setItem(UIK,JSON.stringify({theme:ui.theme,aiOpen:ui.aiOpen,oct:ui.oct,ppb:ui.ppb,rowh:ui.rowh,d:ui.d,dOpen:ui.dOpen,pw:ui.pw,holdMs:ui.holdMs,penHover:ui.penHover,autoFull:ui.autoFull,rotMode:ui.rotMode,gest:ui.gest,lv:ui.lv,side:ui.side,fmPos:ui.fmPos,ptab:ui.ptab,wide:ui.wide,jamQ:ui.jamQ,jamClick:ui.jamClick,jamSolo:ui.jamSolo}))}catch(e){}}
function saveNow(){S.updated=Date.now();store.list[S.id]=S;store.current=S.id;try{localStorage.setItem(STORE,JSON.stringify(store))}catch(e){toast('Phone storage is full — delete an old project')}}
let saveT=0,hist=[],hi=-1;
function save(){clearTimeout(saveT);saveT=setTimeout(()=>{pushHist();saveNow()},350)}
function pushHist(){const j=JSON.stringify(S);if(hist[hi]===j)return;hist=hist.slice(0,hi+1);hist.push(j);if(hist.length>80)hist.shift();hi=hist.length-1;renderUndo()}
function restore(j){S=JSON.parse(j);ui.layers=null;if(ui.jam){const c=clipOf(ui.jam.clip);if(c)ui.jam.e=c.start+c.loopLen;else pause()}syncGraphs();ensureBuffers();renderAll();saveNow()}
function undo(){clearTimeout(saveT);pushHist();if(hi>0){hi--;restore(hist[hi]);renderUndo()}}
function redo(){if(hi<hist.length-1){hi++;restore(hist[hi]);renderUndo()}}
function renderUndo(){$('#bUndo').disabled=hi<=0;$('#bRedo').disabled=hi>=hist.length-1}
const trackOf=id=>S.tracks.find(t=>t.id===id);
const clipOf=id=>S.clips.find(c=>c.id===id);
const curTrack=()=>trackOf(S.selTrack)||S.tracks[0];
const audible=t=>{if(ui.focus&&ui.focus.solo&&!ui.exporting&&!ui.focus.tracks.includes(t.id))return false;const solo=S.tracks.some(x=>x.soloed);return !t.muted&&(!solo||t.soloed)};
const snapB=b=>S.snap?Math.round(b/S.snap)*S.snap:b;
const gainOf=v=>v*v*1.25;

/* ================= audio engine ================= */
let ctx=null,RT=null,master,limiter,mAn,live=[];
function mkNoise(c){const b=c.createBuffer(1,c.sampleRate,c.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;return b}
const mkEngine=(c,out,o={})=>({ctx:c,out,nodes:{},noise:mkNoise(c),dsp:!!o.dsp,offline:!!o.offline});
function initAudio(){
  if(ctx){if(ctx.state!=='running')ctx.resume();return}
  const AC=window.AudioContext||window.webkitAudioContext;
  ctx=new AC({latencyHint:'interactive'});
  master=ctx.createGain();master.gain.value=S.master;
  limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-3;limiter.knee.value=0;limiter.ratio.value=20;limiter.attack.value=.002;limiter.release.value=.12;
  mAn=ctx.createAnalyser();mAn.fftSize=2048;
  const mIn=ctx.createGain(),mOut=ctx.createGain();master.connect(mIn);mOut.connect(limiter);limiter.connect(mAn);mAn.connect(ctx.destination);
  RT=mkEngine(ctx,master);RT.mIn=mIn;RT.mOut=mOut;RT.msig=JSON.stringify(S.mchain);rebuildMaster(RT);S.tracks.forEach(t=>buildGraph(RT,t));
  if(ctx.audioWorklet)ctx.audioWorklet.addModule('js/dsp-worklet.js').then(()=>{RT.dsp=true;S.tracks.forEach(t=>{const g=RT.nodes[t.id];if(!g)return;if(g.instPending)rebuildInst(RT,t);if(g.chain&&g.chain.pending)rebuildChain(RT,t)});if(RT.mchain&&RT.mchain.pending)rebuildMaster(RT)}).catch(e=>console.warn('DSP module',e));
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
  g.insIn=c.createGain();g.insOut=c.createGain();
  g.input.connect(g.low);g.low.connect(g.mid);g.mid.connect(g.high);g.high.connect(g.shaper);g.shaper.connect(g.post);g.post.connect(g.insIn);
  g.insOut.connect(g.dry);g.dry.connect(g.pan);
  g.insOut.connect(g.dSend);g.dSend.connect(g.dL);g.dL.connect(g.merge,0,0);g.dL.connect(g.dR);g.dR.connect(g.merge,0,1);g.dR.connect(g.fb);g.fb.connect(g.dL);g.merge.connect(g.pan);
  g.insOut.connect(g.rSend);g.rSend.connect(g.conv);g.conv.connect(g.rWet);g.rWet.connect(g.pan);
  g.pan.connect(g.fader);g.fader.connect(E.out);g.fader.connect(g.an);
  g.drive=null;g.rev=null;g.chain=[];g.inst=null;E.nodes[t.id]=g;applyE(E,t,true);g.sig=JSON.stringify([t.inst||null,t.chain||[]]);rebuildChain(E,t);rebuildInst(E,t);
}
function dropGraph(id){const g=RT&&RT.nodes[id];if(g){try{g.fader.disconnect()}catch(e){}(g.chain||[]).forEach(x=>{try{x.fx.stop&&x.fx.stop()}catch(e){}});try{g.inst&&g.inst.stop&&g.inst.stop()}catch(e){}delete RT.nodes[id]}}
function syncGraphs(){if(!RT)return;Object.keys(RT.nodes).forEach(id=>{if(!id.startsWith('__')&&!trackOf(id))dropGraph(id)});S.tracks.forEach(t=>{const g=RT.nodes[t.id];if(!g){buildGraph(RT,t);return}applyE(RT,t);const sig=JSON.stringify([t.inst||null,t.chain||[]]);if(g.sig!==sig){g.sig=sig;rebuildInst(RT,t);rebuildChain(RT,t)}});
  const ms=JSON.stringify(S.mchain||[]);if(RT.msig!==ms){RT.msig=ms;rebuildMaster(RT)}if(master)master.gain.value=S.master}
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
  if(g.inst){const v=g.inst.note(midi,Math.max(time,c.currentTime),dur,vel,hold);if(v)track(E,{end:v.end,stop:()=>v.stop()});return v}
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
function drum(E,t,idx,time,vel){
  const c=E.ctx,g=E.nodes[t.id],d=t.drums&&t.drums[idx],V=d&&VOICES[d.v];if(!g||!V)return;
  time=Math.max(time,c.currentTime);const row=V.row;
  if(V.chokes&&g.open)g.open=g.open.filter(o=>{if(o.end<time)return false;if(o.at>=time-.001)return true;o.v.choke(time);return false});
  if(g.inst&&g.inst.hit||row==null){
    const own=!(g.inst&&g.inst.hit),v=row!=null?g.inst.hit(row,time,vel,d):own?playVoice(c,g.input,E.noise,d.v,time,vel*.8,{tune:d.tune+t.kit.tune,decay:d.decay*t.kit.decay,level:d.level}):g.inst.voice(d.v,time,vel,d);
    if(!v)return;if(V.choked)(g.open=g.open||[]).push({at:time,end:v.end,v});track(E,{end:v.end,stop:()=>v.stop()});return}
  const k=t.kit,dec=k.decay*d.decay,tf=2**((k.tune+d.tune)/12),out=c.createGain(),srcs=[];out.gain.value=d.level;out.connect(g.input);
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
function click(time,acc,to=limiter){const o=ctx.createOscillator(),g=ctx.createGain();o.frequency.value=acc?1760:1180;g.gain.setValueAtTime(acc?.35:.22,time);g.gain.exponentialRampToValueAtTime(.001,time+.05);o.connect(g);g.connect(to);o.start(time);o.stop(time+.06);return o}
function stopVoices(){live.forEach(v=>v.stop());live=[]}

/* ================= scheduler & transport ================= */
let t0=0,p0=0,schedE=0,freshNext=true,timer=0;
const elapsedAt=time=>(time-t0)*S.bpm/60;
// What the transport repeats: the drum looper's pattern while it runs, otherwise the song's loop region.
const loopNow=()=>ui.jam||{on:S.loop,s:S.loopStart,e:S.loopEnd};
function arrAt(e){let x=p0+e;const l=loopNow();if(l.on&&p0<l.e&&x>=l.e)x=l.s+((x-l.e)%(l.e-l.s));return x}
function curPos(){if(ui.scrub!=null)return ui.scrub;if(!playing||!ctx)return S.pos;const e=elapsedAt(ctx.currentTime);return e<0?p0:Math.max(0,arrAt(e))}
function clipEvents(c,t){if(t.type==='synth')return c.notes;const ev=[],n=stepLen(c);for(let i=0;i<n;i++)c.steps.forEach((row,r)=>{if(row[i]>0)ev.push({start:i/4,pitch:r,velocity:row[i],duration:.25})});return ev}
function scheduleArr(E,a1,a2,toTime,fresh){
  const spb=60/S.bpm,J=E===RT?ui.jam:null;
  for(const c of S.clips){
    const t=trackOf(c.trackId);if(!t||!audible(t)||!E.nodes[t.id])continue;
    if(J&&(t.id===J.track?c.id!==J.clip:ui.jamSolo!==false))continue;
    const cs=c.start,ce=c.start+c.duration;if(ce<=a1||cs>=a2)continue;
    if(t.type==='audio'){const B=buffers[c.bufKey];if(!B)continue;
      if(cs>=a1&&cs<a2)playBuf(E,t,B.buf,toTime(cs),c.offset,c.duration*spb);
      else if(fresh&&cs<a1)playBuf(E,t,B.buf,toTime(a1),c.offset+(a1-cs)*spb,(ce-a1)*spb);
      continue}
    const L=c.loopLen,evs=clipEvents(c,t),r1=Math.max(a1,cs)-cs,r2=Math.min(a2,ce)-cs;
    for(let k=Math.floor(r1/L);k*L<r2;k++)for(const n of evs){
      if(n.start>=L)continue;const r=k*L+n.start;if(r<r1||r>=r2)continue;const time=toTime(cs+r);
      if(t.type==='synth')synthVoice(E,t,n.pitch,time,Math.min(n.duration,L-n.start,c.duration-r)*spb,n.velocity);else if(!(J&&jamSkip(J,n.pitch,time)))drum(E,t,n.pitch,time,n.velocity);
    }
  }
  if(E===RT&&(J?J.arm&&ui.jamClick!==false:S.metro))for(let b=Math.ceil(a1-1e-9);b<a2;b++)click(toTime(b),b%4===0);
}
function tick(){
  const e2=elapsedAt(ctx.currentTime+.12);if(e2<=schedE)return;
  const spb=60/S.bpm;let e=schedE,guard=0;
  while(e<e2-1e-9&&guard++<64){
    const a=arrAt(e),fresh=freshNext;freshNext=false;
    const l=loopNow(),segEnd=(l.on&&p0<l.e&&a<l.e)?l.e:Infinity,len=Math.min(e2-e,segEnd-a),ee=e;
    if(len>1e-7)scheduleArr(RT,a,a+len,ab=>t0+(ee+(ab-a))*spb,fresh);
    if(segEnd!==Infinity&&a+len>=segEnd-1e-9)freshNext=true;
    e+=Math.max(len,1e-7);
  }
  schedE=e2;const n=ctx.currentTime;live=live.filter(v=>v.end>n-.1);
}
function play(wait=0){initAudio();if(playing)return;playing=true;p0=S.pos;t0=ctx.currentTime+.06+wait;schedE=0;freshNext=true;timer=setInterval(tick,25);tick();renderTransport()}
function pause(){if(!playing)return;S.pos=curPos();playing=false;clearInterval(timer);stopVoices();if(ui.rec)commitRec();const j=ui.jam;if(j){ui.jam=null;S.pos=j.pos0;renderTL();if(ui.d==='inst')renderDrawer()}renderTransport();save()}
function stopAll(){pause();S.pos=0;const tl=$('#tl');if(tl)tl.scrollLeft=0;renderTransport();save()}
function relocate(pos){pos=Math.max(0,pos);if(ui.jam&&(pos<ui.jam.s||pos>=ui.jam.e))pos=ui.jam.s;S.pos=pos;if(!playing)return;stopVoices();p0=pos;t0=ctx.currentTime+.03;schedE=0;freshNext=true}
function setBpm(v){
  v=clamp(Math.round(v)||120,60,240);if(v===S.bpm)return;
  const cur=curPos(),old=S.bpm;S.bpm=v;$('#bpm').value=v;
  S.clips.forEach(c=>{if(c.gen){c.offset=c.offset*old/v;c.genBpm=v;c.bufKey=c.gen+'@'+v;c.lenSec=c.duration*60/v}else if(c.lenSec)c.duration=c.lenSec*v/60});
  S.tracks.forEach(applyT);retempo();if(playing)relocate(cur);ensureBuffers();renderTL();renderTop();save();
}
function retempo(){if(!RT)return;const each=(list,slots)=>(list||[]).forEach(x=>{const sl=(slots||[]).find(z=>z.u===x.u);if(sl&&x.fx.retempo)x.fx.retempo(sl.p)});S.tracks.forEach(t=>{const g=RT.nodes[t.id];g&&each(g.chain,t.chain)});each(RT.mchain,S.mchain)}

/* ================= recording (MIDI from keys and pads) ================= */
function toggleRec(){
  if(ui.rec){commitRec();renderTransport();return}
  const t=curTrack();
  if(ui.jam&&t&&t.id===ui.jam.track){jamArm();return}
  if(!t||t.type==='audio'){toast(t?'Microphone recording isn\'t available here — pick a MIDI or drum track to record':'Add a track first');return}
  initAudio();ui.rec={track:t.id,notes:[],held:{}};if(!playing)play();renderTransport();
  toast('Recording — play the '+(t.type==='drums'?'drums':'keyboard'));
}
function commitRec(){
  const r=ui.rec;ui.rec=null;renderTransport();if(!r||!r.notes.length)return;
  const t=trackOf(r.track);if(!t)return;
  const s0=Math.floor(Math.min(...r.notes.map(n=>n.start))/4)*4,e1=Math.max(...r.notes.map(n=>n.start+(n.duration||.25)));
  const bars=Math.max(1,Math.ceil((e1-s0-1e-6)/4)),c=newClip(t,s0,bars*4,'Recorded');
  if(t.type==='synth'){c.loopLen=bars*4;r.notes.forEach(n=>c.notes.push(N(n.pitch,Math.round((n.start-s0)*16)/16,Math.max(.0625,n.duration),n.velocity)))}
  else{const pb=bars>2?4:bars,len=pb*16;c.loopLen=pb*4;c.steps=fitSteps(null,t.drums.length,len);r.notes.forEach(n=>{if(!c.steps[n.pitch])return;const i=Math.round((n.start-s0)*4)%len;c.steps[n.pitch][i]=Math.max(c.steps[n.pitch][i],Math.round(n.velocity*10)/10)})}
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
  if(n.start!=null&&ui.rec){let d=curPos()-n.start;d=d<0?.25:Math.max(d,.0625);ui.rec.notes.push({pitch:n.pitch,start:n.start,duration:d,velocity:n.vel})}
}
/* ================= drum looper =================
   Loops one drum pattern on its own while you tap more drums into it. It borrows the transport, so the song's
   own loop region and playhead are left alone and come back when it stops. */
const jamClipOf=t=>{const c=ui.jam&&ui.jam.track===t.id&&clipOf(ui.jam.clip)||clipOf(S.selClip);return c&&c.trackId===t.id?c:S.clips.find(x=>x.trackId===t.id)};
function newBeat(t){const own=S.clips.filter(c=>c.trackId===t.id),at=own.length?Math.ceil(Math.max(...own.map(c=>c.start+c.duration))/4-1e-6)*4:Math.floor(S.pos/4)*4;
  const c=newClip(t,at,16,own.length?'Beat '+(own.length+1):'My beat');S.clips.push(c);S.selClip=c.id;ui.layers=null;ui.stepBar=0;return c}
function jamStart(t,arm){
  ensureGraph(t);if(playing)pause();if(!audible(t))toast('This drum track is muted or another track is soloed, so you won’t hear it');
  const c=jamClipOf(t)||newBeat(t);S.selClip=c.id;if(c.duration<c.loopLen)c.duration=c.loopLen;
  ui.jam={on:true,id:uid(),track:t.id,clip:c.id,s:c.start,e:c.start+c.loopLen,arm,pos0:S.pos,skip:[]};S.pos=c.start;
  const spb=60/S.bpm;play(arm?4*spb:0);
  if(arm)for(let b=0;b<4;b++){const o=click(t0-(4-b)*spb,b===0);live.push({end:t0,stop(){try{o.stop()}catch(e){}}})}
  renderTL();renderInst();
}
function jamArm(){const j=ui.jam;if(!j)return;j.arm=!j.arm;renderTransport();if(ui.d==='inst')renderDrawer()}
// A tap that lands a little early is heard at once, so the loop must not play the same hit again a moment later.
function jamSkip(j,row,time){return j.skip.some(k=>k.row===row&&Math.abs(k.time-time)<.012)}
function jamHit(j,t,row,vel){
  const c=clipOf(j.clip);if(!c||!c.steps[row])return;
  // what you hear lags the audio clock (more so on Bluetooth), so judge the tap against what was sounding
  const spb=60/S.bpm,lat=clamp(ctx.outputLatency||ctx.baseLatency||0,0,.35),q=ui.jamQ,L=j.e-j.s,off=p0-j.s,rel=off+elapsedAt(ctx.currentTime-lat);
  if(rel<-q/2)return;const k=Math.max(0,Math.round(rel/q)*q),i=Math.round((k%L)*4)%stepLen(c),prev=c.steps[row][i],pass=Math.floor(k/L+1e-6);
  const v=Math.max(prev,Math.round(vel*10)/10);j.skip=j.skip.filter(x=>x.time>ctx.currentTime-.1);j.skip.push({row,time:t0+(k-off)*spb});
  if(v===prev)return;c.steps[row][i]=v;
  const ls=ui.layers&&ui.layers.clip===c.id?ui.layers:(ui.layers={clip:c.id,list:[]}),last=ls.list[ls.list.length-1];
  if(last&&last.run===j.id&&last.pass===pass)last.cells.push([row,i,prev]);else ls.list.push({run:j.id,pass,cells:[[row,i,prev]]});
  const el=$(`.seq[data-clip="${c.id}"] .st[data-r="${row}"][data-i="${i}"]`);if(el){el.classList.add('on');el.style.setProperty('--v',v)}
  const u=$('#jUndo');if(u)u.disabled=false;save();
}
function jamUndo(t){const ls=ui.layers,c=ls&&clipOf(ls.clip),l=c&&ls.list.pop();if(!l)return;l.cells.reverse().forEach(([r,i,v])=>{if(c.steps[r]&&i<c.steps[r].length)c.steps[r][i]=v});if(!playing)renderTL();renderInst();save()}
function setBars(t,bars){
  const c=jamClipOf(t)||newBeat(t),n=bars*16,old=stepLen(c);if(n===old)return;
  c.steps=c.steps.map(r=>Array.from({length:n},(_,i)=>r[i%old]));c.loopLen=bars*4;if(c.duration<c.loopLen)c.duration=c.loopLen;ui.layers=null;ui.stepBar=0;
  if(ui.jam&&ui.jam.clip===c.id){const pos=curPos();ui.jam.e=c.start+c.loopLen;ui.jam.skip=[];if(elapsedAt(ctx.currentTime)>=0)relocate(pos)}
  if(!playing)renderTL();renderInst();save();
}
function flash(row){const el=$(`#kit [data-dp="${row}"]`);if(!el)return;el.classList.remove('hit');void el.offsetWidth;el.classList.add('hit');clearTimeout(el._t);el._t=setTimeout(()=>el.classList.remove('hit'),130)}
function hit(t,row,vel){ensureGraph(t);drum(RT,t,row,ctx.currentTime,vel);if(ui.jam&&ui.jam.track===t.id){if(ui.jam.arm)jamHit(ui.jam,t,row,vel);return}if(ui.rec&&ui.rec.track===t.id&&playing)ui.rec.notes.push({pitch:row,start:curPos(),velocity:vel})}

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
  $('#sub').innerHTML=`${esc(S.title)}<small>${S.bpm} BPM · ${esc(S.key)}</small>`;
  $('#bpm').value=S.bpm;$('#keyTxt').textContent=S.key;$('#keySel').value=S.key;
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
  [['bUndo','undo'],['bRedo','redo'],['bStop','stop'],['bRec','rec'],['bMetro','metro'],['bLoop','loop'],['bMark','mark']].forEach(([id,n])=>$('#'+id).innerHTML=ic(n));
  $('#bPlay').onclick=()=>{initAudio();playing?pause():play()};
  $('#bStop').onclick=stopAll;
  $('#bRec').onclick=toggleRec;
  $('#bMetro').onclick=()=>{S.metro=!S.metro;renderTransport();save()};
  $('#bLoop').onclick=()=>{S.loop=!S.loop;renderTransport();if(playing)relocate(curPos());save()};
  $('#bUndo').onclick=undo;$('#bRedo').onclick=redo;
  $('#bMark').onclick=()=>{ui.mark=!ui.mark;renderMark();if(ui.mark)toast('Drag across the timeline to mark a section')};
  $('#bFull').onclick=()=>{if(isFull()){ui.fullOff=true;try{screen.orientation.unlock()}catch(e){}exitFull();toast('Full screen unlocked')}else{ui.fullOff=false;goFull().then(()=>{if(isFull())toast('Full screen locked in this direction')})}};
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
    const bars=Math.max(16,Math.min(400,Math.round(c.duration*12))),step=n/bars,hs=[];
    for(let k=0;k<bars;k++){let m=0;for(let j=Math.floor(k*step);j<Math.floor((k+1)*step)&&j<n;j++)m=Math.max(m,B.peaks[i0+j]||0);hs.push(m)}
    const sm=hs.map((v,k)=>((hs[k-1]??v)+v*2+(hs[k+1]??v))/4*.94+.015);let d=`M0 1`;
    sm.forEach((h,k)=>d+=`L${(k+.5).toFixed(1)} ${(1-h).toFixed(3)}`);d+=`L${bars} 1`;
    for(let k=bars-1;k>=0;k--)d+=`L${(k+.5).toFixed(1)} ${(1+sm[k]).toFixed(3)}`;d+='Z';
    return`<svg class="wblob" viewBox="0 0 ${bars} 2" preserveAspectRatio="none"><line x1="0" y1="1" x2="${bars}" y2="1" vector-effect="non-scaling-stroke"/><path d="${d}"/></svg>`;
  }
  const L=c.loopLen;
  for(let k=1;k*L<D;k++)s+=`<line x1="${k*L}" x2="${k*L}" y1="0" y2="10" vector-effect="non-scaling-stroke"/>`;
  if(t.type==='synth'){
    if(c.notes.length){const ps=c.notes.map(n=>n.pitch),lo=Math.min(...ps)-1,hi=Math.max(...ps)+1,R=hi-lo;
      for(let k=0;k*L<D;k++)for(const n of c.notes){if(n.start>=L)continue;const x=k*L+n.start;if(x>=D)continue;
        s+=`<rect x="${x}" y="${((hi-n.pitch-.5)/R*10).toFixed(2)}" width="${Math.max(.08,Math.min(n.duration,D-x)-.04)}" height="${Math.max(.7,8/R).toFixed(2)}" rx=".08" stroke="none"/>`}}
  }else{
    const AMP={kick:[4.6,.9],kick808:[4.6,1.2],snare:[3.4,.45],rim:[2.8,.2],clap:[2.8,.35],tomH:[3,.5],tomM:[3.2,.6],tomL:[3.6,.8],crash:[2.8,1.6],ride:[1.9,.8],china:[2.6,1],splash:[2.2,.6],open:[1.8,.5]},amp=t.drums.map(p=>(AMP[p.v]||[1.6,.12])[0]),w=t.drums.map(p=>(AMP[p.v]||[1.6,.12])[1]);
    for(let k=0;k*L<D;k++)c.steps.forEach((row,r)=>row.forEach((v,i)=>{const x=k*L+i/4;if(v&&x<D){const a=(amp[r]*(.4+v*.6)).toFixed(2),ww=Math.min(w[r],D-x);s+=`<path d="M${x} 5L${(x+.03).toFixed(2)} ${(5-a).toFixed(2)}L${(x+ww).toFixed(2)} 5L${(x+.03).toFixed(2)} ${(5+ +a).toFixed(2)}Z" stroke="none" opacity="${(.5+v*.5).toFixed(2)}"/>`}}));
  }
  return`<svg viewBox="0 0 ${D} 10" preserveAspectRatio="none">${s}</svg>`;
}
function clipHTML(c,t){
  const mk=c.markers&&t.type==='audio'?c.markers.map(m=>{const x=(m.t-(c.offset||0))*S.bpm/60;return x>=0&&x<c.duration-.2?`<span class="mk" style="--m:${x.toFixed(3)}">${esc(m.text)}</span>`:''}).join(''):'';
  const lyr=c.lyrics&&c.lyrics.length?`<div class="lyr"><b>Lyrics ·</b> ${esc(c.lyrics[0])}${c.lyrics.length>1?' …':''}</div>`:'';
  return`<div class="clip${c.id===S.selClip?' sel':''}" data-c="${c.id}" style="--s:${c.start};--d:${c.duration};--c:${t.color}"><div class="ch">${esc(c.name)}</div>${preview(c,t)}${mk}${lyr}<i class="tr l"></i><i class="tr r"></i></div>`;
}
function renderTL(){
  const grid=$('#grid');if(!grid)return;
  const F=ui.focus,vo=F?F.start:0,B=viewBeats(),tracks=F?S.tracks.filter(t=>F.tracks.includes(t.id)):S.tracks;
  let h=`<div class="row rr"><div class="head corner"><button data-a="add" aria-label="Add track">${ic('plus')}</button><button data-a="mixer" aria-label="Open mixer">${ic('sliders')}</button></div><div class="ruler" id="ruler">`;
  h+=`<div class="secs">${(S.sections||[]).map(x=>`<div class="sec" data-sec="${x.id}" style="--s:${x.start};--e:${x.end};--c:${x.color}">${esc(x.name)}</div>`).join('')}</div>`;
  h+=`<div class="loop${S.loop?'':' off'}" id="loopr" style="--ls:${S.loopStart};--le:${S.loopEnd}"><i class="lh l"></i><i class="lh r"></i></div>`;
  for(let b=Math.floor(vo/4);b<Math.ceil((vo+B)/4);b++)h+=`<span class="bn${b%2?' o2':''}${b%4?' o4':''}" style="--b:${b*4}">${b+1}</span>`;
  h+=`<i id="phh"></i></div></div>`;
  tracks.forEach(t=>{const i=S.tracks.indexOf(t);
    h+=`<div class="row${t.id===S.selTrack?' sel':''}" data-t="${t.id}"><div class="head" style="--c:${t.color}"><div class="hr"><button class="tn" data-a="sel" aria-label="Select ${esc(t.name)}">${esc(t.name)}</button><span class="tnum">${i+1}</span></div><input type="range" class="mini" min="0" max="1" step="0.01" value="${t.volume}" style="--p:${t.volume*100}%" aria-label="${esc(t.name)} volume"><div class="hr"><button class="pl m${t.muted?' on':''}" data-a="mute" aria-label="Mute">M</button><button class="pl s${t.soloed?' on':''}" data-a="solo" aria-label="Solo">S</button><button class="pl ti" data-a="opts" aria-label="Track options">${ic(typeIcon(t.type))}</button></div></div><div class="lane">`;
    for(const c of S.clips)if(c.trackId===t.id&&(!F||(c.start>=F.start-1e-6&&c.start<F.end-1e-6)))h+=clipHTML(c,t);
    h+=`</div></div>`;
  });
  h+=`<div class="row fill"><div class="head" style="--c:transparent;justify-content:center">${F?'':`<button data-a="add" class="hint" style="background:none;border:1px dashed var(--hair);min-height:34px;font-size:12px">${ic('plus')} Track</button>`}</div><div class="lane"></div></div><div class="ph" id="ph"></div>`;
  if(F)h+=`<div class="fout" style="--fe:${F.end}"><span>End of section · bar ${bar(F.end)}</span></div>`;
  grid.innerHTML=h;grid.style.setProperty('--B',B);grid.style.setProperty('--vo',vo);applyZoomVars();
  renderTransport();renderRails();if(ui.fm)markHeld();drawOverview();
}
function renderCbar(){}
const beatAtX=x=>(x-$('#ruler').getBoundingClientRect().left)/ui.ppb+viewVo();
function cloneClip(c){const n=JSON.parse(JSON.stringify(c));n.id=uid();if(n.notes)n.notes.forEach(x=>x.id=uid());return n}
function rotate(c,t,by){
  const L=c.loopLen,ph=((by%L)+L)%L;
  if(t.type==='synth')c.notes=c.notes.filter(x=>x.start<L).map(x=>({...x,start:((x.start-ph)%L+L)%L}));
  else if(t.type==='drums'){const s=Math.round(ph*4)%stepLen(c);c.steps=c.steps.map(r=>r.slice(s).concat(r.slice(0,s)))}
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
  const c=clipOf(el.dataset.c),t=trackOf(c.trackId),side=e.target.classList.contains('tr')?(e.target.classList.contains('l')?'l':'r'):null,F=ui.focus,lo=F?F.start:0,hi=F?F.end:1e9;
  const o={start:c.start,dur:c.duration,off:c.offset},beat=beatAtX(e.clientX);let moved=false,dy=0;
  if(S.selClip!==c.id||S.selTrack!==t.id){S.selClip=c.id;S.selTrack=t.id;$$('.clip.sel').forEach(x=>x.classList.remove('sel'));el.classList.add('sel');$$('.row.sel').forEach(x=>x.classList.remove('sel'));el.closest('.row').classList.add('sel');renderRails();renderDrawerSoft()}
  const st=startPress(e,'clip',{id:c.id,beat});
  if(e._barrel){const up=ev=>{removeEventListener('pointerup',up);removeEventListener('pointercancel',up);const fired=st.fired;if(press===st)cancelPress();if(!fired&&ev.type==='pointerup')tapGesture('clip',c.id,e,{id:c.id,beat})};addEventListener('pointerup',up);addEventListener('pointercancel',up);return}
  const minD=S.snap||.25;
  drag(e,(dx,ddy)=>{
    if(!moved&&Math.hypot(dx,ddy)<7)return;if(!moved){moved=true;cancelPress()}if(ui.touches>1||st.fired)return;const db=dx/ui.ppb;
    if(side==='r'){let d=Math.max(minD,snapB(o.dur+db));d=Math.min(d,hi-c.start);if(t.type==='audio'){const B=buffers[c.bufKey];if(B)d=Math.min(d,(B.buf.duration-c.offset)*S.bpm/60)}c.duration=d;el.style.setProperty('--d',d)}
    else if(side==='l'){let ns=clamp(snapB(o.start+db),lo,o.start+o.dur-minD);if(t.type==='audio')ns=Math.max(ns,o.start-o.off*S.bpm/60);c.start=ns;c.duration=o.start+o.dur-ns;el.style.setProperty('--s',ns);el.style.setProperty('--d',c.duration)}
    else{c.start=clamp(snapB(o.start+db),lo,Math.max(lo,hi-c.duration));el.style.setProperty('--s',c.start);dy=ddy;el.style.transform=`translateY(${ddy}px)`}
  },ev=>{
    const fired=st.fired;if(press===st)cancelPress();
    if(!moved){if(!fired&&ev&&ev.type==='pointerup')tapGesture('clip',c.id,e,{id:c.id,beat});return}
    if(ui.touches>0&&ev&&ev.type==='pointercancel'||fired){Object.assign(c,{start:o.start,duration:o.dur,offset:o.off});renderTL();return}
    if(side==='l'){const d=c.start-o.start;if(t.type==='audio'){c.offset=o.off+d*60/S.bpm;c.lenSec=c.duration*60/S.bpm}else rotate(c,t,d)}
    if(side==='r'&&t.type==='audio')c.lenSec=c.duration*60/S.bpm;
    if(!side){const rows=$$('.row[data-t]'),i=rows.indexOf(el.closest('.row'))+Math.round(dy/ui.rowh),nr=rows[clamp(i,0,rows.length-1)],nt=nr&&trackOf(nr.dataset.t);
      if(nt&&nt!==t&&nt.type===t.type){c.trackId=nt.id;S.selTrack=nt.id}else if(nt&&nt!==t&&Math.abs(dy)>ui.rowh*.6)toast(`That clip can only move to another ${t.type==='synth'?'MIDI':t.type} track`)}
    renderTL();save();
  });
}
function rulerDown(e){
  e.preventDefault();
  const lh=e.target.closest('.lh');
  if(lh){const left=lh.classList.contains('l'),q=Math.max(1,S.snap||1),sn=b=>Math.round(b/q)*q,o={s:S.loopStart,e:S.loopEnd},r=$('#loopr');
    drag(e,dx=>{const db=dx/ui.ppb;if(left)S.loopStart=clamp(sn(o.s+db),0,S.loopEnd-q);else S.loopEnd=Math.max(S.loopStart+q,sn(o.e+db));r.style.setProperty('--ls',S.loopStart);r.style.setProperty('--le',S.loopEnd)},()=>{if(playing)relocate(curPos());save()});return}
  if(ui.mark||(e.pointerType==='pen'&&!e._barrel))return rulerPenOrMark(e);
  const at=ev=>Math.max(0,snapB(beatAtX(ev.clientX))),st=startPress(e,'ruler',{beat:beatAtX(e.clientX)});
  ui.scrub=at(e);
  drag(e,(dx,dy,ev)=>{if(Math.hypot(dx,dy)>8&&press===st)cancelPress();ui.scrub=at(ev)},()=>{if(press===st)cancelPress();const p=ui.scrub;ui.scrub=null;if(!st.fired){relocate(p);save()}});
}
function rulerPenOrMark(e){
  // pen: a tap places the playhead, a drag marks a section
  if(ui.mark)return markDrag(e);
  const sx=e.clientX,sy=e.clientY;let done=false;
  const mv=ev=>{if(done||ev.pointerId!==e.pointerId)return;if(Math.hypot(ev.clientX-sx,ev.clientY-sy)>10){done=true;off();markDrag(ev,sx)}};
  const up=ev=>{if(ev.pointerId!==e.pointerId)return;off();if(!done){relocate(Math.max(0,snapB(beatAtX(sx))));save()}};
  const off=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);removeEventListener('pointercancel',up)};
  addEventListener('pointermove',mv);addEventListener('pointerup',up);addEventListener('pointercancel',up);
}
function initTL(){
  const grid=$('#grid');
  grid.addEventListener('contextmenu',e=>e.preventDefault());
  grid.addEventListener('pointerdown',e=>{
    const pen=e.pointerType==='pen';e._barrel=pen&&(!!(e.buttons&2)||e.button===2||!!(e.buttons&32));
    if(e.button>0&&!e._barrel)return;
    if(e.target.closest('button:not(.tn),input'))return;
    if(ui.mark&&e.target.closest('.lane,#ruler'))return markDrag(e);
    const cl=e.target.closest('.clip');if(cl)return clipDown(e,cl);
    const sc=e.target.closest('.sec');if(sc)return secDown(e,sc);
    if(e.target.closest('#ruler'))return rulerDown(e);
    const row=e.target.closest('.row[data-t]');
    if(ui.mark&&e.target.closest('.lane'))return markDrag(e);
    if(row&&e.target.closest('.lane'))return laneDown(e,row.dataset.t);
    if(row&&e.target.closest('.head'))return headDown(e,row.dataset.t);
  });
  grid.addEventListener('input',e=>{if(!e.target.classList.contains('mini'))return;const t=trackOf(e.target.closest('.row').dataset.t);t.volume=+e.target.value;e.target.style.setProperty('--p',t.volume*100+'%');applyT(t);save()});
  grid.addEventListener('click',e=>{
    if(!clickOk())return;
    const a=e.target.closest('[data-a]'),row=e.target.closest('.row[data-t]');
    if(a){const k=a.dataset.a;
      if(k==='add')return openSheet('addtrack');if(k==='mixer')return openSheet('mixer');
      const t=trackOf(row.dataset.t);
      if(k==='sel'){S.selTrack=t.id;const c=clipOf(S.selClip);if(c&&c.trackId!==t.id)S.selClip=null;renderTL();renderDrawerSoft();return}
      if(k==='mute'){t.muted=!t.muted;S.tracks.forEach(applyT);renderTL();save();return}
      if(k==='solo'){t.soloed=!t.soloed;S.tracks.forEach(applyT);renderTL();save();return}
      if(k==='opts'){S.selTrack=t.id;return openSheet('track')}
    }
    if(row&&e.target.closest('.head')){S.selTrack=row.dataset.t;renderTL();renderDrawerSoft();return}
  });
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
function setDrawer(d){const was=ui.dOpen;ui.d=d;ui.dOpen=true;ui.lOpen=true;ui.rOpen=false;renderPanelShell();renderRails();renderDrawer();saveUI();if(!was)afterResize()}
function renderDrawer(){if(!ui.dOpen)return;({inst:renderInst,midi:renderMidi,fx:renderFx,lyr:renderLyr,plug:renderPlug})[ui.d||'inst']()}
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
  let h=trackChips(t.id);
  if(t.type==='audio'){
    h+=`<div class="card" style="margin-top:4px"><h3>${ic('wave')} ${esc(t.name)} <small>audio track</small></h3><p class="hint">Add a loop from the Library or import a sound file. To shape it, open Effects, or let the Sound Finder pick a ready-made package.</p><div class="brow"><button class="cta" id="openLib">${ic('lib')} Library</button><label class="btn" for="file">${ic('dl','style="transform:rotate(180deg)"')} Import audio</label><button id="goFind">${ic('spark')} Sound Finder</button></div></div>`;
    if(ui.aiOpen)h+=aiCard(t);b.innerHTML=h;return}
  const sp=t.inst&&PLUG[t.inst.id];
  if(t.type==='drums')h+=kitHTML(t);
  h+=`<div class="dh" style="--c:${t.color}"><button class="instbtn" id="instPick" style="--pc:${sp?sp.color:t.color}"><span class="gl">${sp?sp.glyph:(t.type==='drums'?'KIT':'SYN')}</span><span style="display:flex;flex-direction:column;align-items:flex-start;line-height:1.15"><b style="font-size:13px">${sp?sp.name:(t.type==='drums'?'Classic kit':'Classic synth')}</b><small class="hint" style="font-size:10.5px">Tap to change</small></span></button>`;
  if(sp)h+=`<select id="ipre" class="psel" style="--c:${sp.color}" aria-label="Instrument preset">${Object.keys(sp.presets||{}).map(n=>`<option${t.preset===n?' selected':''}>${esc(n)}</option>`).join('')}${sp.presets&&sp.presets[t.preset]?'':`<option selected>${esc(t.preset||'Custom')}</option>`}</select>`;
  else if(t.type==='synth')h+=`<select id="preset" class="psel" aria-label="${esc(t.name)} preset">${Object.keys(SYN_PRESETS).map(p=>`<option${t.preset===p?' selected':''}>${p}</option>`).join('')}${t.preset&&!SYN_PRESETS[t.preset]?`<option selected>${esc(t.preset)}</option>`:''}</select>`;
  else h+=`<select id="preset" class="psel" aria-label="${esc(t.name)} drum kit">${Object.keys(KIT_PRESETS).map(p=>`<option${t.preset===p?' selected':''}>${p}</option>`).join('')}</select>`;
  if(t.type==='synth')h+=`<div class="oct"><button data-oct="-1" aria-label="Octave down">${ic('left')}</button><span>Oct ${ui.oct}</span><button data-oct="1" aria-label="Octave up">${ic('right')}</button></div>`;
  h+=`<button class="chip${ui.aiOpen?' on':''}" id="aiTog">${ic('spark')} AI</button></div>`;
  if(t.type==='synth')h+=`<div class="kb" id="kb" style="--c:${t.color}">${kbd()}</div>`;
  if(t.type==='drums')h+=drumClipCard(t);
  if(sp)h+=faceHTML(sp,t.inst.p,'inst',t.preset);
  else if(t.type==='synth')h+=`<details class="snd"><summary>Edit sound</summary><div class="seg" style="margin-bottom:8px">${['sine','triangle','square','sawtooth'].map(w=>`<button data-wave="${w}" class="${t.synth.wave===w?'on':''}">${w==='sawtooth'?'Saw':w[0].toUpperCase()+w.slice(1)}</button>`).join('')}</div>${sliders('synth',t.synth,SPEC.synth)}</details>`;
  else h+=`<div class="card env"><canvas id="envc" aria-label="Drum envelope"></canvas><div>${sliders('kit',t.kit,SPEC.kit)}</div></div>`;
  if(ui.aiOpen)h+=aiCard(t);
  b.innerHTML=h;lastStep=-2;
  if(t.type==='drums'&&!sp)requestAnimationFrame(drawEnv);
}
const KW=[0,2,4,5,7,9,11,12,14,16,17,19,21,23],KB=KW.flatMap((s,i)=>[0,2,5,7,9].includes(s%12)?[[s+1,i]]:[]);
function kbd(){
  const W=KW,w=100/W.length,bl=KB;
  return W.map((s,i)=>`<div class="wk" data-s="${s}" style="left:calc(${i*w}% + 1px);width:calc(${w}% - 2px)">${s%12===0?`<small>C${ui.oct+Math.floor(s/12)}</small>`:''}</div>`).join('')+bl.map(([s,i])=>`<div class="bk" data-s="${s}" style="left:${(i+1)*w-w*.31}%;width:${w*.62}%"></div>`).join('');
}
/* ---------- sliding on the keys: every finger plays the key it is over ---------- */
const kbPtr=new Map();
function keyAt(x,y,r){
  if(x<r.left-6||x>r.right+6||y<r.top-36||y>r.bottom+36)return null;
  const u=clamp((x-r.left)/r.width,0,.9999)*KW.length,h=clamp((y-r.top)/r.height,0,1);
  if(h<.6){const b=KB.find(([,i])=>u>=i+.69&&u<=i+1.31);if(b)return{s:b[0],v:clamp(.3+.7*h/.6,.2,1)}}
  return{s:KW[Math.floor(u)],v:clamp(.3+.7*h,.2,1)};
}
function keyLit(s,v){const el=$(`#kb [data-s="${s}"]`);if(!el)return;if(v==null){if(![...kbPtr.values()].some(p=>p.s===s))el.classList.remove('dn')}else{el.style.setProperty('--v',v);el.classList.add('dn')}}
function keyTo(id,p,k){
  const s=k?k.s:null;if(s===p.s)return;const old=p.s;p.s=s;
  if(old!=null){noteOff('p'+id);keyLit(old)}
  if(k){noteOn('p'+id,p.t,(ui.oct+1)*12+k.s,k.v);keyLit(k.s,k.v)}
}
function keySlide(id,p,x,y,r){ // walk the path so a fast swipe doesn't jump over keys
  const n=clamp(Math.ceil(Math.abs(x-p.x)/(r.width/KW.length*.3)),1,48),x0=p.x,y0=p.y;
  for(let i=1;i<=n;i++)keyTo(id,p,keyAt(x0+(x-x0)*i/n,y0+(y-y0)*i/n,r));p.x=x;p.y=y;
}
function initKeys(){
  addEventListener('pointermove',e=>{const p=kbPtr.get(e.pointerId);if(!p)return;const kb=$('#kb');if(!kb)return;const r=kb.getBoundingClientRect();
    for(const ev of (e.getCoalescedEvents?e.getCoalescedEvents():[]))if(ev!==e){if(ROT)fixPt(ev);keySlide(e.pointerId,p,ev.clientX,ev.clientY,r)}
    keySlide(e.pointerId,p,e.clientX,e.clientY,r)});
  const up=id=>{const p=kbPtr.get(id);if(!p)return;keyTo(id,p,null);kbPtr.delete(id)};
  addEventListener('pointerup',e=>up(e.pointerId));addEventListener('pointercancel',e=>up(e.pointerId));
  const all=()=>[...kbPtr.keys()].forEach(up);addEventListener('blur',all);document.addEventListener('visibilitychange',()=>{if(document.hidden)all()});
}
/* ---------- drum kit ---------- */
function kitHTML(t){
  const j=ui.jam&&ui.jam.track===t.id?ui.jam:null,c=jamClipOf(t),bars=c?stepLen(c)/16:1,ed=ui.kitEdit,ls=ui.layers,canUndo=!!(ls&&c&&ls.clip===c.id&&ls.list.length);
  if(ui.kitSel>=t.drums.length)ui.kitSel=0;const p=t.drums[ui.kitSel];
  let h=`<div class="kitw${ed?' ed':''}" style="--c:${t.color}"><div class="lbar">`;
  if(ed)h+=`<b>Edit kit</b><span class="hint">Drag to move, tap to select</span><span class="sp"></span><button id="kAdd"${t.drums.length>=MAX_PIECES?' disabled':''}>${ic('plus')} Add</button><button class="cta" id="kDone">Done</button>`;
  else h+=`<button class="jrec${j&&j.arm?' on':''}" id="jRec" aria-pressed="${!!(j&&j.arm)}">${ic('rec')} ${j&&j.arm?'Recording':j?'Add hits':'Record loop'}</button><button id="jPlay" aria-label="${j?'Stop the loop':'Play the loop'}">${ic(j?'stop':'play')} ${j?'Stop':'Loop'}</button><button id="jNew">New beat</button><button id="kEdit">${ic('edit')} Edit kit</button><button id="jUndo"${canUndo?'':' disabled'} aria-label="Undo the last layer">${ic('undo')} Layer</button><button class="${ui.kitErase?'tgl on':'tgl'}" id="jErase" aria-pressed="${!!ui.kitErase}">Erase</button>
   <select id="jBars" aria-label="Loop length">${[1,2,4].map(b=>`<option value="${b}"${b===bars?' selected':''}>${b} bar${b>1?'s':''}</option>`).join('')}</select><select id="jQ" aria-label="Timing: hits snap to">${[[.25,'Snap 1/16'],[.5,'Snap 1/8'],[1,'Snap 1/4']].map(([v,l])=>`<option value="${v}"${ui.jamQ===v?' selected':''}>${l}</option>`).join('')}</select>
   <button class="tgl${ui.jamClick!==false?' on':''}" id="jClick" aria-pressed="${ui.jamClick!==false}">Click</button><button class="tgl${ui.jamSolo===false?' on':''}" id="jSong" aria-pressed="${ui.jamSolo===false}">With song</button>`;
  h+=`</div><div class="lprog"><i id="jprog"></i></div><div class="kitb"><div class="kit${ui.kitErase?' er':''}" id="kit">${t.drums.map((d,i)=>`<button class="dp ${VOICES[d.v].look}${ed&&i===ui.kitSel?' sel':''}" data-dp="${i}" style="--x:${d.x};--y:${d.y};--z:${d.z}" aria-label="${pieceName(t.drums,i)}"><span>${pieceName(t.drums,i)}</span></button>`).join('')}<div class="kcount" id="kcount" hidden></div></div>`;
  if(ed)h+=`<div class="kited"><div class="kitsel"><select id="kVoice" aria-label="Sound for this piece">${VOICE_CATS.map(cat=>`<optgroup label="${cat}">${Object.entries(VOICES).filter(([,v])=>v.cat===cat).map(([id,v])=>`<option value="${id}"${id===p.v?' selected':''}>${v.name}</option>`).join('')}</optgroup>`).join('')}</select><button id="kDel"${t.drums.length<2?' disabled':''} aria-label="Remove ${pieceName(t.drums,ui.kitSel)}">${ic('trash')}</button></div>
   ${KSPEC.map(([k,l,a,b,s,u])=>`<label class="sl"><span>${l}</span><input type="range" data-kp="${k}" min="${a}" max="${b}" step="${s}" value="${p[k]}"><output>${kfmt(k,p[k],u)}</output></label>`).join('')}<button id="kReset">Back to the standard kit</button></div>`;
  return h+'</div></div>';
}
const KSPEC=[['level','Volume',0,1.5,.01,'%'],['tune','Tune',-12,12,1,'st'],['decay','Length',.3,3,.01,'x'],['z','Size',18,70,1,'']];
const kfmt=(k,v,u)=>k==='z'?Math.round(v):fmt(+v,u);
function kitClick(t,x){
  if(x.id==='jRec'){if(ui.kitErase)ui.kitErase=false;ui.jam&&ui.jam.track===t.id?jamArm():jamStart(t,true);return true}
  if(x.id==='jPlay'){ui.jam&&ui.jam.track===t.id?pause():jamStart(t,false);return true}
  if(x.id==='jUndo'){jamUndo(t);return true}
  if(x.id==='jErase'){ui.kitErase=!ui.kitErase;renderInst();if(ui.kitErase)toast('Tap a drum to wipe its hits from the loop');return true}
  if(x.id==='jClick'){ui.jamClick=ui.jamClick===false;saveUI();renderInst();return true}
  if(x.id==='jSong'){ui.jamSolo=ui.jamSolo===false;saveUI();renderInst();toast(ui.jamSolo?'Looping the drums on their own':'Looping the drums with the rest of the song');return true}
  if(x.id==='jNew'){const on=!!ui.jam;if(on)pause();const c=newBeat(t);renderTL();renderInst();save();toast(`Empty beat added at bar ${bar(c.start)}. Tap Record loop to start`);return true}
  if(x.id==='kEdit'||x.id==='kDone'){ui.kitEdit=x.id==='kEdit';ui.kitErase=false;renderInst();return true}
  if(x.id==='kAdd'){openSheet('drumadd');return true}
  if(x.id==='kDel'){const n=pieceName(t.drums,ui.kitSel);if(removePiece(t,ui.kitSel)){ui.layers=null;if(ui.jam)ui.jam.skip=[];ui.kitSel=Math.max(0,ui.kitSel-1);renderInst();renderTL();save();toast(n+' removed (Undo brings it back)')}return true}
  if(x.id==='kReset'){twoTap('kreset',x,()=>{const old=t.drums.map(p=>p.v),used=S.clips.filter(c=>c.trackId===t.id);t.drums=defaultPieces();const pats=used.map(c=>c.steps);used.forEach(c=>c.steps=fitSteps(null,t.drums.length,stepLen({steps:c.steps})));
    pats.forEach((s,i)=>{used[i].steps=mapSteps(s,old,t)});used.forEach(c=>c.steps=fitSteps(c.steps,t.drums.length,stepLen(c)));ui.kitSel=0;ui.layers=null;renderInst();renderTL();save()});return true}
  return false;
}
function kitDown(e,t){
  const el=e.target.closest('.dp');if(!el)return;e.preventDefault();const i=+el.dataset.dp,d=t.drums[i],r=el.getBoundingClientRect();if(!d)return;
  if(ui.kitEdit){if(ui.kitSel!==i){ui.kitSel=i;renderInst()}audition(t,i);
    const box=$('#kit').getBoundingClientRect(),o={x:d.x,y:d.y};let mv=false;
    drag(e,(dx,dy)=>{if(!mv&&Math.hypot(dx,dy)<6)return;mv=true;d.x=clamp(o.x+dx/box.width*100,4,96);d.y=clamp(o.y+dy/box.height*100,8,92);const q=$(`#kit [data-dp="${i}"]`);if(q){q.style.setProperty('--x',d.x);q.style.setProperty('--y',d.y)}},()=>{if(mv)save()});return}
  if(ui.kitErase){const c=jamClipOf(t);if(c&&c.steps[i].some(v=>v>0)){c.steps[i]=c.steps[i].map(()=>0);ui.layers=null;toast(pieceName(t.drums,i)+' wiped from the loop (Undo brings it back)');renderTLsoon();save()}ui.kitErase=false;renderInst();return}
  // harder towards the middle of the drum, softer near the rim
  const far=Math.hypot(e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2)/(r.width/2);hit(t,i,clamp(1.05-.45*far,.5,1));flash(i);
}
function drumClipCard(t){
  const c=jamClipOf(t);
  if(!c)return`<div class="card"><h3>Step sequencer</h3><p class="hint">This track has no pattern clip yet.</p><button class="cta" id="newPat">${ic('plus')} Create pattern clip</button></div>`;
  return`<div class="card"><div class="ch3"><h3>${esc(c.name)} <small>${stepLen(c)/16}-bar pattern, repeats</small></h3><button class="tg" data-clr="${c.id}">Clear</button></div>${stepGrid(c,t)}</div>`;
}
function stepGrid(c,t){
  const bars=stepLen(c)/16,b0=Math.min(ui.stepBar||0,bars-1);
  let h=bars>1?`<div class="seg" style="margin-bottom:8px" role="group" aria-label="Bar to edit">${Array.from({length:bars},(_,b)=>`<button data-sbar="${b}" class="${b===b0?'on':''}">Bar ${b+1}</button>`).join('')}</div>`:'';
  h+=`<div class="seq" style="--c:${t.color}" data-clip="${c.id}">`;
  c.steps.forEach((row,r)=>{const nm=pieceName(t.drums,r);h+=`<div class="dl">${nm}</div>`;row.slice(b0*16,b0*16+16).forEach((v,k)=>{const i=b0*16+k;h+=`<button class="st${v?' on':''}${Math.floor(i/4)%2?' q':''}" data-r="${r}" data-i="${i}" style="--v:${v}" aria-label="${nm} step ${i+1}"></button>`})});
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
  const t=fxTarget(),b=$('#dbody');if(!t){b.innerHTML='<p class="hint">Add a track first.</p>';return}
  let h=chainHTML(t);
  if(t.type!=='master'){
    const f=t.fx,rack=f.rack||[],PL={dist:['Drive send','distOn',SPEC.dist],delay:['Stereo delay send','delayOn',SPEC.delay],rev:['Reverb send','revOn',SPEC.rev]};
    h+=`<details class="snd" id="chanDet"${ui.chanOpen?' open':''}><summary>Channel strip · EQ, volume & pan, sends</summary>`;
    h+=`<div class="card" style="margin-top:0"><div class="ch3"><h3>Channel EQ</h3><select id="eqP" aria-label="EQ preset"><option value="">Preset…</option>${Object.keys(EQP).map(k=>`<option>${k}</option>`).join('')}</select></div><canvas class="eqc" id="eqc" aria-label="EQ curve: drag the three points"></canvas><div class="eqr" id="eqr"></div></div>`;
    h+=`<div class="card"><h3 style="margin-bottom:6px">Track mix</h3>${sliders('mix',t,SPEC.mix)}</div>`;
    rack.forEach(k=>{const[name,on,sp]=PL[k];
      h+=`<div class="card"><div class="ch3"><h3>${ic('plug')} ${name}</h3><button class="tg${f[on]?' on':''}" data-tg="${on}" aria-pressed="${!!f[on]}">${f[on]?'On':'Off'}</button><button class="xb" data-rm="${k}" aria-label="Remove ${name}">${ic('x')}</button></div>
      ${k==='delay'?`<label class="sl"><span>Time</span><select data-dt aria-label="Delay time">${[[.25,'1/16'],[.5,'1/8'],[.75,'1/8 dotted'],[1,'1/4'],[1.5,'1/4 dotted']].map(([v,l])=>`<option value="${v}"${f.delayTime===v?' selected':''}>${l}</option>`).join('')}</select><output></output></label>`:''}${sliders('fx',f,sp)}</div>`});
    h+=`<div class="brow"><button id="addSend">${ic('plus')} Add a send effect</button><button id="openMix">${ic('sliders')} Mixer</button></div></details>`;
  }
  b.innerHTML=h;requestAnimationFrame(()=>{drawEq();$$('.peq').forEach(c=>drawPEQ(c,true))});
  const d=$('#chanDet');if(d)d.addEventListener('toggle',()=>{ui.chanOpen=d.open;if(d.open)drawEq()});
}
function slotAction(a,u){const o=slotOwner(u);if(!o)return;const ch=o.chain,i=ch.findIndex(z=>z.u===u),sl=ch[i];if(!sl)return;
  const rewire=()=>{if(o.id==='__master')rebuildMaster(RT);else rebuildChain(RT,o)};
  if(a==='open'){ui.openSlot=ui.openSlot===u?null:u;renderFx();return}
  if(a==='on'){sl.on=!sl.on;rewire()}
  else if(a==='up'&&i>0){ch.splice(i-1,0,ch.splice(i,1)[0]);rewire()}
  else if(a==='down'&&i<ch.length-1){ch.splice(i+1,0,ch.splice(i,1)[0]);rewire()}
  else if(a==='rm'){ch.splice(i,1);if(ui.openSlot===u)ui.openSlot=null;rewire();toast(PLUG[sl.id].name+' removed (Undo brings it back)')}
  save();renderFx()}
let eqC=null;
function eqMath(){if(!eqC)eqC=new (window.OfflineAudioContext||window.webkitOfflineAudioContext)(1,128,44100);return eqC}
function eqBands(f){return[{k:'Low',g:'eqLow',fr:'eqLowF',col:'#A74FFF',type:'lowshelf',lo:30,hi:800},{k:'Mid',g:'eqMid',fr:'eqMidF',col:'#2DD4BF',type:'peaking',lo:120,hi:8000},{k:'High',g:'eqHigh',fr:'eqHighF',col:'#F4A236',type:'highshelf',lo:1500,hi:16000}]}
function drawEq(){
  const cv=$('#eqc');if(!cv)return;const t=curTrack(),f=t.fx;
  const dpr=devicePixelRatio||1,W=cv.clientWidth,H=cv.clientHeight;if(!W)return;cv.width=W*dpr;cv.height=H*dpr;const g=cv.getContext('2d');g.scale(dpr,dpr);
  const xf=fr=>Math.log(fr/20)/Math.log(1000)*W,yd=db=>H/2-db/15*(H/2-14);
  gridEQ(g,W,H,xf,yd,[-12,-6,6,12]);
  const n=Math.max(64,Math.floor(W)),fq=new Float32Array(n),tot=new Float32Array(n),mag=new Float32Array(n),ph=new Float32Array(n),oc=eqMath();
  for(let i=0;i<n;i++)fq[i]=20*1000**(i/(n-1));
  eqBands(f).forEach(b=>{const q=oc.createBiquadFilter();q.type=b.type;q.frequency.value=f[b.fr];q.gain.value=f[b.g];if(b.type==='peaking')q.Q.value=f.eqMidQ;q.getFrequencyResponse(fq,mag,ph);for(let i=0;i<n;i++)tot[i]+=20*Math.log10(mag[i]||1e-6)});
  curveEQ(g,W,H,n,i=>yd(clamp(tot[i],-18,18)),accOf(cv));
  eqBands(f).forEach(b=>{const x=xf(f[b.fr]),y=yd(f[b.g]);nodeEQ(g,x,y,b.col,false);g.fillStyle='#16171B';g.font='700 9px "Lato",sans-serif';g.textAlign='center';g.fillText(b.k[0],x,y+3);g.textAlign='left'});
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
  b.addEventListener('click',e=>{
    const t=curTrack(),x=e.target.closest('button');
    const sel=e.target.closest('[data-sel]');if(sel){S.selTrack=sel.dataset.sel;const c=clipOf(S.selClip);if(c&&c.trackId!==S.selTrack)S.selClip=null;renderTL();renderDrawer();renderTools();return}
    const sa=e.target.closest('[data-sa]');if(sa){slotAction(sa.dataset.sa,sa.dataset.u);return}
    const fxt=e.target.closest('[data-fxt]');if(fxt){if(fxt.dataset.fxt==='master')ui.fxT='master';else{ui.fxT=null;S.selTrack=fxt.dataset.fxt;renderTL()}ui.openSlot=null;renderFx();return}
    const pk=e.target.closest('[data-pick]');if(pk){const c=clipOf(pk.dataset.pick);S.selClip=c.id;S.selTrack=c.trackId;renderTL();renderMidi();return}
    const key=e.target.closest('.key');if(key){const c=clipOf(S.selClip);audition(c&&trackOf(c.trackId),+key.dataset.m);return}
    const st=e.target.closest('.st');if(st){const c=clipOf(st.closest('.seq').dataset.clip),tt=trackOf(c.trackId),r=+st.dataset.r,i=+st.dataset.i,v=c.steps[r][i],nv=v===0?.9:v>.7?.5:0;
      c.steps[r][i]=nv;st.classList.toggle('on',nv>0);st.style.setProperty('--v',nv);if(nv)audition(tt,r);renderTLsoon();save();return}
    if(e.target.id==='pgrid'&&clickOk()){const c=clipOf(S.selClip);if(!c||!c.notes)return;
      const r=e.target.getBoundingClientRect(),g=Math.min(.25,ui.noteLen),m=PHI-Math.floor((e.clientY-r.top)/PRH),s=Math.floor((e.clientX-r.left)/ui.pppb/g)*g;
      if(s>=c.loopLen||m<PLO||m>PHI)return;const n=N(m,s,Math.min(ui.noteLen,c.loopLen-s),ui.lastVel);c.notes.push(n);ui.pSel=n.id;audition(trackOf(c.trackId),m);renderMidi();renderTLsoon();save();return}
    if(!x)return;
    if(x.dataset.sbar){ui.stepBar=+x.dataset.sbar;renderDrawer();return}
    if(t&&t.type==='drums'&&kitClick(t,x))return;
    if(x.dataset.oct){ui.oct=clamp(ui.oct+ +x.dataset.oct,0,6);saveUI();renderInst();return}
    if(x.id==='aiTog'){ui.aiOpen=!ui.aiOpen;saveUI();renderInst();return}
    if(x.id==='aiX'){ui.aiOpen=false;saveUI();renderInst();return}
    if(x.id==='instPick')return openSheet('instpick');
    if(x.id==='goFind'){ui.ptab='find';const tt=fxTarget();if(tt)ui.ft=guessTarget(tt);setDrawer('plug');return}
    if(x.id==='savePk'){const tt=fxTarget();if(!tt)return;myPk.unshift(chainToPk(tt));savePk();ui.ptab='pkgs';setDrawer('plug');toast('Saved to My packages — rename it there');return}
    if(x.id==='addSend')return openSheet('plugins');
    if(x.id==='openMg')return window.EFLabs.open('musicgen');
    if(x.id==='openLy'||x.id==='openLyLab')return window.EFLabs.open('lyrics');
    if(x.id==='openWh')return window.EFLabs.open('whisper');
    if(x.id==='asstGo')return asstRun();
    if(x.id==='asstStop'){mlm.cancel('llm');return}
    if(x.dataset.wave){t.synth.wave=x.dataset.wave;$$('[data-wave]').forEach(w=>w.classList.toggle('on',w===x));audition(t,(ui.oct+1)*12+12);save();return}
    if(x.id==='newPat'){const c=newClip(t,Math.floor(curPos()/4)*4,16,t.preset||'Pattern');S.clips.push(c);S.selClip=c.id;renderTL();renderInst();save();return}
    if(x.dataset.clr){const c=clipOf(x.dataset.clr);twoTap('clr',x,()=>{if(c.steps){c.steps=c.steps.map(r=>r.map(()=>0));ui.layers=null}else c.notes=[];renderDrawer();renderTL();save()});return}
    if(x.id==='openLib')return openSheet('library','Samples');
    if(x.id==='pClr'){const c=clipOf(S.selClip);twoTap('pclr',x,()=>{c.notes=[];ui.pSel=null;renderMidi();renderTL();save()});return}
    if(x.id==='pzi'||x.id==='pzo'){ui.pppb=clamp(ui.pppb*(x.id==='pzi'?1.25:.8),20,160);renderMidi();return}
    if(x.dataset.tg){t.fx[x.dataset.tg]=!t.fx[x.dataset.tg];applyT(t);renderFx();save();return}
    if(x.dataset.rm){const k=x.dataset.rm;t.fx.rack=t.fx.rack.filter(z=>z!==k);t.fx[k+'On']=false;applyT(t);renderFx();save();return}
    if(x.id==='addPlug')return openSheet('addfx');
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
    if(el.dataset.kp){const k=el.dataset.kp,d=t.drums[ui.kitSel],sp=KSPEC.find(z=>z[0]===k);if(!d)return;d[k]=+el.value;el.nextElementSibling.textContent=kfmt(k,d[k],sp[5]);if(k==='z'){const q=$(`#kit [data-dp="${ui.kitSel}"]`);if(q)q.style.setProperty('--z',d.z)}save();return}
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
    if(el.id==='jBars'){setBars(t,+el.value);return}
    if(el.id==='jQ'){ui.jamQ=+el.value;saveUI();return}
    if(el.id==='kVoice'){const d=t.drums[ui.kitSel];if(d&&VOICES[el.value]){d.v=el.value;renderInst();renderTL();audition(t,ui.kitSel);save()}return}
    if(el.dataset.kp){if(el.dataset.kp!=='z')audition(t,ui.kitSel);return}
    if(el.id==='ipre'){setInst(t,t.inst.id,el.value);renderInst();audition(t,t.type==='drums'?0:(ui.oct+1)*12+12);save();return}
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
    const kb=e.target.closest('#kb');
    if(kb){if(e.pointerType==='mouse'&&e.button)return;e.preventDefault();const p={t,s:null,x:e.clientX,y:e.clientY};kbPtr.set(e.pointerId,p);keyTo(e.pointerId,p,keyAt(p.x,p.y,kb.getBoundingClientRect()));return}
    if(e.target.closest('#kit'))return kitDown(e,t);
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
    if(t.type==='drums'){const i=e.key.length===1?'qwertyuiopasdfgh'.indexOf(e.key.toLowerCase()):-1;if(i>=0&&i<t.drums.length){hit(t,i,.9);flash(i)}return}
    if(t.type==='synth'){const i='awsedftgyhujk'.indexOf(e.key.toLowerCase());if(i>=0)noteOn('k'+e.key.toLowerCase(),t,(ui.oct+1)*12+i,.8)}
  });
  addEventListener('keyup',e=>noteOff('k'+e.key.toLowerCase()));
  initKeys();
  $('#dWide').onclick=()=>{ui.wide=ui.wide===false;saveUI();renderPanelShell();afterResize()};
}
/* ================= bottom tools ================= */
function renderTools(){renderRails()}
function initTools(){}

/* ================= sheets ================= */
function closeSheet(){document.body.classList.remove('mixup');$('#ov').className='ov';$('#sh').innerHTML='';ui.sheet=null;renderRails()}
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
  ui.sheet=kind;const ov=$('#ov'),sh=$('#sh');ov.className='ov on'+(kind==='hub'?' full':kind==='mixer'?' bottom':'');document.body.classList.toggle('mixup',kind==='mixer');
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
     <div class="brow"><button id="sMetro" class="${S.metro?'tg on':''}">${ic('metro')} Metronome ${S.metro?'on':'off'}</button><button id="sMix">${ic('sliders')} Mixer</button><button id="sGest">${ic('pen')} S Pen &amp; gestures</button><button id="sSec">Security &amp; privacy</button></div>
     <div class="card"><h3>Screen</h3><div class="brow" style="margin-top:6px"><button id="sFull">${ic(isFull()?'shrink':'expand')} ${isFull()?'Exit full screen':'Full screen now'}</button><button id="sAuto" class="${ui.autoFull===true?'tg on':''}">Auto full screen ${ui.autoFull===true?'on':'off'}</button></div>
     <div class="fstep" style="margin-top:10px">Side bars</div><div class="seg">${[['auto','Auto · away from Android bar'],['left','Left'],['right','Right']].map(([v,l])=>`<button data-side="${v}" class="${(ui.side||'auto')===v?'on':''}">${l}</button>`).join('')}</div><div class="fstep" style="margin-top:10px">Studio turn</div><div class="seg">${[['auto','Auto'],['left','Top to the left'],['right','Top to the right'],['off','Off (classic)']].map(([v,l])=>`<button data-rot="${v}" class="${(ui.rotMode||'auto')===v?'on':''}">${l}</button>`).join('')}</div>
     <p class="hint">The phone stays upright the whole time and the studio is drawn sideways, so the AI Labs and other upright pages never have to rotate. <b>Auto</b> follows which way you hold the phone; pick a side if it guesses wrong. <b>Off</b> goes back to letting Android rotate the screen. Add to Home screen for an app feel (reinstall once after this update).</p></div>
     <div class="card"><h3>Tips</h3><p class="hint">Pinch sideways to zoom time; pinch up/down to make tracks taller. Tap Fit for the whole song. Drag the strip under the timeline to move around.<br>Hold anything (clip, section, empty lane, track name, ruler) for its menu — drag the menu's top bar to park it, × closes it.<br>Mark (top bar) then drag to mark a section, or drag across the ruler with the S Pen. Hold a section → Focus to work on it alone; Done puts it back.<br>Double-tap a clip to edit, triple-tap to duplicate (change these in S Pen &amp; gestures).</p></div>`;
  }else if(kind==='gest'){
    h=shHead('S Pen & gestures')+`<p class="hint" style="margin-top:0">Quick edits by tapping. Holding anything always opens its menu.</p>
     ${[['clip','On a clip'],['sec','On a section (ruler)'],['lane','On an empty lane']].map(([k,l])=>{const m=gmap(k);return`<div class="card"><h3 style="margin-bottom:8px">${l}</h3><div class="gtab">`+[['2','Double-tap'],['3','Triple-tap'],['4','Quadruple-tap'],['p1','Pen button + tap'],['p2','Pen button + 2 taps']].map(([g,gl])=>`<span>${gl}</span><select data-g="${k}.${g}" aria-label="${l}: ${gl}">${GACT[k].map(([a,al])=>`<option value="${a}"${m[g]===a?' selected':''}>${al}</option>`).join('')}</select>`).join('')+`</div></div>`}).join('')}
     <div class="card"><h3>Hold time</h3><div class="seg" style="margin-top:6px">${[[320,'Short'],[450,'Normal'],[650,'Long']].map(([v,l])=>`<button data-hold="${v}" class="${(ui.holdMs||450)===v?'on':''}">${l}</button>`).join('')}</div></div>
     <div class="card"><h3>S Pen</h3><div class="brow" style="margin-top:6px"><button id="gHover" class="${ui.penHover!==false?'tg on':''}">Hover cursor ${ui.penHover!==false?'on':'off'}</button><button id="gReset">Reset gestures</button></div>
     <p class="hint">Hover the pen to see the bar and beat under the tip. Drag the pen across the ruler to mark a section; tap the ruler to move the playhead. Hold the pen's side button while tapping for the “Pen button” actions (works when Chrome reports the button). Knobs move in finer steps with the pen.</p></div>`;
  }else if(kind==='addfx'){
    const tt=fxTarget();h=shHead('Add plugin'+(tt?' to '+esc(tt.name):''))+FX_CATS.map(cat=>{const ls=Object.values(PLUG).filter(z=>z.kind==='fx'&&z.cat===cat);return ls.length?`<div class="fstep">${cat}</div><div class="pcards" style="grid-template-columns:1fr">${ls.map(cardHTML).join('')}</div>`:''}).join('');
  }else if(kind==='instpick'){
    const tt=curTrack(),ls=Object.values(PLUG).filter(z=>z.kind==='inst'&&(!tt||tt.type==='audio'||z.type===tt.type));
    h=shHead(tt&&tt.type!=='audio'?'Instrument for '+esc(tt.name):'Pick an instrument')+`<div class="pcards" style="grid-template-columns:1fr">${ls.map(sp=>`<div class="pcard" style="--pc:${sp.color}"><div class="gt">${sp.glyph}</div><div><b>${sp.name}</b><small>${sp.cat} — ${esc(sp.desc)}</small></div><button class="add" data-padd="${sp.id}">${tt&&tt.inst&&tt.inst.id===sp.id?'In use':'Use'}</button></div>`).join('')}${tt&&tt.type!=='audio'?`<div class="pcard" style="--pc:#8B90A6"><div class="gt">${tt.type==='drums'?'KIT':'SYN'}</div><div><b>${tt.type==='drums'?'Classic kit':'Classic synth'}</b><small>The original EchoFlow ${tt.type==='drums'?'drum sounds':'two-oscillator synth with its presets'}.</small></div><button class="add" data-iuse="classic">Use</button></div>`:''}</div>`;
  }else if(kind==='drumadd'){
    h=shHead('Add to your kit')+VOICE_CATS.map(cat=>`<div class="fstep">${cat}</div><div class="pcards" style="grid-template-columns:1fr">${Object.entries(VOICES).filter(([,v])=>v.cat===cat).map(([id,v])=>`<div class="pcard dadd"><button data-dpv="${id}" aria-label="Hear ${v.name}">${ic('play')}</button><b>${v.name}</b><button class="add" data-dadd="${id}">Add</button></div>`).join('')}</div>`).join('');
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
    const NT=[['audio','','Audio / Mic','Loops from the Library or your own recordings',C.purple,'wave'],['drums','beatlab','Drums · Beat Lab','808, 909, boom bap, acoustic, lo-fi, trap',C.amber,'pads'],
      ['synth','grand','Piano · Concert Grand','Modeled acoustic piano',C.mint,'keys'],['synth','tines','Electric piano · Tines','Suitcase, stage, reed and bell keys',C.pink,'keys'],['synth','nova','Synth · Nova Wavetable','Leads, plucks, pads and basses',C.purple,'synth'],
      ['synth','sub','Bass · Sub Station','808, reese, acid, round analog',C.blue,'synth'],['synth','atmos','Pads & strings · Atmos','Strings, choir, glass and drones',C.teal,'synth'],['synth','strum','Guitar & plucks · String Theory','Nylon, steel, electric, harp, koto',C.amber,'synth'],
      ['synth','organ','Organ · Drawbar','Tonewheel organ with rotary speaker',C.coral,'keys'],['synth','classic','Classic synth','The original simple synth',C.mint,'synth']];
    h=shHead('Add track')+`<div class="big">${NT.map(([ty,id,n,d,col,icn])=>`<button data-nt="${ty}:${id}" style="--c:${col}">${ic(icn)}<span>${n}<small>${d}</small></span></button>`).join('')}</div>`;
  }else if(kind==='plugins'){
    const r=t.fx.rack||[];
    h=shHead('Add plugin to '+esc(t.name))+`<div class="big">${[['dist','Distortion','Warm drive to full crunch',C.coral],['delay','Stereo delay','Ping-pong echoes synced to tempo',C.blue],['rev','Reverb','Room to hall-sized space',C.teal]].map(([k,n,d,c])=>`<button data-plug="${k}" style="--c:${c}"${r.includes(k)?' disabled':''}>${ic('plug')}<span>${n}${r.includes(k)?' · added':''}<small>${d}</small></span></button>`).join('')}</div>`;
  }else if(kind==='mixer'){
    h=shHead('Mixer')+`<div class="mix" id="mix">${S.tracks.map(x=>`<div class="strip" data-t="${x.id}" style="--c:${x.color}"><div class="sn">${esc(x.name)}</div><div class="knob" role="slider" tabindex="0" aria-label="${esc(x.name)} pan"><i style="transform:rotate(${x.pan*135}deg)"></i></div><div class="pv">${fmtP(x.pan,'pan')}</div><div class="fz"><canvas class="mtr" width="9" height="200"></canvas><input type="range" class="fad" min="0" max="1" step="0.005" value="${x.volume}" aria-label="${esc(x.name)} volume"></div><div class="db">${dbTxt(x.volume)}</div><div class="hr"><button class="pl m${x.muted?' on':''}" data-a="mute">M</button><button class="pl s${x.soloed?' on':''}" data-a="solo">S</button></div></div>`).join('')}
      <div class="strip" data-t="master" style="--c:var(--acc2)"><div class="sn">Master</div><canvas class="vu" aria-label="Master VU meter"></canvas><div class="pv">&nbsp;</div><div class="fz"><canvas class="mtr" width="9" height="200"></canvas><input type="range" class="fad" min="0" max="1" step="0.005" value="${S.master}" aria-label="Master volume"></div><div class="db">${(20*Math.log10(Math.max(S.master,1e-5))).toFixed(1)} dB</div></div></div>`;
  }
  sh.innerHTML=h;
  if(kind==='library')renderLib();
  renderRails();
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
    h+=`<div class="pcards" style="grid-template-columns:1fr">${Object.values(PLUG).filter(z=>m(z.name+' '+z.cat+' '+z.desc)).map(cardHTML).join('')}</div>`;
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
    if(x.id==='sGest')return openSheet('gest');
    if(x.id==='sFull'){if(isFull())exitFull();else goFull();setTimeout(()=>{if(ui.sheet==='settings')openSheet('settings')},400);return}
    if(x.dataset.rot){ui.rotMode=x.dataset.rot;saveUI();applyRot(true);openSheet('settings');return}
    if(x.dataset.side){ui.side=x.dataset.side;saveUI();applySide();openSheet('settings');return}
    if(x.id==='sAuto'){ui.autoFull=ui.autoFull!==true;saveUI();openSheet('settings');return}
    if(x.dataset.hold){ui.holdMs=+x.dataset.hold;saveUI();openSheet('gest');return}
    if(x.id==='gHover'){ui.penHover=ui.penHover===false;saveUI();openSheet('gest');return}
    if(x.id==='gReset'){ui.gest={};saveUI();openSheet('gest');toast('Gestures reset');return}
    if(x.dataset.iuse){const tt=curTrack();if(tt){setInst(tt,'classic');save();closeSheet();setDrawer('inst')}return}
    if(x.id==='sMix'||x.id==='openMix')return openSheet('mixer');
    if(x.id==='sSec'){closeSheet();return openSecurityPanel(spawn)}
    if(x.dataset.dpv&&t&&t.type==='drums'){ensureGraph(t);const pv={...t,drums:[piece(x.dataset.dpv)]};drum(RT,pv,0,ctx.currentTime,.9);return}
    if(x.dataset.dadd&&t&&t.type==='drums'){const[px,py]=freeSpot(t.drums),i=addPiece(t,piece(x.dataset.dadd,px,py));if(i<0){toast(`A kit holds up to ${MAX_PIECES} pieces`);return}ui.kitSel=i;audition(t,i);renderInst();renderTL();save();toast(pieceName(t.drums,i)+' added. Drag it where you want it');return}
    if(x.dataset.lt){ui.libTab=x.dataset.lt;stopPv();return openSheet('library',x.dataset.lt)}
    if(x.dataset.pv){initAudio();stopPv();const s=SAMPLES.find(z=>z.id===x.dataset.pv),B=await renderSample(s,S.bpm);const src=ctx.createBufferSource();src.buffer=B.buf;src.connect(master);src.start();pvSrc=src;return}
    if(x.dataset.add){const s=SAMPLES.find(z=>z.id===x.dataset.add),tt=targetTrack('audio'),c=genClip(tt,s,Math.floor(curPos()/4)*4,S.bpm);S.clips.push(c);S.selClip=c.id;S.selTrack=tt.id;if(RT&&!RT.nodes[tt.id])buildGraph(RT,tt);await renderSample(s,S.bpm);renderAll();save();toast(`${s.name} added to ${tt.name}`);return}
    if(x.dataset.pvm!=null){const it=LIB_MIDI[+x.dataset.pvm];initAudio();const pt=pvTrack(it);const spb=60/S.bpm,now=ctx.currentTime+.05;
      if(it.type==='drums')PATS[it.steps].forEach((row,r)=>row.forEach((v,i)=>{if(v)drum(RT,pt,r,now+i/4*spb,v)}));else it.notes().forEach(n=>synthVoice(RT,pt,n.pitch,now+n.start*spb,n.duration*spb,n.velocity));return}
    if(x.dataset.addm!=null){const it=LIB_MIDI[+x.dataset.addm],tt=targetTrack(it.type,it.preset),c=newClip(tt,Math.floor(curPos()/4)*4,Math.max(it.bars*4,it.type==='drums'?8:4),it.name);
      if(it.type==='drums')c.steps=mapSteps(PATS[it.steps],LEGACY,tt);else{c.loopLen=it.bars*4;c.notes=it.notes()}
      S.clips.push(c);S.selClip=c.id;S.selTrack=tt.id;renderAll();save();toast(`${it.name} added to ${tt.name}`);return}
    if(x.dataset.plugl){if(x.dataset.plugl==='eq'){closeSheet();setDrawer('fx');return}addPlugin(t,x.dataset.plugl);closeSheet();setDrawer('fx');return}
    if(x.dataset.plug){addPlugin(t,x.dataset.plug);closeSheet();renderFx();return}
    if(x.dataset.aip!=null){closeSheet();window.EFLabs.open('musicgen',{prompt:STYLES[+x.dataset.aip].prompt});return}
    if(x.dataset.nt){const[ty,iid]=x.dataset.nt.split(':'),cnt=S.tracks.filter(z=>z.type===ty).length+1,sp=iid&&iid!=='classic'&&PLUG[iid],nm=sp?sp.name.split(' ')[0]+(cnt>1?' '+cnt:''):{audio:'Audio',drums:'Drums',synth:'Synth'}[ty]+' '+cnt;const tt=newTrack(ty,nm,cnt>1||sp?PALETTE[(S.tracks.length+3)%PALETTE.length]:null);S.tracks.push(tt);if(RT)buildGraph(RT,tt);if(ty==='synth'&&sp)setInst(tt,iid);S.selTrack=tt.id;closeSheet();renderAll();save();toast(nm+' added — double-tap its lane to add a clip');return}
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
  sh.addEventListener('change',e=>{if(e.target.id==='sSnap'){S.snap=+e.target.value;save();return}if(e.target.dataset.g){const[k,g]=e.target.dataset.g.split('.');ui.gest=ui.gest||{};ui.gest[k]={...(ui.gest[k]||{}),[g]:e.target.value};saveUI();toast('Saved')}});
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

/* =====================================================================
   EchoFlow 2 — landscape shell, smooth zoom, sections & Focus, gestures,
   hold menu, and the plugin system (racks, instruments, finder, packages)
   ===================================================================== */
const ZMIN=3,ZMAX=170,PKS='echoflow.packages.v1';
const bar=b=>Math.floor(b/4)+1,barEnd=b=>Math.max(1,Math.ceil(b/4-1e-6));
const GDEF={clip:{2:'edit',3:'dup',4:'focus',p1:'split',p2:'delete'},sec:{2:'zoom',3:'dupsec',4:'focus',p1:'loop',p2:'none'},lane:{2:'newclip',3:'paste',4:'none',p1:'mark',p2:'none'}};
const GACT={
 clip:[['none','Nothing'],['edit','Open editor'],['dup','Duplicate'],['split','Split here'],['delete','Delete'],['focus','Focus on it'],['quant','Quantize'],['loopclip','Loop it'],['copy','Copy'],['zoom','Zoom to it']],
 sec:[['none','Nothing'],['zoom','Zoom to section'],['dupsec','Duplicate section'],['focus','Focus on section'],['loop','Loop section'],['delbars','Delete bars'],['rename','Rename']],
 lane:[['none','Nothing'],['newclip','New clip'],['paste','Paste'],['mark','Mark 4 bars'],['instrument','Open instrument']]};
const gmap=k=>({...GDEF[k],...((ui.gest||{})[k]||{})});
const pages=[['inst','keys','Instrument'],['midi','midi','MIDI'],['fx','sliders','Effects'],['plug','box','Plugins'],['lyr','mic','Co-Writer']];

/* ---------- upright phone, sideways studio ----------
   Android keeps the phone in portrait (so the Labs and other upright pages never rotate) and the studio is drawn
   turned 90° to fill the screen the way the phone is held. Event coordinates, element rectangles and the window size
   are translated so the rest of the code keeps working in the studio's own landscape coordinates. */
const _iw=Object.getOwnPropertyDescriptor(window,'innerWidth')||Object.getOwnPropertyDescriptor(Window.prototype,'innerWidth'),
      _ih=Object.getOwnPropertyDescriptor(window,'innerHeight')||Object.getOwnPropertyDescriptor(Window.prototype,'innerHeight');
const realW=()=>_iw.get.call(window),realH=()=>_ih.get.call(window);
let ROT=0,holdRot=0,gravRot=0,gravT=0;
const rotOn=()=>ui.rotMode!=='off';
// screen point -> studio point
function unrot(X,Y){if(ROT===90)return[Y,realW()-X];if(ROT===-90)return[realH()-Y,X];return[X,Y]}
try{Object.defineProperty(window,'innerWidth',{configurable:true,get:()=>ROT?realH():realW()});
    Object.defineProperty(window,'innerHeight',{configurable:true,get:()=>ROT?realW():realH()})}catch(e){}
const _gbr=Element.prototype.getBoundingClientRect;
Element.prototype.getBoundingClientRect=function(){const r=_gbr.call(this);if(!ROT)return r;
  const[a,b]=unrot(r.left,r.top),[c,d]=unrot(r.right,r.bottom),x=Math.min(a,c),y=Math.min(b,d);return new DOMRect(x,y,Math.abs(c-a),Math.abs(d-b))};
const fixPt=o=>{if(!o||o.__ef)return;const[x,y]=unrot(o.clientX,o.clientY),[px,py]=unrot(o.pageX,o.pageY);
  try{Object.defineProperties(o,{clientX:{value:x,configurable:true},clientY:{value:y,configurable:true},pageX:{value:px,configurable:true},pageY:{value:py,configurable:true},__ef:{value:1}});
    if('x' in o)Object.defineProperties(o,{x:{value:x,configurable:true},y:{value:y,configurable:true}})}catch(e){}};
const fixEv=e=>{if(!ROT)return;fixPt(e);for(const k of['touches','targetTouches','changedTouches'])if(e[k])for(const t of e[k])fixPt(t)};
['pointerdown','pointermove','pointerup','pointercancel','pointerover','pointerout','pointerenter','pointerleave','gotpointercapture','lostpointercapture','click','dblclick','contextmenu','auxclick','mousedown','mousemove','mouseup','wheel','touchstart','touchmove','touchend','touchcancel','dragstart','dragover','drop']
  .forEach(t=>addEventListener(t,fixEv,{capture:true,passive:true}));
function wantRot(){if(!rotOn()||inLab())return 0;if(realW()>realH())return 0; // Android already shows landscape
  if(ui.rotMode==='left')return 90;if(ui.rotMode==='right')return -90;return gravRot||holdRot||90}
function applyRot(force){const r=wantRot();const b=document.body;
  b.style.setProperty('--PW',realW()+'px');b.style.setProperty('--PH',realH()+'px');
  const w=r?realH():realW();[1010,930,760,690].forEach(n=>b.classList.toggle('w'+n,w<=n));
  if(r===ROT&&!force)return;ROT=r;b.classList.toggle('rotv',!!r);b.classList.toggle('rot90',r===90);b.classList.toggle('rotm90',r===-90);
  if(typeof applySide==='function'){const m=$('#main');if(m)m.dataset.side='';applySide()}
  if(S&&S.tracks){try{applyZoomVars();renderPanelShell();afterResize()}catch(e){}}}
// starting orientation, then follow how the phone is held (gravity), with a little hysteresis
{const t=(screen.orientation&&screen.orientation.type)||'';holdRot=t==='landscape-secondary'?-90:90}
addEventListener('devicemotion',e=>{const g=e.accelerationIncludingGravity;if(!g||g.x==null)return;
  const want=Math.abs(g.x)>6&&Math.abs(g.x)>Math.abs(g.y||0)+2?(g.x>0?90:-90):0;
  if(!want||want===gravRot){gravT=0;return}const now=performance.now();if(!gravT){gravT=now;return}
  if(now-gravT>450){gravRot=want;gravT=0;if(ui.rotMode==='auto'||!ui.rotMode)applyRot()}},{passive:true});

/* ---------- full screen & orientation ---------- */
const isFull=()=>!!(document.fullscreenElement||document.webkitFullscreenElement);
const standalone=()=>matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
let lastLand='';
function inLab(){return /^#\/lab/.test(location.hash)}
let labFull=false;
async function labOrient(){const lab=inLab();document.body.classList.toggle('labmode',lab);
  const o=screen.orientation;if(o&&o.type&&o.type.startsWith('landscape'))lastLand=o.type;
  const want=lab?'portrait-primary':(lastLand||'landscape');
  // An installed app is held in landscape by its install settings, so the Labs must lock portrait themselves.
  // Locking works in full screen and in the installed app; try it whatever mode we're in.
  const lock=async()=>{if(!(o&&o.lock))throw 0;await o.lock(rotOn()?'portrait-primary':want)};
  try{await lock()}catch(e){
    if(lab){try{const el=document.documentElement;
        if(!isFull()&&el.requestFullscreen){await el.requestFullscreen({navigationUI:'hide'});labFull=true}
        await lock();renderFullBtn()}catch(e2){if(innerWidth>innerHeight)toast('Turn your phone upright — the AI Labs are laid out for portrait')}}
    else if(o&&o.unlock){try{o.unlock()}catch(e3){}}}
  if(!lab&&labFull){labFull=false;if(ui.fullOff)exitFull()}}
async function goFull(){try{const el=document.documentElement;if(!isFull()){if(el.requestFullscreen)await el.requestFullscreen({navigationUI:'hide'});else if(el.webkitRequestFullscreen)el.webkitRequestFullscreen()}}catch(e){}
  // pin whichever landscape direction the phone is in now, so Android never flips or re-lays out the app
  try{if(screen.orientation&&screen.orientation.lock){const t=screen.orientation.type||'';if(t.startsWith('landscape'))lastLand=t;await screen.orientation.lock(inLab()||rotOn()?'portrait-primary':(t.startsWith('landscape')?t:(lastLand||'landscape')))}}catch(e){}
  renderFullBtn();applySide()}
function exitFull(){try{(document.exitFullscreen||document.webkitExitFullscreen).call(document)}catch(e){}}
function renderFullBtn(){const b=$('#bFull');if(!b)return;const on=isFull();b.innerHTML=ic(on?'lock':'expand');b.classList.toggle('on',on);b.setAttribute('aria-label',on?'Full screen locked. Tap to unlock':'Lock full screen in landscape')}
// Side bars go on the side away from Android's navigation bar. In landscape the nav bar sits at the phone's bottom edge:
// landscape-primary (top of phone to the left) puts it on the right; landscape-secondary puts it on the left.
function sideNow(){if(ui.side==='left'||ui.side==='right')return ui.side[0];if(ROT===90)return'l';if(ROT===-90)return'r';const t=(screen.orientation&&screen.orientation.type)||'',a=typeof window.orientation==='number'?window.orientation:null;
  if(t==='landscape-primary'||a===90)return'l';if(t==='landscape-secondary'||a===-90)return'r';return'r'}
function applySide(){const m=$('#main');if(!m)return;const sd=sideNow();if(m.dataset.side===sd)return;m.classList.remove('side-l','side-r');m.classList.add('side-'+sd);m.dataset.side=sd}

/* ---------- rails & panel ---------- */
function renderRails(){
  $('#dtabs').innerHTML=pages.map(([d,icn,l])=>`<button data-d="${d}" role="tab" class="${ui.dOpen&&ui.d===d?'on':''}" aria-selected="${ui.dOpen&&ui.d===d}">${ic(icn)}<span>${l}</span></button>`).join('');
  const t=curTrack(),c=clipOf(S.selClip),R=[['settings','gear','Settings'],['library','lib','Library'],['hub','folder','Projects'],['mixer','sliders','Mixer'],['gest','pen','S Pen'],['theme',ui.theme==='dark'?'sun':'moon','Theme'],['sep'],['split','splice','Split'],['quant','quant','Quantize']];
  $('#rrail').innerHTML=R.map(([k,icn,l])=>k==='sep'?'<span class="rsep"></span>':`<button data-r="${k}" class="${ui.sheet===k?'on':''}"${k==='split'&&!c?' disabled':''}${k==='quant'&&!(c&&c.notes)?' disabled':''}>${ic(icn)}<span>${l}</span></button>`).join('');
}
function renderPanelShell(){
  const p=$('#drawer'),m=$('#main');m.classList.toggle('lopen',!!ui.lOpen);m.classList.toggle('popen',!!(ui.lOpen&&ui.dOpen));m.classList.toggle('ropen',!!ui.rOpen);if(ui.pw)p.style.setProperty('--pw',Math.round(ui.pw*innerWidth)+'px');
  p.dataset.pg=ui.d||'';{const ct=curTrack(),w=!!(ui.wide!==false&&ui.d==='inst'&&ct&&ct.type!=='audio');m.classList.toggle('wide',w);$('#dWide').innerHTML=ic(w?'shrink':'expand');$('#dWide').setAttribute('aria-label',w?'Smaller panel':'Full-width instrument')}const pg=pages.find(x=>x[0]===ui.d);$('#dTitle').textContent=pg?pg[2]:'';$('#dClose').innerHTML=ic('x');
}
function initRails(){
  $('#dtabs').addEventListener('click',e=>{const x=e.target.closest('[data-d]');if(!x)return;if(ui.dOpen&&ui.d===x.dataset.d){ui.dOpen=false;renderPanelShell();renderRails();saveUI();return}setDrawer(x.dataset.d)});
  $('#dClose').onclick=closeL;
  const chev=d=>`<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
  $('#tabL').innerHTML=ic('keys');$('#tabR').innerHTML=ic('gear');$('#tabB').innerHTML=chev('M6 15l6-6 6 6');
  pullTab($('#tabL'),()=>$('#ldr'),()=>sideNow()==='l'?'right':'left',()=>{ui.lOpen=true;ui.dOpen=false;ui.rOpen=false;renderPanelShell();renderRails()});
  pullTab($('#tabR'),()=>$('#rrail'),()=>sideNow()==='l'?'right':'left',()=>{ui.rOpen=true;ui.lOpen=false;ui.dOpen=false;renderPanelShell();renderRails()});
  pullTab($('#tabB'),()=>$('#sh'),'up',()=>openSheet('mixer'));
  swipeClose($('#ldr'),()=>sideNow()==='l'?'left':'right',closeL);swipeClose($('#rrail'),()=>sideNow()==='l'?'left':'right',closeR);
  swipeClose($('#sh'),()=>ui.sheet==='mixer'?'down':ui.sheet==='hub'?null:'right',()=>closeSheet());
  // the shield keeps the work area still while a bar is out; tapping it puts the bar away
  $('#scrim').addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();if(ui.rOpen)closeR();if(ui.lOpen)closeL()});
  $('#rrail').addEventListener('click',e=>{const x=e.target.closest('[data-r]');if(!x||x.disabled)return;const k=x.dataset.r,t=curTrack(),c=clipOf(S.selClip);if(k!=='theme')closeR();
    if(k==='theme'){ui.theme=ui.theme==='dark'?'light':'dark';document.body.classList.toggle('light',ui.theme==='light');saveUI();renderRails();if(ui.d==='fx')drawEq();return}
    if(k==='split'&&c){const p=snapB(curPos());if(splitClip(c,p)){renderTL();save();toast('Clip split at the playhead')}else toast('Move the playhead inside the selected clip to split it — or hold the clip and pick Split here');return}
    if(k==='quant'&&c&&c.notes){quantize(c);return}
    if(ui.sheet===k){closeSheet();return}
    openSheet(k);renderRails()});
  $('#grab').addEventListener('pointerdown',e=>{e.preventDefault();const p=$('#drawer'),w0=p.getBoundingClientRect().width;
    drag(e,dx=>{const w=clamp(w0+(sideNow()==='r'?-dx:dx),260,innerWidth*.72);p.style.setProperty('--pw',w+'px')},()=>{ui.pw=p.getBoundingClientRect().width/innerWidth;saveUI();afterResize()})});
}
function closeL(){ui.lOpen=false;ui.dOpen=false;renderPanelShell();renderRails();saveUI()}
function closeR(){ui.rOpen=false;renderPanelShell()}
const SWIPE_SKIP='input,select,textarea,.kn,.knob,.fad,canvas,.kb,.kit,.lbar,.roll,.note,.st,.vlane,.seq,.pgrip,.chips,.tgtrow,.ltabs,.bandsel,.mix';
// Drag a bar back toward its edge to put it away; it follows the finger.
const now=()=>performance.now();
function velOf(h){if(h.length<2)return 0;const a=h[0],b=h[h.length-1];return(b[1]-a[1])/Math.max(1,b[0]-a[0])}
function setShield(f){const sc=$('#scrim');if(sc)sc.style.opacity=f==null?'':String(clamp(f,0,1))}
// Grab a bar anywhere and it tracks the finger 1:1; let go past 30% (or flick) and it tucks away.
function swipeClose(el,dirFn,close){let s=null;
  el.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button)return;const dir=dirFn();if(!dir||e.target.closest(SWIPE_SKIP)){s=null;return}
    s={id:e.pointerId,x:e.clientX,y:e.clientY,dir,on:false,v:0,size:Math.max(80,dir==='down'?el.offsetHeight:el.offsetWidth),h:[]}});
  el.addEventListener('pointermove',e=>{if(!s||e.pointerId!==s.id)return;const dx=e.clientX-s.x,dy=e.clientY-s.y,d=s.dir==='left'?-dx:s.dir==='right'?dx:dy,o=s.dir==='down'?Math.abs(dx):Math.abs(dy);
    if(!s.on){if(Math.max(Math.abs(d),o)<4)return;if(d>0&&d>=o*.8){s.on=true;s.x+=s.dir==='right'?d:s.dir==='left'?-d:0;s.y+=s.dir==='down'?d:0;try{el.setPointerCapture(e.pointerId)}catch(_){}el.classList.add('swiping')}else{s=null;return}}
    s.v=Math.max(0,s.dir==='left'?-(e.clientX-s.x):s.dir==='right'?e.clientX-s.x:e.clientY-s.y);s.h.push([now(),s.v]);if(s.h.length>6)s.h.shift();
    el.style.transform=s.dir==='down'?`translateY(${s.v}px)`:`translateX(${s.dir==='left'?-s.v:s.v}px)`;if(s.dir!=='down')setShield(1-s.v/s.size)});
  const end=e=>{if(!s||e.pointerId!==s.id)return;const st=s;s=null;if(!st.on)return;const go=e.type==='pointerup'&&(st.v>st.size*.3||velOf(st.h)>.45);
    el.classList.remove('swiping');el.style.transform='';setShield(null);el._noClick=now();ui.noClick=now();if(go)close()};
  el.addEventListener('pointerup',end);el.addEventListener('pointercancel',end);
  el.addEventListener('click',e=>{if(now()-(el._noClick||0)<350){e.stopPropagation();e.preventDefault()}},true);
}
// Pull a bar out from its edge tab: it follows the finger; a tap just opens it.
function pullTab(tab,barFn,dirArg,open){let s=null,dir='';
  tab.addEventListener('pointerdown',e=>{e.preventDefault();dir=typeof dirArg==='function'?dirArg():dirArg;const bar=barFn();s={id:e.pointerId,x:e.clientX,y:e.clientY,bar,size:Math.max(80,dir==='up'?260:bar.offsetWidth),on:false,v:0,h:[]};try{tab.setPointerCapture(e.pointerId)}catch(_){}});
  tab.addEventListener('pointermove',e=>{if(!s||e.pointerId!==s.id)return;const d=dir==='right'?e.clientX-s.x:dir==='left'?s.x-e.clientX:s.y-e.clientY;
    if(!s.on){if(d<6)return;if(dir==='up'){s=null;tab._noClick=now();open();return}s.on=true;s.bar.classList.add('swiping');$('#main').classList.add('pulling')}
    s.v=clamp(d,0,s.size);s.h.push([now(),s.v]);if(s.h.length>6)s.h.shift();const off=s.size-s.v;s.bar.style.transform=`translateX(${dir==='right'?-off:off}px)`;setShield(s.v/s.size)});
  const end=e=>{if(!s||e.pointerId!==s.id)return;const st=s;s=null;if(!st.on)return;tab._noClick=now();const go=e.type==='pointerup'&&(st.v>st.size*.3||velOf(st.h)>.35);
    $('#main').classList.remove('pulling');if(go)open();requestAnimationFrame(()=>{st.bar.classList.remove('swiping');st.bar.style.transform='';setShield(null)})};
  tab.addEventListener('pointerup',end);tab.addEventListener('pointercancel',end);
  tab.addEventListener('click',e=>{if(now()-(tab._noClick||0)<400){e.stopImmediatePropagation();return}open()});
}
function afterResize(){requestAnimationFrame(()=>{drawOverview();if(ui.dOpen&&ui.d==='fx')drawEq();if(ui.dOpen&&ui.d==='inst')drawEnv();$$('.peq').forEach(cv=>drawPEQ(cv))})}
function quantize(c){let n=0;c.notes.forEach(x=>{const s=Math.round(x.start*4)/4,d=Math.max(.25,Math.round(x.duration*4)/4);if(s!==x.start||d!==x.duration)n++;x.start=Math.min(s,c.loopLen-.25);x.duration=d});renderTL();if(ui.d==='midi')renderMidi();save();toast(n?`Quantized ${n} note${n>1?'s':''} to 1/16`:'Already on the grid')}

/* ---------- zoom (CSS variable based: no re-render while zooming) ---------- */
function applyZoomVars(){const g=$('#grid');if(!g)return;g.style.setProperty('--ppb',ui.ppb+'px');g.style.setProperty('--rowh',ui.rowh+'px');g.style.setProperty('--hw',HEADW+'px');
  g.classList.toggle('z1',ui.ppb*4<30);g.classList.toggle('z2',ui.ppb*4<15);g.classList.toggle('compact',ui.rowh<60)}
function viewVo(){return ui.focus?ui.focus.start:0}
function setZoom(v,ax){
  const tl=$('#tl');if(!tl)return;const r=tl.getBoundingClientRect();v=clamp(v,ZMIN,ZMAX);
  if(ax==null)ax=r.left+HEADW+(r.width-HEADW)/2;const bx=ax-r.left-HEADW,beat=(tl.scrollLeft+bx)/ui.ppb;
  ui.ppb=v;applyZoomVars();tl.scrollLeft=beat*v-bx;drawOverview();
}
function animZoom(to,ax,ms=220){cancelAnimationFrame(animZoom.r);const from=ui.ppb,t0=performance.now();to=clamp(to,ZMIN,ZMAX);
  const step=n=>{const k=Math.min(1,(n-t0)/ms),e=1-(1-k)**3;setZoom(from*(to/from)**e,ax);if(k<1)animZoom.r=requestAnimationFrame(step);else saveUI()};animZoom.r=requestAnimationFrame(step)}
function zoomTo(a,b,ms=280){
  const tl=$('#tl');if(!tl)return;cancelAnimationFrame(animZoom.r);const vw=tl.clientWidth-HEADW,vo=viewVo(),to=clamp(vw*.92/Math.max(.5,b-a),ZMIN,ZMAX),from=ui.ppb,s0=tl.scrollLeft,t0=performance.now();
  const s1=(a-vo)*to-vw*.04;
  const step=n=>{const k=Math.min(1,(n-t0)/ms),e=1-(1-k)**3;ui.ppb=from*(to/from)**e;applyZoomVars();tl.scrollLeft=s0+(s1-s0)*e;drawOverview();if(k<1)animZoom.r=requestAnimationFrame(step);else saveUI()};animZoom.r=requestAnimationFrame(step)}
function songEnd(){return Math.max(16,...S.clips.map(c=>c.start+c.duration),...(S.sections||[]).map(s=>s.end))}
function zoomFit(){const F=ui.focus,a=F?F.start:0,b=F?F.end:songEnd(),tl=$('#tl'),fit=(tl.clientWidth-HEADW)*.92/(b-a);
  if(Math.abs(ui.ppb-fit)<.5&&ui.zPrev){animZoom(ui.zPrev);return}ui.zPrev=ui.ppb;zoomTo(a,b)}
function setRowH(v,ay){const tl=$('#tl'),r=tl.getBoundingClientRect();v=clamp(v,40,150);const y=(ay??r.top+r.height/2)-r.top-40,frac=(tl.scrollTop+y)/ui.rowh;ui.rowh=v;applyZoomVars();tl.scrollTop=frac*v-y}
function initZoom(){
  const tl=$('#tl');let P=null,raf=0,want=null;
  tl.addEventListener('touchstart',e=>{if(e.touches.length===2){cancelPress();const[a,b]=e.touches,r=tl.getBoundingClientRect(),cx=(a.clientX+b.clientX)/2,cy=(a.clientY+b.clientY)/2;
    P={dx:Math.abs(a.clientX-b.clientX),dy:Math.abs(a.clientY-b.clientY),ppb:ui.ppb,rowh:ui.rowh,axis:null,cx,cy,beat:(tl.scrollLeft+cx-r.left-HEADW)/ui.ppb}}},{passive:true});
  tl.addEventListener('touchmove',e=>{if(!P||e.touches.length!==2)return;e.preventDefault();const[a,b]=e.touches,dx=Math.abs(a.clientX-b.clientX),dy=Math.abs(a.clientY-b.clientY),cx=(a.clientX+b.clientX)/2,cy=(a.clientY+b.clientY)/2;
    if(!P.axis){if(Math.abs(dx-P.dx)+Math.abs(dy-P.dy)<12)return;P.axis=P.dx>=P.dy*.75?'x':'y'}
    want={dx,dy,cx,cy};if(!raf)raf=requestAnimationFrame(()=>{raf=0;const w=want,r=tl.getBoundingClientRect();
      if(P.axis==='x'){ui.ppb=clamp(P.ppb*Math.max(24,w.dx)/Math.max(24,P.dx),ZMIN,ZMAX);applyZoomVars();tl.scrollLeft=P.beat*ui.ppb-(w.cx-r.left-HEADW);drawOverview()}
      else setRowH(P.rowh*Math.max(24,w.dy)/Math.max(24,P.dy),w.cy)})},{passive:false});
  tl.addEventListener('touchend',e=>{if(e.touches.length<2&&P){P=null;ui.noClick=performance.now();saveUI()}},{passive:true});
  tl.addEventListener('wheel',e=>{if(!e.ctrlKey)return;e.preventDefault();setZoom(ui.ppb*(e.deltaY<0?1.12:.89),e.clientX);saveUI()},{passive:false});
  let sr=0;tl.addEventListener('scroll',()=>{if(!sr)sr=requestAnimationFrame(()=>{sr=0;drawOverview()})},{passive:true});
  $('#zIn').onclick=()=>animZoom(ui.ppb*1.6);$('#zOut').onclick=()=>animZoom(ui.ppb/1.6);$('#zFit').onclick=zoomFit;
  // overview strip
  const ov=$('#ovw'),go=ev=>{const r=ov.getBoundingClientRect(),B=viewBeats(),beat=(ev.clientX-r.left)/r.width*B;tl.scrollLeft=beat*ui.ppb-(tl.clientWidth-HEADW)/2;drawOverview()};
  ov.addEventListener('pointerdown',e=>{e.preventDefault();go(e);drag(e,(dx,dy,ev)=>go(ev))});
  // S Pen hover cursor
  const hov=$('#hov');let lastH=null;
  tl.addEventListener('pointermove',e=>{if(e.pointerType!=='pen'||e.buttons||ui.penHover===false){if(hov.style.display==='block'&&e.pointerType==='pen'&&e.buttons)hov.style.display='none';return}
    const r=tl.getBoundingClientRect(),x=e.clientX-r.left;if(x<HEADW){hov.style.display='none';return}const b=Math.max(0,beatAtX(e.clientX));
    hov.style.display='block';hov.style.left=x+'px';hov.firstElementChild.textContent=`${Math.floor(b/4)+1}.${Math.floor(b%4)+1}`;
    const cl=e.target.closest&&e.target.closest('.clip');if(cl!==lastH){lastH&&lastH.classList.remove('hov');cl&&cl.classList.add('hov');lastH=cl}});
  tl.addEventListener('pointerleave',()=>{hov.style.display='none';lastH&&lastH.classList.remove('hov');lastH=null});
}
function viewBeats(){if(ui.focus)return ui.focus.end-ui.focus.start+8;return songBeats()}
let ovT=0;
function drawOverview(){
  const cv=$('#ovw');if(!cv||!S)return;const dpr=devicePixelRatio||1,W=cv.clientWidth,H=cv.clientHeight;if(!W)return;
  if(cv.width!==Math.round(W*dpr)||cv.height!==Math.round(H*dpr)){cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr)}
  const g=cv.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,W,H);
  const F=ui.focus,vo=viewVo(),B=viewBeats(),tr=F?S.tracks.filter(t=>F.tracks.includes(t.id)):S.tracks,n=Math.max(1,tr.length),rh=(H-4)/n,sx=W/B;
  (S.sections||[]).forEach(s=>{g.fillStyle=s.color;g.globalAlpha=.22;g.fillRect((s.start-vo)*sx,0,(s.end-s.start)*sx,H)});g.globalAlpha=.85;
  S.clips.forEach(c=>{const i=tr.findIndex(t=>t.id===c.trackId);if(i<0)return;g.fillStyle=tr[i].color;g.fillRect((c.start-vo)*sx,2+i*rh,Math.max(1,c.duration*sx-1),Math.max(1,rh-1))});g.globalAlpha=1;
  const tl=$('#tl');if(tl){const vw=(tl.clientWidth-HEADW)/ui.ppb,v0=tl.scrollLeft/ui.ppb;g.fillStyle='rgba(255,255,255,.10)';g.fillRect(v0*sx,0,vw*sx,H);g.strokeStyle='rgba(255,255,255,.8)';g.lineWidth=1.5;g.strokeRect(v0*sx+.75,.75,Math.max(4,vw*sx-1.5),H-1.5)}
  g.fillStyle='#E6EAF0';g.fillRect((curPos()-vo)*sx,0,1.5,H);
}

/* ---------- sections ---------- */
const SEC_NAMES=['Intro','Verse','Pre-chorus','Chorus','Verse 2','Chorus 2','Bridge','Final chorus','Outro'];
const SEC_COLORS=['#9747FF','#4FB3F6','#1FC77E','#F1B732','#FF8A3D','#E356E3','#B3FF00','#FF5555'];
const secOf=id=>(S.sections||[]).find(s=>s.id===id);
function addSection(lo,hi,name){
  S.sections=S.sections||[];
  S.sections=S.sections.filter(s=>!(s.start>=lo&&s.end<=hi)).map(s=>{if(s.start<lo&&s.end>lo)s.end=lo;else if(s.start<hi&&s.end>hi)s.start=hi;return s}).filter(s=>s.end>s.start);
  const n=S.sections.length,s={id:uid(),name:name||SEC_NAMES[n%SEC_NAMES.length],start:lo,end:hi,color:SEC_COLORS[n%SEC_COLORS.length]};
  S.sections.push(s);S.sections.sort((a,b)=>a.start-b.start);return s;
}
function splitAt(at,tids){S.clips.slice().forEach(c=>{if((!tids||tids.includes(c.trackId))&&c.start<at-1e-6&&c.start+c.duration>at+1e-6)splitClip(c,at)})}
function shiftFrom(at,by){
  S.clips.forEach(c=>{if(c.start>=at-1e-6)c.start=Math.max(0,c.start+by)});
  (S.sections||[]).forEach(s=>{if(s.start>=at-1e-6){s.start+=by;s.end+=by}else if(s.end>at+1e-6)s.end=Math.max(s.start+1,s.end+by)});
  if(S.loopStart>=at-1e-6){S.loopStart=Math.max(0,S.loopStart+by);S.loopEnd=Math.max(S.loopStart+1,S.loopEnd+by)}else if(S.loopEnd>at)S.loopEnd=Math.max(S.loopStart+1,S.loopEnd+by);
}
function dupSection(s){
  const len=s.end-s.start;splitAt(s.start);splitAt(s.end);
  const inside=S.clips.filter(c=>c.start>=s.start-1e-6&&c.start<s.end-1e-6);
  shiftFrom(s.end,len);inside.forEach(c=>{const n=cloneClip(c);n.start=c.start+len;delete n.lyrics;S.clips.push(n)});
  const ns={...s,id:uid(),name:/\d$/.test(s.name)?s.name.replace(/\d+$/,d=>+d+1):s.name+' 2',start:s.end,end:s.end+len};
  S.sections.push(ns);S.sections.sort((a,b)=>a.start-b.start);return ns;
}
function deleteBars(s){
  const len=s.end-s.start;splitAt(s.start);splitAt(s.end);
  S.clips=S.clips.filter(c=>!(c.start>=s.start-1e-6&&c.start<s.end-1e-6));S.sections=S.sections.filter(x=>x!==s);shiftFrom(s.end,-len);
  if(S.selClip&&!clipOf(S.selClip))S.selClip=null;
}

/* ---------- Focus: lift a section into its own workspace, then put it back ---------- */
function enterFocus(start,end,name,tids){
  if(ui.focus)exitFocus(false);
  start=Math.max(0,start);if(end<=start)return;
  const touched=S.tracks.filter(t=>S.clips.some(c=>c.trackId===t.id&&c.start<end&&c.start+c.duration>start)).map(t=>t.id);
  tids=(tids&&tids.length?tids:touched.length?touched:S.tracks.map(t=>t.id)).filter(id=>trackOf(id));
  const from=sectionRect(start,end),snap=JSON.stringify(S);
  splitAt(start,tids);splitAt(end,tids);
  ui.focus={start,end,name:name||`Bars ${bar(start)}–${barEnd(end)}`,tracks:tids,snap,solo:true,prev:{loop:S.loop,ls:S.loopStart,le:S.loopEnd,ppb:ui.ppb,sl:$('#tl').scrollLeft,st:$('#tl').scrollTop,rowh:ui.rowh}};
  S.loop=true;S.loopStart=start;S.loopEnd=end;if(playing)relocate(start);else S.pos=start;
  const tl=$('#tl'),avail=tl.clientHeight-50;ui.rowh=clamp(Math.floor(avail/Math.max(1,tids.length))-1,ui.rowh,130);
  closeFM();renderTL();renderFbar();S.tracks.forEach(applyT);
  ui.ppb=clamp((tl.clientWidth-HEADW)*.9/(end-start),ZMIN,ZMAX);applyZoomVars();tl.scrollLeft=0;tl.scrollTop=0;drawOverview();
  ghostFly(from,$('#work').getBoundingClientRect());
  save();toast('Focus: edit freely — Done puts it back in place');
}
function exitFocus(cancel){
  const F=ui.focus;if(!F)return;const to=()=>sectionRect(F.start,F.end);
  if(cancel){S=JSON.parse(F.snap);syncGraphs();ensureBuffers()}
  else{S.loop=F.prev.loop;S.loopStart=F.prev.ls;S.loopEnd=F.prev.le}
  ui.focus=null;ui.rowh=F.prev.rowh;ui.ppb=F.prev.ppb;renderAll();renderFbar();
  const tl=$('#tl');tl.scrollLeft=F.prev.sl;tl.scrollTop=F.prev.st;S.tracks.forEach(applyT);drawOverview();
  const st=$('#work').getBoundingClientRect();requestAnimationFrame(()=>ghostFly(st,to()));
  save();toast(cancel?'Cancelled — the section is exactly as it was':`Back in place at bars ${bar(F.start)}–${barEnd(F.end)} with your changes`);
}
function sectionRect(a,b){const tl=$('#tl'),r=tl.getBoundingClientRect(),vo=viewVo(),x0=r.left+HEADW+(a-vo)*ui.ppb-tl.scrollLeft,x1=r.left+HEADW+(b-vo)*ui.ppb-tl.scrollLeft;
  return{left:clamp(x0,r.left,r.right-20),top:r.top+40,width:Math.max(24,clamp(x1,r.left,r.right)-clamp(x0,r.left,r.right-20)),height:Math.max(30,r.height-40)}}
function ghostFly(a,b){if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;const g=document.createElement('div');g.className='ghost';
  Object.assign(g.style,{left:a.left+'px',top:a.top+'px',width:a.width+'px',height:a.height+'px'});document.body.appendChild(g);
  requestAnimationFrame(()=>requestAnimationFrame(()=>Object.assign(g.style,{left:b.left+'px',top:b.top+'px',width:b.width+'px',height:b.height+'px',opacity:'.15'})));setTimeout(()=>g.remove(),380)}
function renderFbar(){
  const fb=$('#fbar'),F=ui.focus;if(!F){fb.hidden=true;fb.innerHTML='';return}fb.hidden=false;
  fb.innerHTML=`<b>${ic('focus','style="width:16px;height:16px;vertical-align:-3px;color:var(--acc2)"')} Focus</b><small>${esc(F.name)} · bars ${bar(F.start)}–${barEnd(F.end)} · ${F.tracks.length} track${F.tracks.length>1?'s':''}</small><span class="sp"></span>
   <div class="seg" style="flex:none"><button data-fb="solo" class="${F.solo?'on':''}">Section only</button><button data-fb="mix" class="${F.solo?'':'on'}">Full mix</button></div>
   <button data-fb="tracks">${ic('sliders','style="width:16px;height:16px"')} Tracks</button><button data-fb="cancel">Cancel</button><button data-fb="done" class="done">${ic('check','style="width:16px;height:16px"')} Done</button>`;
}
function initFbar(){$('#fbar').addEventListener('click',e=>{const b=e.target.closest('[data-fb]');if(!b||!ui.focus)return;const k=b.dataset.fb,F=ui.focus;
  if(k==='solo'||k==='mix'){F.solo=k==='solo';S.tracks.forEach(applyT);renderFbar();return}
  if(k==='tracks'){openFM('ftracks',{},{x:innerWidth,y:0});return}
  if(k==='cancel'){exitFocus(true);return}if(k==='done')exitFocus(false)})}
function focusClip(c){enterFocus(Math.floor(c.start/4)*4,Math.ceil((c.start+c.duration)/4-1e-6)*4,esc(c.name),[c.trackId])}

/* ---------- press, taps & gestures ---------- */
let press=null;
function cancelPress(){if(press){clearTimeout(press.timer);press.dead=true;press=null}}
function startPress(e,kind,data){
  cancelPress();const st={x:e.clientX,y:e.clientY,fired:false,dead:false,id:e.pointerId};
  st.timer=setTimeout(()=>{if(st.dead)return;st.fired=true;ui.noClick=performance.now();try{navigator.vibrate&&navigator.vibrate(12)}catch(_){}openFM(kind,data,{x:st.x,y:st.y})},ui.holdMs||450);
  press=st;return st;
}
const T={k:null,n:0,t:0,x:0,y:0,timer:0};
function tapGesture(kind,key,e,data){
  const now=performance.now(),barrel=!!e._barrel,k=kind+':'+key+(barrel?':b':'');
  const same=T.k===k&&now-T.t<360&&Math.hypot(e.clientX-T.x,e.clientY-T.y)<32;
  T.n=same?T.n+1:1;T.k=k;T.t=now;T.x=e.clientX;T.y=e.clientY;clearTimeout(T.timer);
  const map=gmap(kind),n=T.n,next=barrel?map['p'+(n+1)]:map[n+1];
  const fire=()=>{const act=barrel?map['p'+n]:map[n];if(act&&act!=='none'&&(barrel||n>=2)){runAction(kind,act,data,{gesture:barrel?(n>1?'Pen button double-tap':'Pen button tap'):['','','Double-tap','Triple-tap','Quadruple-tap'][Math.min(n,4)]});if(!next)T.k=null}};
  if(next&&next!=='none'&&n<(barrel?2:4))T.timer=setTimeout(fire,300);else fire();
}
function runAction(kind,act,data,meta={}){
  const say=m=>{if(meta.gesture)toast(meta.gesture+' · '+m)};
  if(kind==='clip'){const c=clipOf(data.id);if(!c)return;const t=trackOf(c.trackId);
    if(act==='edit'){if(t.type==='audio'){say('audio clips have no notes');return}openEditor(c);return}
    if(act==='dup'){const n=cloneClip(c);n.start=c.start+c.duration;if(ui.focus&&n.start+n.duration>ui.focus.end){toast('No room left inside this Focus section');return}S.clips.push(n);S.selClip=n.id;renderTL();save();say('Duplicated');return}
    if(act==='split'){const at=snapB(data.beat!=null?data.beat:curPos());if(splitClip(c,at)){renderTL();save();say('Split at bar '+bar(at)+'.'+(Math.floor(at%4)+1))}else toast('Split point must be inside the clip');return}
    if(act==='delete'){S.clips=S.clips.filter(x=>x!==c);if(S.selClip===c.id)S.selClip=null;renderTL();renderDrawer();save();say('Deleted (Undo brings it back)');if(ui.fm&&ui.fm.data.id===c.id)renderFM();return}
    if(act==='focus'){focusClip(c);return}
    if(act==='quant'){if(c.notes)quantize(c);return}
    if(act==='loopclip'){S.loopStart=c.start;S.loopEnd=c.start+c.duration;S.loop=true;renderTL();if(playing)relocate(c.start);save();say('Looping this clip');return}
    if(act==='copy'){ui.clipboard={clip:cloneClip(c),type:t.type,kit:t.drums&&t.drums.map(p=>p.v)};say('Copied');toast('Copied — hold a lane and pick Paste');if(ui.fm)renderFM();return}
    if(act==='paste'){pasteAt(t,c.start+c.duration);return}
    if(act==='zoom'){zoomTo(c.start,c.start+c.duration);return}
  }
  if(kind==='sec'){const s=secOf(data.id);if(!s)return;
    if(act==='zoom'){zoomTo(s.start,s.end);return}
    if(act==='dupsec'){if(ui.focus){toast('Finish Focus first');return}const n=dupSection(s);renderTL();save();say(`Duplicated "${s.name}" → bars ${bar(n.start)}–${barEnd(n.end)}`);if(!meta.gesture)toast(`Duplicated — the copy starts at bar ${bar(n.start)}`);return}
    if(act==='focus'){enterFocus(s.start,s.end,s.name);return}
    if(act==='loop'){S.loopStart=s.start;S.loopEnd=s.end;S.loop=true;renderTL();if(playing)relocate(s.start);save();say('Looping '+s.name);return}
    if(act==='delbars'){if(ui.focus){toast('Finish Focus first');return}deleteBars(s);renderTL();save();toast(`Deleted bars — later parts moved left (Undo brings them back)`);if(ui.fm&&ui.fm.data.id===s.id)closeFM();return}
    if(act==='rename'){openFM('sec',{id:s.id},null,true);return}
  }
  if(kind==='lane'){const t=trackOf(data.t);if(!t)return;const b=Math.floor(data.beat/4)*4;
    if(act==='newclip'){if(t.type==='audio'){S.selTrack=t.id;openSheet('library','Samples');return}if(ui.focus&&(b<ui.focus.start||b>=ui.focus.end))return;
      const c=newClip(t,b,4);c.loopLen=4;S.clips.push(c);S.selClip=c.id;S.selTrack=t.id;renderTL();renderDrawer();save();say('New clip');if(!meta.gesture)toast('New clip — double-tap it to edit');return}
    if(act==='paste'){pasteAt(t,b);return}
    if(act==='mark'){const s=addSection(b,b+16);renderTL();save();toast(`Marked "${s.name}" bars ${bar(s.start)}–${barEnd(s.end)} — hold it for options`);return}
    if(act==='instrument'){S.selTrack=t.id;setDrawer('inst');return}
  }
}
function pasteAt(t,at){const cb=ui.clipboard;if(!cb){toast('Nothing copied yet — hold a clip and pick Copy');return}
  if(cb.type!==t.type){toast(`That clip is ${cb.type==='synth'?'MIDI':cb.type} — paste it on a matching track`);return}
  const n=cloneClip(cb.clip);if(n.steps)n.steps=mapSteps(n.steps,cb.kit||LEGACY,t);n.trackId=t.id;n.start=at;S.clips.push(n);S.selClip=n.id;renderTL();save();toast('Pasted at bar '+bar(at))}
function markDrag(e,sx){
  if(e.cancelable)e.preventDefault();cancelPress();const q=4,b0=Math.max(0,Math.floor(beatAtX(sx??e.clientX)/q)*q),box=document.createElement('div');box.className='msel';$('#grid').appendChild(box);
  const upd=ev=>{const b=beatAtX(ev.clientX),lo=Math.max(0,Math.min(b0,Math.floor(b/q)*q)),hi=Math.max(b0+q,Math.ceil(b/q)*q);
    box.style.left=`calc(var(--hw) + (${lo} - var(--vo)) * var(--ppb))`;box.style.width=`calc(${hi-lo} * var(--ppb))`;box.innerHTML=`<span>Bars ${bar(lo)}–${barEnd(hi)} · ${(hi-lo)/4} bar${hi-lo>4?'s':''}</span>`;box.dataset.lo=lo;box.dataset.hi=hi};
  upd(e);drag(e,(dx,dy,ev)=>upd(ev),()=>{const lo=+box.dataset.lo,hi=+box.dataset.hi;box.remove();const s=addSection(lo,hi);if(ui.mark){ui.mark=false;renderMark()}renderTL();save();openFM('sec',{id:s.id},{x:e.clientX,y:e.clientY})});
}
function renderMark(){$('#bMark').classList.toggle('on',!!ui.mark);document.body.classList.toggle('marking',!!ui.mark)}
function laneDown(e,tid){
  if(ui.mark)return markDrag(e);
  const beat=beatAtX(e.clientX),st=startPress(e,'lane',{t:tid,beat});let moved=false;
  const mv=ev=>{if(ev.pointerId===e.pointerId&&Math.hypot(ev.clientX-st.x,ev.clientY-st.y)>9){moved=true;cancelPress()}};
  const up=ev=>{if(ev.pointerId!==e.pointerId)return;removeEventListener('pointermove',mv);removeEventListener('pointerup',up);removeEventListener('pointercancel',up);
    const fired=st.fired;if(press===st)cancelPress();if(fired||moved||ev.type==='pointercancel')return;
    if(S.selTrack!==tid||S.selClip){S.selTrack=tid;S.selClip=null;renderTL();renderDrawerSoft();renderRails()}
    tapGesture('lane',tid+':'+Math.floor(beat/4),e,{t:tid,beat})};
  addEventListener('pointermove',mv);addEventListener('pointerup',up);addEventListener('pointercancel',up);
}
function secDown(e,el){
  e.preventDefault();const id=el.dataset.sec,st=startPress(e,'sec',{id});let moved=false;
  if(ui.mark)return markDrag(e);
  drag(e,(dx,dy)=>{if(Math.hypot(dx,dy)>9){moved=true;cancelPress()}},ev=>{const fired=st.fired;if(press===st)cancelPress();if(fired||moved)return;
    const s=secOf(id);if(!s)return;if(!e._barrel){relocate(s.start);S.pos=s.start}tapGesture('sec',id,e,{id})});
}
function headDown(e,tid){const st=startPress(e,'head',{t:tid});const up=()=>{removeEventListener('pointerup',up);removeEventListener('pointercancel',up);if(press===st)cancelPress()};addEventListener('pointerup',up);addEventListener('pointercancel',up)}
function renderDrawerSoft(){if(ui.dOpen&&ui.d!=='lyr'&&ui.d!=='plug')renderDrawer()}

/* ---------- floating hold menu ---------- */
const fbtn=(a,icn,l,cls='')=>`<button data-fa="${a}" class="${cls}">${ic(icn)}${l}</button>`;
function openFM(kind,data,at,focusName){
  ui.fm={kind,data};renderFM(focusName);const fm=$('#fm');fm.hidden=false;
  const W=fm.offsetWidth,H=fm.offsetHeight,st=$('#work').getBoundingClientRect();let x,y;
  if(ui.fmPos){x=ui.fmPos.x*innerWidth;y=ui.fmPos.y*innerHeight}
  else{const right=!at||at.x<st.left+st.width/2;x=right?st.right-W-10:st.left+10;y=st.top+(ui.focus?44:50)}
  fm.style.left=clamp(x,4,innerWidth-W-4)+'px';fm.style.top=clamp(y,4,innerHeight-H-4)+'px';markHeld();
}
function closeFM(){ui.fm=null;$('#fm').hidden=true;clearHeld()}
function clearHeld(){$$('.held').forEach(x=>x.classList.remove('held'));$$('.lanehl').forEach(x=>x.remove())}
function markHeld(){clearHeld();const f=ui.fm;if(!f)return;
  if(f.kind==='clip'){const el=$(`.clip[data-c="${f.data.id}"]`);el&&el.classList.add('held')}
  else if(f.kind==='sec'){const el=$(`.sec[data-sec="${f.data.id}"]`);el&&el.classList.add('held')}
  else if(f.kind==='lane'){const ln=$(`.row[data-t="${f.data.t}"] .lane`);if(ln){const b=Math.floor(f.data.beat/4)*4,d=document.createElement('div');d.className='lanehl';d.style.left=`calc((${b} - var(--vo)) * var(--ppb))`;d.style.width=`calc(4 * var(--ppb))`;ln.appendChild(d)}}}
function renderFM(focusName){
  const f=ui.fm;if(!f)return;let title='',sub='',h='';
  if(f.kind==='clip'){const c=clipOf(f.data.id);
    if(!c){title='Clip';h=`<p>Deleted.</p>${fbtn('undo','undo','Undo','wide')}`}
    else{const t=trackOf(c.trackId);title=esc(c.name);sub=`${esc(t.name)} · bars ${bar(c.start)}–${barEnd(c.start+c.duration)}`;
      h=(t.type!=='audio'?fbtn('edit','edit','Edit notes'):'')+fbtn('dup','copy','Duplicate')+fbtn('split','splice','Split here')+fbtn('focus','focus','Focus')+fbtn('copy','copy','Copy')+(ui.clipboard?fbtn('paste','paste','Paste after'):'')+(c.notes?fbtn('quant','quant','Quantize'):'')+fbtn('loopclip','loop','Loop it')+fbtn('zoom','search','Zoom to')+fbtn('delete','trash','Delete','del')+
       `<input class="in" data-fr="clip" value="${esc(c.name)}" maxlength="40" aria-label="Clip name">`}}
  else if(f.kind==='sec'){const s=secOf(f.data.id);
    if(!s){title='Section';h='<p>That section is gone.</p>'+fbtn('undo','undo','Undo','wide')}
    else{title=esc(s.name);sub=`Section · bars ${bar(s.start)}–${barEnd(s.end)} (${(s.end-s.start)/4} bars)`;
      h=fbtn('focus','focus','Focus')+fbtn('dupsec','copy','Duplicate')+fbtn('loop','loop','Loop it')+fbtn('zoom','search','Zoom to')+
       `<p>Start ${fbtn('s-','left','')}${fbtn('s+','right','')}&nbsp; End ${fbtn('e-','left','')}${fbtn('e+','right','')}</p>`+
       `<input class="in" data-fr="sec" value="${esc(s.name)}" maxlength="24" aria-label="Section name"><div class="sw">${SEC_COLORS.map(c=>`<button data-scol="${c}" class="${s.color===c?'on':''}" style="--c:${c}" aria-label="Color"></button>`).join('')}</div>`+
       fbtn('unmark','x','Remove marker')+fbtn('delbars','trash','Delete bars','del')}}
  else if(f.kind==='lane'){const t=trackOf(f.data.t);if(t){const b=Math.floor(f.data.beat/4)*4;title=esc(t.name);sub=`Empty space · bar ${bar(b)}`;
      h=fbtn('newclip','plus',t.type==='audio'?'Add a loop':'New clip')+fbtn('paste','paste','Paste')+fbtn('mark','mark','Mark 4 bars')+fbtn('instrument',t.type==='audio'?'wave':'keys','Instrument')+fbtn('effects','sliders','Effects')+fbtn('topts','gear','Track options')}}
  else if(f.kind==='head'){const t=trackOf(f.data.t);if(t){title=esc(t.name);sub=t.type==='audio'?'Audio track':(t.type==='drums'?'Drum track':'Instrument track')+' · '+esc(instName(t));
      h=fbtn('instrument','keys','Instrument')+fbtn('effects','sliders','Effects')+fbtn('tdup','copy','Duplicate')+fbtn('tmute','mute',t.muted?'Unmute':'Mute')+fbtn('tsolo','solo',t.soloed?'Unsolo':'Solo')+fbtn('tdel','trash','Delete track','del')+
       `<input class="in" data-fr="track" value="${esc(t.name)}" maxlength="28" aria-label="Track name"><div class="sw">${PALETTE.map(c=>`<button data-tcol="${c}" class="${t.color===c?'on':''}" style="--c:${c}" aria-label="Color"></button>`).join('')}</div>`}}
  else if(f.kind==='ruler'){const b=Math.floor(f.data.beat/4)*4;title='Timeline';sub='Bar '+bar(b);
    h=fbtn('rmark','mark','Mark 4 bars')+fbtn('rmark8','mark','Mark 8 bars')+fbtn('rloop','loop','Loop 4 bars')+fbtn('rfit','search','Fit song')}
  else if(f.kind==='ftracks'){const F=ui.focus;title='Tracks in Focus';sub=F?esc(F.name):'';
    h=F?S.tracks.map(t=>`<button data-ftk="${t.id}" class="wide" style="border-left:4px solid ${t.color}">${ic(F.tracks.includes(t.id)?'check':'plus')}${esc(t.name)}</button>`).join(''):'<p>Focus is closed.</p>'}
  $('#fmt').innerHTML=`${title}<small>${sub}</small>`;$('#fmx').innerHTML=ic('x');$('#fmb').innerHTML=h;
  if(focusName){const i=$('#fmb input');i&&(i.focus(),i.select())}
}
function initFM(){
  $('#fmx').onclick=closeFM;addEventListener('keydown',e=>{if(e.key==='Escape'&&ui.fm)closeFM()});
  $('#fmh').addEventListener('pointerdown',e=>{if(e.target.closest('#fmx'))return;e.preventDefault();const fm=$('#fm'),r=fm.getBoundingClientRect();
    drag(e,(dx,dy)=>{fm.style.left=clamp(r.left+dx,0,innerWidth-r.width)+'px';fm.style.top=clamp(r.top+dy,0,innerHeight-40)+'px'},()=>{const q=fm.getBoundingClientRect();ui.fmPos={x:q.left/innerWidth,y:q.top/innerHeight};saveUI()})});
  const b=$('#fmb');
  b.addEventListener('click',e=>{const f=ui.fm;if(!f)return;const x=e.target.closest('button');if(!x)return;const a=x.dataset.fa;
    if(x.dataset.scol){const s=secOf(f.data.id);s.color=x.dataset.scol;renderTL();renderFM();save();return}
    if(x.dataset.tcol){const t=trackOf(f.data.t);t.color=x.dataset.tcol;renderTL();renderFM();save();return}
    if(x.dataset.ftk){const F=ui.focus;if(!F)return;const id=x.dataset.ftk;if(F.tracks.includes(id)){if(F.tracks.length<2){toast('Keep at least one track');return}F.tracks=F.tracks.filter(z=>z!==id)}else{F.tracks.push(id);splitAt(F.start,[id]);splitAt(F.end,[id])}
      S.tracks.forEach(applyT);renderTL();renderFbar();renderFM();return}
    if(!a)return;
    if(a==='undo'){undo();renderFM();return}
    if(f.kind==='clip'){if(a==='paste'){const c=clipOf(f.data.id);c&&pasteAt(trackOf(c.trackId),c.start+c.duration);return}runAction('clip',a,f.data);renderFM();markHeld();return}
    if(f.kind==='sec'){const s=secOf(f.data.id);if(!s)return;
      if(/^[se][+-]$/.test(a)){const d=a[1]==='+'?4:-4;if(a[0]==='s')s.start=clamp(s.start+d,0,s.end-4);else s.end=Math.max(s.start+4,s.end+d);renderTL();renderFM();save();return}
      if(a==='unmark'){S.sections=S.sections.filter(x=>x!==s);closeFM();renderTL();save();toast('Marker removed — the music is untouched');return}
      if(a==='delbars'){twoTap('delbars',x,()=>runAction('sec','delbars',f.data));return}
      runAction('sec',a,f.data);if(ui.fm)renderFM();markHeld();return}
    if(f.kind==='lane'||f.kind==='head'){const t=trackOf(f.data.t);if(!t)return;
      if(a==='effects'){S.selTrack=t.id;ui.fxT=null;setDrawer('fx');return}
      if(a==='topts'){S.selTrack=t.id;openSheet('track');return}
      if(a==='tmute'||a==='tsolo'){t[a==='tmute'?'muted':'soloed']=!t[a==='tmute'?'muted':'soloed'];S.tracks.forEach(applyT);renderTL();renderFM();save();return}
      if(a==='tdup'){S.selTrack=t.id;dupTrack(t);renderFM();return}
      if(a==='tdel'){twoTap('tdel2',x,()=>{delTrack(t);closeFM()});return}
      runAction('lane',a,f.data);if(ui.fm)renderFM();return}
    if(f.kind==='ruler'){const b0=Math.floor(f.data.beat/4)*4;
      if(a==='rmark'||a==='rmark8'){const s=addSection(b0,b0+(a==='rmark'?16:32));renderTL();save();openFM('sec',{id:s.id});return}
      if(a==='rloop'){S.loopStart=b0;S.loopEnd=b0+16;S.loop=true;renderTL();save();return}
      if(a==='rfit'){zoomFit();return}}
  });
  b.addEventListener('input',e=>{const f=ui.fm,el=e.target;if(!f||!el.dataset.fr)return;const v=safeText(el.value,40);
    if(el.dataset.fr==='clip'){const c=clipOf(f.data.id);if(c){c.name=v||'Clip';renderTLsoon();save()}}
    if(el.dataset.fr==='sec'){const s=secOf(f.data.id);if(s){s.name=v||'Section';renderTLsoon();save()}}
    if(el.dataset.fr==='track'){const t=trackOf(f.data.t);if(t){t.name=v||'Track';renderTLsoon();save()}}});
}
function dupTrack(t){const n=JSON.parse(JSON.stringify(t));n.id=uid();n.name=t.name+' copy';(n.chain||[]).forEach(s=>s.u=uid());S.tracks.splice(S.tracks.indexOf(t)+1,0,n);S.clips.filter(c=>c.trackId===t.id).forEach(c=>{const cc=cloneClip(c);cc.trackId=n.id;S.clips.push(cc)});if(RT)buildGraph(RT,n);S.selTrack=n.id;renderAll();save()}
function delTrack(t){S.clips=S.clips.filter(c=>c.trackId!==t.id);S.tracks=S.tracks.filter(z=>z!==t);dropGraph(t.id);if(S.selClip&&!clipOf(S.selClip))S.selClip=null;S.selTrack=S.tracks[0]?S.tracks[0].id:null;if(ui.focus){ui.focus.tracks=ui.focus.tracks.filter(x=>x!==t.id);if(!ui.focus.tracks.length)exitFocus(false)}renderAll();save();toast('Track deleted (Undo brings it back)');audit('track.delete',{type:t.type})}

/* ---------- plugin engine glue ---------- */
const plugEnv=E=>({bpm:()=>S.bpm,dsp:!!E.dsp,offline:!!E.offline});
function wireChain(E,slots,inN,outN,prev){
  (prev||[]).forEach(x=>{try{x.fx.output.disconnect()}catch(e){}try{x.fx.stop&&x.fx.stop()}catch(e){}});try{inN.disconnect()}catch(e){}
  const list=[];let n=inN;list.pending=false;
  (slots||[]).forEach(sl=>{if(!sl.on)return;const fx=createFx(E.ctx,sl.id,sl.p,plugEnv(E));if(!fx)return;if(fx.pending)list.pending=true;n.connect(fx.input);n=fx.output;list.push({u:sl.u,fx})});
  n.connect(outN);return list;
}
function rebuildChain(E,t){const g=E&&E.nodes[t.id];if(!g)return;g.chain=wireChain(E,t.chain,g.insIn,g.insOut,g.chain)}
function rebuildMaster(E){if(!E||!E.mIn)return;E.mchain=wireChain(E,S.mchain,E.mIn,E.mOut,E.mchain)}
function rebuildInst(E,t){const g=E&&E.nodes[t.id];if(!g)return;if(g.inst){try{g.inst.stop&&g.inst.stop()}catch(e){}try{g.inst.output.disconnect()}catch(e){}}g.inst=null;g.instPending=false;
  if(t.type==='audio'||!t.inst)return;g.inst=createInst(E.ctx,g.input,t.inst.id,t.inst.p,plugEnv(E));g.instPending=!!(g.inst&&g.inst.pending)}
function liveRebuild(t){if(t.id==='__master'){rebuildMaster(RT);return}if(RT&&RT.nodes[t.id]){rebuildInst(RT,t);rebuildChain(RT,t)}}
function fxInstance(u){if(!RT)return null;const m=(RT.mchain||[]).find(x=>x.u===u);if(m)return m.fx;for(const id in RT.nodes){const g=RT.nodes[id];const x=g.chain&&g.chain.find(z=>z.u===u);if(x)return x.fx}return null}
const instId=t=>t.inst?t.inst.id:'classic';
const instName=t=>t.inst&&PLUG[t.inst.id]?PLUG[t.inst.id].name:(t.type==='drums'?'Classic kit':'Classic synth')+(t.preset?' · '+t.preset:'');
const mkSlot=x=>({u:uid(),id:x.id,on:true,p:cleanParams(x.id,{...defaultsOf(x.id),...(x.p||{})}),pre:x.pre||''});
function setInst(t,id,pre){
  if(id==='classic'){delete t.inst;if(t.type==='synth'){t.preset=SYN_PRESETS[t.preset]?t.preset:'Grand Piano';Object.assign(t.synth,SYN_PRESETS[t.preset])}else{t.preset=KIT_PRESETS[t.preset]?t.preset:'Hip-Hop Kit';Object.assign(t.kit,KIT_PRESETS[t.preset])}}
  else{t.inst={id,p:pre?presetParams(id,pre)||defaultsOf(id):defaultsOf(id)};t.preset=pre||Object.keys(PLUG[id].presets||{})[0]||PLUG[id].name;if(!pre&&PLUG[id].presets){const p0=presetParams(id,t.preset);if(p0)t.inst.p=p0}}
  liveRebuild(t);
}
function fxTarget(){if(ui.fxT==='master')return{id:'__master',name:'Master bus',color:'#A74FFF',type:'master',chain:S.mchain};return curTrack()}
function slotOwner(u){if(S.mchain.some(s=>s.u===u))return{id:'__master',name:'Master bus',type:'master',chain:S.mchain};return S.tracks.find(t=>(t.chain||[]).some(s=>s.u===u))}
function addFx(id,target){const t=target||fxTarget();if(!t){toast('Add a track first');return}const sl=mkSlot({id});t.chain.push(sl);if(t.id==='__master')rebuildMaster(RT);else{rebuildChain(RT,t);S.selTrack=t.id}ui.openSlot=sl.u;ui.fxT=t.id==='__master'?'master':null;save();toast(`${PLUG[id].name} added to ${t.name}`);return sl}
function useInst(id){const sp=PLUG[id],cur=curTrack();let t=cur;
  if(!t||t.type!==sp.type){t=newTrack(sp.type,sp.name,PALETTE[S.tracks.length%PALETTE.length]);S.tracks.push(t);if(RT)buildGraph(RT,t);S.selTrack=t.id;toast(`New ${sp.name} track — double-tap its lane to add a clip`)}else toast(`${sp.name} is now playing ${t.name}`);
  setInst(t,id);renderAll();save();setDrawer('inst')}
function applyPackage(pk){
  if(pk.for.length===1&&pk.for[0]==='master'){S.mchain=pk.chain.map(mkSlot);rebuildMaster(RT);ui.fxT='master';save();renderAll();toast(`${pk.name} on the master bus — tweak it in Effects`);return}
  let t=curTrack();
  if(pk.inst&&PLUG[pk.inst.id]){const ty=PLUG[pk.inst.id].type;if(!t||t.type!==ty){t=newTrack(ty,pk.name,PALETTE[S.tracks.length%PALETTE.length]);S.tracks.push(t);if(RT)buildGraph(RT,t);S.selTrack=t.id}
    t.inst={id:pk.inst.id,p:cleanParams(pk.inst.id,{...defaultsOf(pk.inst.id),...pk.inst.p})};t.preset=pk.name}
  else if(!t){toast('Add a track first');return}
  t.chain=pk.chain.map(mkSlot);liveRebuild(t);ui.fxT=null;S.selTrack=t.id;save();renderAll();
  toast(`${pk.name} applied to ${t.name} — every knob is editable in Effects (Undo to go back)`);
}
let myPk=[];
function loadPk(){try{const a=JSON.parse(localStorage.getItem(PKS));if(Array.isArray(a))myPk=a.slice(0,100).filter(x=>x&&typeof x==='object').map(x=>({id:safeId(x.id)||uid(),name:safeText(x.name,40)||'My package',for:(Array.isArray(x.for)?x.for:[]).filter(k=>TARGETS.some(t=>t.k===k)),vibes:[],desc:safeText(x.desc,120),mine:true,
  inst:x.inst&&PLUG[x.inst.id]&&PLUG[x.inst.id].kind==='inst'?{id:x.inst.id,p:cleanParams(x.inst.id,x.inst.p)}:undefined,chain:(Array.isArray(x.chain)?x.chain:[]).slice(0,12).filter(s=>s&&PLUG[s.id]&&PLUG[s.id].kind==='fx').map(s=>({id:s.id,p:cleanParams(s.id,s.p)}))}))}catch(e){myPk=[]}}
function savePk(){try{localStorage.setItem(PKS,JSON.stringify(myPk.map(({mine,...x})=>x)))}catch(e){toast('Phone storage is full')}}
function guessTarget(t){if(t.id==='__master')return'master';if(t.type==='drums')return'drums';const n=(t.name+' '+instName(t)).toLowerCase();
  for(const[k,re]of[['vocal',/vox|vocal|voice|sing/],['acoustic',/acoustic|nylon|folk/],['electric',/guitar|gtr|electric/],['bass',/bass|808|sub/],['pad',/pad|string|choir|atmos/],['keys',/piano|keys|rhodes|organ|ep|grand|tines/]])if(re.test(n))return k;return t.type==='audio'?'vocal':'synth'}
function chainToPk(t,name){return{id:uid(),name:name||`${t.name} chain`,for:[guessTarget(t)],vibes:[],desc:'Saved from '+t.name+' on '+new Date().toLocaleDateString(),mine:true,inst:t.inst?{id:t.inst.id,p:{...t.inst.p}}:undefined,chain:t.chain.map(s=>({id:s.id,p:{...s.p}}))}}

/* ---------- plugin UI: knobs & faceplates ---------- */
const normOf=(x,v)=>clamp(x.log?Math.log(v/x.min)/Math.log(x.max/x.min):(v-x.min)/(x.max-x.min),0,1);
function valOf(x,n){let v=x.log?x.min*(x.max/x.min)**n:x.min+n*(x.max-x.min);if(x.step===1)return Math.round(v);const a=Math.abs(v);return a>=100?Math.round(v):a>=10?Math.round(v*10)/10:Math.round(v*1000)/1000}
function fmtPV(x,v){
  if(x.opts)return x.opts[v]||'';const u=x.unit;
  if(u==='Hz')return v>=1000?(v/1000).toFixed(v>=10000?0:1)+'k':Math.round(v)+'';
  if(u==='dB')return(v>0?'+':'')+(+v).toFixed(1);if(u==='%')return Math.round(v*100)+'%';
  if(u==='ms')return v<1?v.toFixed(2)+'ms':Math.round(v)+'ms';if(u==='s')return v<1?Math.round(v*1000)+'ms':v.toFixed(v<10?2:1)+'s';
  if(u==='st')return(v>0?'+':'')+v+'st';if(u==='ct')return(v>0?'+':'')+Math.round(v)+'¢';if(u==='x')return(+v).toFixed(2)+'×';
  return Math.abs(v)<10&&x.step!==1?(+v).toFixed(1):Math.round(v)+'';
}
function knobHTML(x,v){return`<div class="kn" data-k="${x.k}" style="--n:${normOf(x,v).toFixed(3)}" role="slider" aria-label="${esc(x.label)}" aria-valuetext="${fmtPV(x,v)}"><div class="kd"></div><b>${esc(x.label)}</b><output>${fmtPV(x,v)}</output></div>`}
function optHTML(x,v){const short=x.opts.length<=4&&x.opts.every(o=>o.length<=9);
  return`<div class="kopt"><b>${esc(x.label)}</b>${short?`<div class="seg">${x.opts.map((o,i)=>`<button data-ko="${x.k}" data-v="${i}" class="${v===i?'on':''}">${esc(o)}</button>`).join('')}</div>`:`<select data-ks="${x.k}" aria-label="${esc(x.label)}">${x.opts.map((o,i)=>`<option value="${i}"${v===i?' selected':''}>${esc(o)}</option>`).join('')}</select>`}</div>`}
const knobsHTML=(ps,p)=>`<div class="knobs">${ps.map(x=>x.opts?optHTML(x,p[x.k]):knobHTML(x,p[x.k])).join('')}</div>`;
function faceHTML(sp,p,key,cur){
  let h=`<div class="face" style="--pc:${sp.color}" data-pk="${key}"><div class="fhd"><span class="gl">${sp.glyph}</span><b>${sp.name}</b><select class="ppre" aria-label="${sp.name} presets"><option value="">${cur&&sp.presets&&sp.presets[cur]?esc(cur):'Presets…'}</option><option value="__default">Default</option>${Object.keys(sp.presets||{}).map(n=>`<option value="${esc(n)}">${esc(n)}</option>`).join('')}</select></div><div class="fbd">`;
  if(sp.ui==='eq'){const bi=ui.eqBand||0,B=EQ_BANDS[bi];h+=`<canvas class="peq" data-peq="${key}" aria-label="EQ curve: drag a dot"></canvas><div class="bandsel">${EQ_BANDS.map((b,i)=>`<button data-band="${i}" class="${bi===i?'on':''}" style="--c:${b.col}">${b.label}</button>`).join('')}</div>`+knobsHTML(sp.params.filter(x=>[B.f,B.g,B.q].includes(x.k)||x.k==='out'),p)}
  else{if(sp.ui==='comp')h+=`<div class="grl"><span>Gain reduction</span><span data-grv="${key}">0.0 dB</span></div><div class="grm"><i data-gr="${key}"></i></div>`;
    const gs={};sp.params.forEach(x=>{(gs[x.g||'']=gs[x.g||'']||[]).push(x)});Object.entries(gs).forEach(([g,ps])=>{h+=`<div class="kgrp">${g?`<h4>${esc(g)}</h4>`:''}${knobsHTML(ps,p)}</div>`})}
  return h+`<p class="hint" style="margin:6px 2px 0;font-size:11.5px">${esc(sp.desc)} <i>Style: ${esc(sp.style)}.</i></p></div></div>`;
}
function plugCtx(key){
  if(key==='inst'){const t=curTrack();if(!t||!t.inst)return null;const sp=PLUG[t.inst.id];return{sp,p:t.inst.p,setAll(p,name){t.inst.p=p;t.preset=name||t.preset;liveRebuild(t)},live(k){const g=RT&&RT.nodes[t.id];g&&g.inst&&g.inst.set(k,t.inst.p[k],t.inst.p)}}}
  const u=key.slice(5),o=slotOwner(u),sl=o&&o.chain.find(s=>s.u===u);if(!sl)return null;const sp=PLUG[sl.id];
  return{sp,p:sl.p,sl,setAll(p,name){sl.p=p;sl.pre=name||'';liveRebuild(o)},live(k){const f=fxInstance(u);f&&f.set(k,sl.p[k],sl.p)}};
}
let kLast={k:null,t:0};
function knobDown(e,kn){
  e.preventDefault();const face=kn.closest('[data-pk]'),ctx=plugCtx(face.dataset.pk);if(!ctx)return;const x=ctx.sp.params.find(q=>q.k===kn.dataset.k),n0=normOf(x,ctx.p[x.k]),now=performance.now();
  const set=n=>{const v=valOf(x,clamp(n,0,1));ctx.p[x.k]=v;ctx.live(x.k);kn.style.setProperty('--n',normOf(x,v).toFixed(3));kn.querySelector('output').textContent=fmtPV(x,v);kn.setAttribute('aria-valuetext',fmtPV(x,v));if(ctx.sp.ui==='eq')drawPEQ(face.querySelector('.peq'),true)};
  if(kLast.k===kn&&now-kLast.t<320){set(normOf(x,x.def));save();kLast={k:null,t:0};return}kLast={k:kn,t:now};
  const sens=e.pointerType==='pen'?420:170;drag(e,(dx,dy)=>set(n0+(-dy+dx*.35)/sens),save);
}
const peqCache=new WeakMap();
const accOf=el=>(getComputedStyle(el).getPropertyValue('--acc').trim()||'#FFFFFF');
function gridEQ(g,W,H,xf,yd,dbs){g.fillStyle='#16171B';g.fillRect(0,0,W,H);g.strokeStyle='#2A2B30';g.lineWidth=1;g.font='500 9px "Lato",sans-serif';g.fillStyle='#5C5C5C';
  [30,50,100,200,500,1000,2000,5000,10000].forEach(fr=>{const x=Math.round(xf(fr))+.5;g.beginPath();g.moveTo(x,0);g.lineTo(x,H);g.stroke();if([100,1000,10000].includes(fr))g.fillText(fr>=1000?fr/1000+'k':fr,x+3,H-4)});
  dbs.forEach(d=>{const y=Math.round(yd(d))+.5;g.beginPath();g.moveTo(0,y);g.lineTo(W,y);g.stroke();g.fillText((d>0?'+':'')+d,3,y-2)});g.strokeStyle='#34353B';g.beginPath();g.moveTo(0,Math.round(H/2)+.5);g.lineTo(W,Math.round(H/2)+.5);g.stroke()}
function curveEQ(g,W,H,n,yAt,acc){g.beginPath();for(let i=0;i<n;i++){const x=i/(n-1)*W,y=yAt(i);i?g.lineTo(x,y):g.moveTo(x,y)}g.strokeStyle=acc;g.lineWidth=2;g.lineJoin='round';g.shadowColor='rgba(255,255,255,.45)';g.shadowBlur=8;g.stroke();g.shadowBlur=0;
  g.lineTo(W,H);g.lineTo(0,H);g.closePath();const fg=g.createLinearGradient(0,0,0,H);fg.addColorStop(0,acc+'55');fg.addColorStop(1,acc+'00');g.fillStyle=fg;g.fill()}
function nodeEQ(g,x,y,col,sel){g.beginPath();g.arc(x,y,sel?8:6,0,7);g.fillStyle=col;g.fill();g.lineWidth=sel?2:1.5;g.strokeStyle=sel?'#FFFFFF':'#16171B';g.stroke();if(sel){g.beginPath();g.arc(x,y,13,0,7);g.strokeStyle=col+'55';g.lineWidth=1;g.stroke()}}
function drawPEQ(cv,recalc){
  if(!cv)return;const ctx=plugCtx(cv.dataset.peq);if(!ctx)return;const p=ctx.p,dpr=devicePixelRatio||1,W=cv.clientWidth,H=cv.clientHeight;if(!W)return;
  if(cv.width!==Math.round(W*dpr)){cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr)}const g=cv.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,W,H);
  const xf=fr=>Math.log(fr/20)/Math.log(1000)*W,yd=db=>H/2-db/20*(H/2-12);
  gridEQ(g,W,H,xf,yd,[-18,-12,-6,6,12,18]);
  // live spectrum
  const fx=fxInstance(cv.dataset.peq.slice(5));if(fx&&fx.an&&playing){const an=fx.an,bins=an.frequencyBinCount,d=drawPEQ.buf&&drawPEQ.buf.length===bins?drawPEQ.buf:(drawPEQ.buf=new Float32Array(bins));an.getFloatFrequencyData(d);const sr=an.context.sampleRate;
    g.beginPath();g.moveTo(0,H);for(let x=0;x<W;x+=2){const fr=20*1000**(x/W),i=Math.min(bins-1,Math.round(fr/(sr/2)*bins)),db=d[i];g.lineTo(x,H-clamp((db+100)/80,0,1)*H)}g.lineTo(W,H);g.closePath();const sg=g.createLinearGradient(0,0,0,H);sg.addColorStop(0,'rgba(255,255,255,.16)');sg.addColorStop(1,'rgba(255,255,255,.04)');g.fillStyle=sg;g.fill()}
  let tot=peqCache.get(cv);const n=Math.max(64,Math.floor(W/2));
  if(recalc||!tot||tot.length!==n){tot=new Float32Array(n);const fq=new Float32Array(n),mag=new Float32Array(n),ph=new Float32Array(n),oc=eqMath();for(let i=0;i<n;i++)fq[i]=20*1000**(i/(n-1));
    EQ_BANDS.forEach(b=>{let fr=p[b.f];if(b.k==='hp'&&fr<=21)return;if(b.k==='lp'&&fr>=19900)return;const q=oc.createBiquadFilter();q.type=b.type;q.frequency.value=fr;if(b.g)q.gain.value=p[b.g];if(b.q)q.Q.value=p[b.q];q.getFrequencyResponse(fq,mag,ph);for(let i=0;i<n;i++)tot[i]+=20*Math.log10(mag[i]||1e-6)});
    for(let i=0;i<n;i++)tot[i]+=p.out;peqCache.set(cv,tot)}
  const acc=accOf(cv);curveEQ(g,W,H,n,i=>yd(clamp(tot[i],-24,24)),acc);
  EQ_BANDS.forEach((b,i)=>{const x=xf(p[b.f]),y=b.g?yd(p[b.g]):H/2,sel=(ui.eqBand||0)===i;if((b.k==='hp'&&p.hp<=21)||(b.k==='lp'&&p.lp>=19900)){g.globalAlpha=.35}nodeEQ(g,x,y,sel?acc:'#939393',sel);g.globalAlpha=1});
  const hd=ui.peqHud;if(hd&&hd.key===cv.dataset.peq){const b=EQ_BANDS[hd.bi],x=xf(p[b.f]),y=b.g?yd(p[b.g]):H/2,lines=[b.label.toUpperCase(),fmt(p[b.f],'Hz')+(b.g?'  '+fmt(p[b.g],'dB'):'')+(b.q?'  Q '+(+p[b.q]).toFixed(2):'')];
    g.font='600 10.5px "Lato",sans-serif';const tw=Math.max(...lines.map(l=>g.measureText(l).width))+16,th=36;let bx=x+14,by=y-th-8;if(bx+tw>W-4)bx=x-tw-14;if(by<4)by=y+12;
    g.fillStyle='rgba(32,33,37,.96)';g.strokeStyle='#34353B';g.lineWidth=1;g.beginPath();g.roundRect?g.roundRect(bx,by,tw,th,4):g.rect(bx,by,tw,th);g.fill();g.stroke();
    g.fillStyle='#939393';g.font='600 9px "Lato",sans-serif';g.fillText(lines[0],bx+8,by+13);g.fillStyle='#FFFFFF';g.font='600 11px "Lato",sans-serif';g.fillText(lines[1],bx+8,by+28)}
}
function peqDown(e,cv){
  e.preventDefault();const ctx=plugCtx(cv.dataset.peq);if(!ctx)return;const p=ctx.p,r=cv.getBoundingClientRect(),W=r.width,H=r.height,xf=fr=>Math.log(fr/20)/Math.log(1000)*W,yd=db=>H/2-db/20*(H/2-12);
  const px=e.clientX-r.left,py=e.clientY-r.top;let best=-1,bd=36;EQ_BANDS.forEach((b,i)=>{const d=Math.hypot(xf(p[b.f])-px,(b.g?yd(p[b.g]):H/2)-py);if(d<bd){bd=d;best=i}});
  if(best<0){best=EQ_BANDS.reduce((a,b,i)=>b.g&&Math.abs(xf(p[b.f])-px)<Math.abs(xf(p[EQ_BANDS[a].f])-px)?i:a,2)}
  const B=EQ_BANDS[best],fs=ctx.sp.params.find(x=>x.k===B.f),gs=B.g&&ctx.sp.params.find(x=>x.k===B.g);
  if(ui.eqBand!==best){ui.eqBand=best;const face=cv.closest('.face');const html=faceHTML(ctx.sp,p,cv.dataset.peq,'');const tmp=document.createElement('div');tmp.innerHTML=html;const nf=tmp.firstElementChild;face.replaceWith(nf);cv=nf.querySelector('.peq')||cv;requestAnimationFrame(()=>drawPEQ(cv,true))}
  ui.peqHud={key:cv.dataset.peq,bi:best};
  const set=ev=>{const x=clamp(ev.clientX-r.left,0,W),y=clamp(ev.clientY-r.top,0,H);p[B.f]=Math.round(clamp(20*1000**(x/W),fs.min,fs.max));if(gs)p[B.g]=Math.round(clamp((H/2-y)/(H/2-12)*20,gs.min,gs.max)*2)/2;ctx.live(B.f);
    const face=$(`.face[data-pk="${cv.dataset.peq}"]`);if(face){[B.f,B.g].forEach(k=>{if(!k)return;const kn=face.querySelector(`.kn[data-k="${k}"]`),xx=ctx.sp.params.find(q=>q.k===k);if(kn){kn.style.setProperty('--n',normOf(xx,p[k]).toFixed(3));kn.querySelector('output').textContent=fmtPV(xx,p[k])}})}
    drawPEQ($(`.peq[data-peq="${cv.dataset.peq}"]`),true)};
  set(e);drag(e,(dx,dy,ev)=>set(ev),()=>{ui.peqHud=null;drawPEQ($(`.peq[data-peq="${cv.dataset.peq}"]`),true);save()});
}
function plugEvents(root){
  root.addEventListener('pointerdown',e=>{const kn=e.target.closest('.kn');if(kn&&kn.closest('[data-pk]'))return knobDown(e,kn);const cv=e.target.closest('.peq');if(cv)return peqDown(e,cv)});
  root.addEventListener('click',e=>{
    const o=e.target.closest('[data-ko]');if(o){const face=o.closest('[data-pk]'),ctx=plugCtx(face.dataset.pk);if(!ctx)return;ctx.p[o.dataset.ko]=+o.dataset.v;ctx.live(o.dataset.ko);o.parentElement.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b===o));save();return}
    const bd=e.target.closest('[data-band]');if(bd){ui.eqBand=+bd.dataset.band;const face=bd.closest('[data-pk]'),ctx=plugCtx(face.dataset.pk);const tmp=document.createElement('div');tmp.innerHTML=faceHTML(ctx.sp,ctx.p,face.dataset.pk,'');face.replaceWith(tmp.firstElementChild);requestAnimationFrame(()=>$$('.peq').forEach(c=>drawPEQ(c,true)));return}
    const pa=e.target.closest('[data-padd]');if(pa){const sp=PLUG[pa.dataset.padd];if(sp.kind==='inst'){if(ui.sheet)closeSheet();useInst(sp.id)}else{addFx(sp.id);if(ui.sheet)closeSheet();setDrawer('fx')}return}
  });
  root.addEventListener('change',e=>{const el=e.target;
    if(el.dataset.ks){const face=el.closest('[data-pk]'),ctx=plugCtx(face.dataset.pk);if(!ctx)return;ctx.p[el.dataset.ks]=+el.value;ctx.live(el.dataset.ks);save();return}
    if(el.classList.contains('ppre')){const face=el.closest('[data-pk]'),ctx=plugCtx(face.dataset.pk);if(!ctx||!el.value)return;const name=el.value==='__default'?'':el.value,p=name?presetParams(ctx.sp.id,name):defaultsOf(ctx.sp.id);ctx.setAll(p,name);save();renderDrawer();toast(`${ctx.sp.name}: ${name||'default'}`);return}
  });
}

/* ---------- Effects page ---------- */
function slotHTML(sl,i,n){const sp=PLUG[sl.id];return`<div class="slot${sl.on?'':' offs'}" style="--pc:${sp.color}"><button class="pw${sl.on?' on':''}" data-sa="on" data-u="${sl.u}" aria-label="${sl.on?'Bypass':'Turn on'} ${sp.name}">${ic('power')}</button>
  <button class="sn2" data-sa="open" data-u="${sl.u}"><b>${i+1}. ${sp.name}</b><small>${sp.cat}${sl.pre?' · '+esc(sl.pre):''}${sl.on?'':' · bypassed'}</small></button>
  <button class="xs" data-sa="up" data-u="${sl.u}" aria-label="Move up"${i?'':' disabled'}>${ic('up')}</button><button class="xs" data-sa="down" data-u="${sl.u}" aria-label="Move down"${i<n-1?'':' disabled'}>${ic('down')}</button><button class="xs" data-sa="rm" data-u="${sl.u}" aria-label="Remove ${sp.name}">${ic('x')}</button></div>`}
function chainHTML(t){
  const ch=t.chain||[];let h=`<div class="tgtrow">${S.tracks.map(x=>`<button class="chip tchip${ui.fxT!=='master'&&x.id===t.id?' on':''}" data-fxt="${x.id}" style="--c:${x.color}">${esc(x.name)}</button>`).join('')}<button class="chip tchip${t.id==='__master'?' on':''}" data-fxt="master" style="--c:var(--acc2)">Master</button></div>`;
  if(t.type!=='master'&&t.type!=='audio')h+=`<p class="hint" style="margin:6px 2px 0">${ic('keys','style="width:15px;height:15px;vertical-align:-3px"')} ${esc(instName(t))} → plugins below → mixer</p>`;
  h+=`<div class="fstep" style="margin-top:8px">${esc(t.name)} · insert chain</div>`;
  if(!ch.length)h+=`<p class="hint">No plugins yet. Add one, or pick a ready-made package from the Sound Finder.</p>`;
  ch.forEach((sl,i)=>{h+=slotHTML(sl,i,ch.length);if(ui.openSlot===sl.u)h+=faceHTML(PLUG[sl.id],sl.p,'slot:'+sl.u,sl.pre)});
  h+=`<div class="brow"><button class="cta" id="addPlug">${ic('plus')} Add plugin</button><button id="goFind">${ic('spark')} Sound Finder</button>${ch.length?`<button id="savePk">${ic('save')} Save as package</button>`:''}</div>`;
  return h;
}

/* ---------- Plugins page ---------- */
function cardHTML(sp){return`<div class="pcard" style="--pc:${sp.color}"><div class="gt">${sp.glyph}</div><div><b>${sp.name}</b><small>${sp.kind==='inst'?'Instrument · ':''}${sp.cat} — ${esc(sp.desc)}</small></div><button class="add" data-padd="${sp.id}">${sp.kind==='inst'?'Use':'Add'}</button></div>`}
function pkgHTML(pk,score){
  const chips=[pk.inst&&PLUG[pk.inst.id]?PLUG[pk.inst.id]:null,...pk.chain.map(x=>PLUG[x.id])].filter(Boolean).map((sp,i)=>`<span style="--pc:${sp.color}">${i&&pk.inst||i?'→ ':''}${sp.name}</span>`).join('');
  const fors=pk.for.map(k=>(TARGETS.find(t=>t.k===k)||{}).n).filter(Boolean).join(', ');
  return`<div class="pkg"><h5>${ic('box','style="width:16px;height:16px;color:var(--acc2)"')} ${pk.mine?`<input class="in" data-mpn="${pk.id}" value="${esc(pk.name)}" maxlength="40" style="min-height:32px;font-size:14px;flex:1">`:esc(pk.name)}${score!=null?`<span class="sc">${score>=9?'Great match':score>=6?'Good match':'Could work'}</span>`:''}</h5>
   <p>${esc(pk.desc||'')}${fors?` · For ${esc(fors)}`:''}</p><div class="pchips">${chips}</div>
   <div class="brow"><button class="cta" data-pkapply="${pk.id}">${ic('check')} Apply</button><button data-pkplay="${pk.id}">${ic('play')} Apply & play</button>${pk.mine?`<button data-mpup="${pk.id}">Update from track</button><button data-mpdel="${pk.id}" style="color:var(--rec)">Delete</button>`:`<button data-pkcopy="${pk.id}">Copy to mine</button>`}</div></div>`}
const pkById=id=>myPk.find(p=>p.id===id)||PACKAGES.find(p=>p.id===id);
function renderPlug(){
  const b=$('#dbody'),tab=ui.ptab||'find',t=curTrack();
  let h=`<div class="ptabs">${[['find','Sound Finder'],['browse','All plugins'],['pkgs','Packages']].map(([k,l])=>`<button data-ptab="${k}" class="${tab===k?'on':''}">${l}</button>`).join('')}</div>`;
  if(tab==='browse'){const q=(ui.pq||'').toLowerCase(),cat=ui.pcat||'All';
    h+=`<input class="in" id="pq" placeholder="Search plugins" value="${esc(ui.pq||'')}" style="min-height:38px;margin-bottom:6px"><div class="chips" style="margin-bottom:8px">${['All','Instruments',...FX_CATS].map(c=>`<button class="chip${c===cat?' on':''}" data-pcat="${c}">${c}</button>`).join('')}</div>`;
    const list=Object.values(PLUG).filter(sp=>(cat==='All'||(cat==='Instruments'?sp.kind==='inst':sp.cat===cat))&&(!q||(sp.name+' '+sp.cat+' '+sp.desc+' '+sp.style).toLowerCase().includes(q)));
    const inst=list.filter(s=>s.kind==='inst'),fx=list.filter(s=>s.kind==='fx');
    if(inst.length)h+=`<div class="fstep">Instruments</div><div class="pcards">${inst.map(cardHTML).join('')}</div>`;
    if(fx.length)h+=`<div class="fstep">Effects</div><div class="pcards">${fx.map(cardHTML).join('')}</div>`;
    if(!list.length)h+='<p class="hint">Nothing matches.</p>';}
  else if(tab==='find'){
    const ft=ui.ft||(t?guessTarget(t):'vocal'),fv=ui.fv||[];ui.ft=ft;
    h+=`<div class="fstep">1 · What are you working on?</div><div class="fchips">${TARGETS.map(x=>`<button class="chip${x.k===ft?' on':''}" data-ft="${x.k}">${x.n}</button>`).join('')}</div>
      <div class="fstep">2 · How should it feel? <small style="text-transform:none;letter-spacing:0">(pick any)</small></div><div class="fchips">${VIBES.map(v=>`<button class="chip${fv.includes(v.k)?' on':''}" data-fv="${v.k}">${v.n}</button>`).join('')}</div>`;
    const r=findSounds(ft,fv),tg=TARGETS.find(x=>x.k===ft),dest=ft==='master'?'the master bus':t?t.name:'a new track';
    h+=`<div class="fstep">3 · Ready-made packages <small style="text-transform:none;letter-spacing:0">— applies to ${esc(dest)}</small></div>`;
    h+=r.packages.slice(0,6).map(x=>pkgHTML(x.pkg,x.score)).join('')||'<p class="hint">No packages for that yet.</p>';
    if(tg&&tg.type!=='any'&&t&&tg.type!==t.type&&tg.type!=='audio')h+=`<p class="hint">Packages with an instrument will create a new ${tg.type==='drums'?'drum':'instrument'} track.</p>`;
    h+=`<div class="fstep">Or add single plugins that suit it</div><div class="pcards">${r.plugins.slice(0,6).map(x=>cardHTML(x.spec)).join('')}</div>`;}
  else{
    h+=`<div class="fstep">My packages</div>`+(myPk.length?myPk.map(pk=>pkgHTML(pk)).join(''):`<p class="hint">None yet. Build a chain in Effects and tap “Save as package”. Packages you save stay on this phone.</p>`);
    TARGETS.forEach(tg=>{const ls=PACKAGES.filter(p=>p.for[0]===tg.k);if(ls.length)h+=`<div class="fstep">${tg.n}</div>`+ls.map(pk=>pkgHTML(pk)).join('')});}
  b.innerHTML=h;
}
function plugPageEvents(b){
  b.addEventListener('click',e=>{if(ui.d!=='plug'&&ui.d!=='fx')return;const x=e.target.closest('button');if(!x)return;
    if(x.dataset.ptab){ui.ptab=x.dataset.ptab;renderPlug();return}
    if(x.dataset.pcat){ui.pcat=x.dataset.pcat;renderPlug();return}
    if(x.dataset.ft){ui.ft=x.dataset.ft;renderPlug();return}
    if(x.dataset.fv){const v=x.dataset.fv;ui.fv=(ui.fv||[]).includes(v)?ui.fv.filter(z=>z!==v):[...(ui.fv||[]),v];renderPlug();return}
    if(x.dataset.pkapply||x.dataset.pkplay){const pk=pkById(x.dataset.pkapply||x.dataset.pkplay);if(!pk)return;applyPackage(pk);if(x.dataset.pkplay&&!playing){initAudio();play()}if(ui.d==='plug')renderPlug();return}
    if(x.dataset.pkcopy){const pk=PACKAGES.find(p=>p.id===x.dataset.pkcopy);myPk.unshift({...JSON.parse(JSON.stringify(pk)),id:uid(),name:pk.name+' (mine)',mine:true});savePk();ui.ptab='pkgs';renderPlug();toast('Copied to My packages — rename it and make it yours');return}
    if(x.dataset.mpup){const pk=myPk.find(p=>p.id===x.dataset.mpup),t=fxTarget();if(!pk||!t)return;const n=chainToPk(t,pk.name);pk.chain=n.chain;pk.inst=n.inst;pk.for=n.for;pk.desc='Updated from '+t.name;savePk();renderPlug();toast(`${pk.name} updated from ${t.name}`);return}
    if(x.dataset.mpdel){twoTap('mpdel',x,()=>{myPk=myPk.filter(p=>p.id!==x.dataset.mpdel);savePk();renderPlug()});return}
  });
  b.addEventListener('input',e=>{const el=e.target;if(el.id==='pq'){ui.pq=el.value;clearTimeout(renderPlug.t);renderPlug.t=setTimeout(()=>{renderPlug();const q=$('#pq');if(q){q.focus();q.setSelectionRange(q.value.length,q.value.length)}},180);return}
    if(el.dataset.mpn){const pk=myPk.find(p=>p.id===el.dataset.mpn);if(pk){pk.name=safeText(el.value,40)||'My package';savePk()}}});
}

/* ================= WAV export ================= */
async function exportWav(){
  const msg=$('#pMsg');const say=m=>{if(msg)msg.textContent=m};
  const end=Math.max(4,...S.clips.map(c=>c.start+c.duration));const spb=60/S.bpm,sr=44100,len=Math.ceil((end*spb+2)*sr);
  if(len>sr*600){say('Song is over 10 minutes — too long to export here.');return}
  say('Rendering…');await ensureBuffers();
  const oc=new OfflineAudioContext(2,len,sr),m=oc.createGain(),lim=oc.createDynamicsCompressor();m.gain.value=S.master;
  lim.threshold.value=-3;lim.knee.value=0;lim.ratio.value=20;lim.attack.value=.002;lim.release.value=.12;
  let dsp=false;try{if(oc.audioWorklet){await oc.audioWorklet.addModule('js/dsp-worklet.js');dsp=true}}catch(e){}
  const E=mkEngine(oc,m,{offline:true,dsp}),mIn=oc.createGain(),mOut=oc.createGain();m.connect(mIn);mOut.connect(lim);lim.connect(oc.destination);E.mIn=mIn;E.mOut=mOut;rebuildMaster(E);
  S.tracks.forEach(t=>buildGraph(E,t));
  ui.exporting=true;try{scheduleArr(E,0,end,ab=>ab*spb,true)}finally{ui.exporting=false}
  Object.values(E.nodes).forEach(g=>{if(g.inst&&g.inst.flush)g.inst.flush()});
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
const lvPk={};
function meterV(cv,v,key){const g=cv.getContext('2d'),W=cv.width,H=cv.height,N=30,sh=H/N,on=Math.round(v*N);g.fillStyle='#16171B';g.fillRect(0,0,W,H);
  for(let i=0;i<N;i++){const f=i/N;g.fillStyle=i<on?(f>.9?'#FE4938':f>.74?'#F1B732':'#01B075'):'#26272C';g.fillRect(0,H-(i+1)*sh+1,W,sh-1.6)}
  const pk=lvPk[key]=Math.max(v,(lvPk[key]||0)-.004);g.fillStyle=pk>.9?'#FE4938':'#FFFFFF';g.fillRect(0,Math.round(H-pk*H),W,2)}
// Quarter-arc analog VU with recessed ticks, crimson threshold band and a warm-white needle that has real ballistics.
let vuNeedle=0;
function drawVU(cv,v){const dpr=devicePixelRatio||1,W=cv.clientWidth,H=cv.clientHeight;if(!W)return;if(cv.width!==Math.round(W*dpr)){cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr)}
  const g=cv.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,W,H);vuNeedle+=(v-vuNeedle)*(v>vuNeedle?.35:.08);
  const cx=W/2,cy=H*1.05,R=Math.min(W*.62,H*.95),a0=-Math.PI*.78,a1=-Math.PI*.22,at=f=>a0+(a1-a0)*f;
  g.fillStyle='#16171B';g.fillRect(0,0,W,H);g.lineCap='butt';
  g.strokeStyle='rgba(254,73,56,.85)';g.lineWidth=4;g.shadowColor='rgba(254,73,56,.35)';g.shadowBlur=6;g.beginPath();g.arc(cx,cy,R-2,at(.8),a1);g.stroke();g.shadowBlur=0;
  for(let i=0;i<=10;i++){const a=at(i/10),r1=R-(i%5?5:9);g.strokeStyle=i>=8?'#FE4938':'#5C5C5C';g.lineWidth=1;g.beginPath();g.moveTo(cx+Math.cos(a)*r1,cy+Math.sin(a)*r1);g.lineTo(cx+Math.cos(a)*(R-1),cy+Math.sin(a)*(R-1));g.stroke()}
  const a=at(clamp(vuNeedle,0,1));g.strokeStyle='#FFFFFF';g.lineWidth=1.3;g.shadowColor='rgba(255,255,255,.4)';g.shadowBlur=4;g.beginPath();g.moveTo(cx,cy);g.lineTo(cx+Math.cos(a)*(R+1),cy+Math.sin(a)*(R+1));g.stroke();g.shadowBlur=0;
  g.fillStyle='#939393';g.font='600 8px "Lato",sans-serif';g.textAlign='center';g.fillText('VU',cx,H-4);g.textAlign='left'}
let lastStep=-1;
function frame(){
  requestAnimationFrame(frame);if(!S)return;
  const pos=curPos(),tm=$('#time'),txt=`${Math.floor(pos/4)+1}.${Math.floor(pos%4)+1}.${Math.floor((pos%1)*4)+1}`;
  if(tm.textContent!==txt)tm.textContent=txt;
  const ph=$('#ph'),phh=$('#phh'),px=(pos-viewVo())*ui.ppb;
  if(ph){ph.style.transform=`translateX(${HEADW+px}px)`;phh.style.transform=`translateX(${px}px)`;
    if(playing&&!ui.dragging&&ui.scrub==null){const tl=$('#tl'),x=HEADW+px;if(x>tl.scrollLeft+tl.clientWidth-30||x<tl.scrollLeft+HEADW)tl.scrollLeft=x-HEADW-20}}
  if(playing&&(++ovT%3===0))drawOverview();
  const c=clipOf(S.selClip);
  if(ui.d==='midi'){const p=$('#pph');if(p){if(playing&&c&&c.notes&&pos>=c.start&&pos<c.start+c.duration){p.style.display='block';p.style.transform=`translateX(${((pos-c.start)%c.loopLen)*ui.pppb}px)`}else p.style.display='none'}}
  {const seq=$('.seq');let st=-1;if(seq&&playing){const sc=clipOf(seq.dataset.clip);if(sc&&pos>=sc.start&&pos<sc.start+sc.duration)st=Math.floor(((pos-sc.start)%(sc.loopLen||4))*4+1e-6);if(elapsedAt(ctx.currentTime)<0)st=-1}
    if(st!==lastStep){$$('.st.cur').forEach(e=>e.classList.remove('cur'));if(st>=0){$$(`.st[data-i="${st}"]`).forEach(e=>e.classList.add('cur'));if($('#kit')&&!ui.kitEdit){const sc=clipOf(seq.dataset.clip);sc.steps.forEach((row,r)=>{if(row[st]>0)flash(r)})}}lastStep=st}}
  {const kc=$('#kcount'),jp=$('#jprog');if(kc){const j=ui.jam,e=j&&playing&&ctx?elapsedAt(ctx.currentTime):0,n=e<0?String(5-Math.max(1,Math.min(4,Math.ceil(-e)))):'';if(kc.textContent!==n){kc.textContent=n;kc.hidden=!n}jp.style.transform=`scaleX(${j&&e>=0?((pos-j.s)/(j.e-j.s)).toFixed(4):0})`}}
  if(ctx){$('#mline').style.width=level(mAn,'m')*100+'%';
    if(ui.sheet==='mixer'){const vu=$('.vu');if(vu)drawVU(vu,Math.max(0,(lv.m||0)*1.3-.42))}
    if(ui.sheet==='mixer')$$('.strip').forEach(s=>{const id=s.dataset.t,an=id==='master'?mAn:RT.nodes[id]&&RT.nodes[id].an;if(an)meterV(s.querySelector('.mtr'),level(an,id),id)});
    $$('[data-gr]').forEach(el=>{const k=el.dataset.gr,f=k.startsWith('slot:')?fxInstance(k.slice(5)):null;if(f&&f.gr){const r=f.gr();el.style.width=clamp(-r*4,0,100)+'%';const v=$(`[data-grv="${k}"]`);if(v)v.textContent=r.toFixed(1)+' dB'}});
    if(playing&&ovT%2===0)$$('.peq').forEach(cv=>drawPEQ(cv))}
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
function renderAll(){renderTop();renderTL();renderDrawer();renderRails();renderFbar()}
function loadProject(p,fresh){
  pause();stopPv();if(ui.focus)ui.focus=null;closeFM();ui.openSlot=null;ui.fxT=null;if(RT)Object.keys(RT.nodes).forEach(id=>{if(!id.startsWith('__'))dropGraph(id)});
  S=normalize(p);if(fresh)S.updated=Date.now();
  syncGraphs();if(RT){RT.msig=null;syncGraphs()}hist=[JSON.stringify(S)];hi=0;ui.pSel=null;ui.pClip=null;
  saveNow();renderAll();ensureBuffers();
}
function start(d){
  loadStore();
  document.body.classList.toggle('light',ui.theme==='light');
  let p=d&&normalize(d.project);
  if(!p&&store.current&&store.list[store.current])p=normalize(store.list[store.current]);
  const first=!p&&!Object.keys(store.list).length;
  if(!p){const any=Object.values(store.list).sort((a,b)=>b.updated-a.updated)[0];p=any?normalize(any):normalize(DEMOS[0].make())}
  S=p;
  initTop();initTL();initRails();initZoom();initFM();initFbar();initDrawer();initSheets();
  plugEvents($('#dbody'));plugEvents($('#sh'));plugPageEvents($('#dbody'));
  addEventListener('pointerdown',e=>{if(e.pointerType==='touch')ui.touches=(ui.touches||0)+1},true);
  const tup=e=>{if(e.pointerType==='touch')ui.touches=Math.max(0,(ui.touches||1)-1)};addEventListener('pointerup',tup,true);addEventListener('pointercancel',tup,true);
  hist=[JSON.stringify(S)];hi=0;saveNow();
  renderPanelShell();renderAll();ensureBuffers();renderMark();renderFullBtn();
  addEventListener('pointerdown',()=>{if(S)initAudio()},{once:true});
  // Keep asking on each real tap until Android grants full screen (a scroll/swipe doesn't count as a tap); ask again after returning from another app.
  // Auto full screen asks ONCE per visit, on a real tap away from the screen edges.
  // If Android leaves full screen (you swiped for the system bars), the app does NOT grab it back:
  // the bars stay so you can press Home or Back. It re-arms only when you come back to the app, or tap the lock button.
  let fullArmed=true,fullBusy=false;
  const tryFull=e=>{if(!fullArmed||fullBusy||ui.fullOff||ui.autoFull!==true||isFull())return;
    if(e&&e.clientX!=null){const m=36;if(e.clientX<m||e.clientX>innerWidth-m||e.clientY<m||e.clientY>innerHeight-m)return}
    fullBusy=true;goFull().finally(()=>{fullBusy=false;if(isFull())fullArmed=false})};
  addEventListener('click',tryFull,true);
  document.addEventListener('fullscreenchange',()=>{if(!isFull())fullArmed=false});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)fullArmed=true});
  document.addEventListener('fullscreenchange',()=>{renderFullBtn();afterResize()});
  addEventListener('hashchange',()=>{applyRot();labOrient()});applyRot(true);labOrient();
  applySide();if(screen.orientation)screen.orientation.addEventListener('change',()=>{applySide();afterResize()});addEventListener('orientationchange',applySide);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&ctx&&ctx.state!=='running')ctx.resume()});
  addEventListener('resize',()=>{applyRot();renderPanelShell();applyZoomVars();afterResize()});
  requestAnimationFrame(frame);
  if(first)toast('Welcome! This demo song is yours to change — press play');
  caps().then(c=>{$('#aiTxt').textContent='AI Labs · '+(c.webgpu?'WebGPU':'CPU')});
}
start({});
audit('app.start',{offline:secSettings.offline});
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
}
