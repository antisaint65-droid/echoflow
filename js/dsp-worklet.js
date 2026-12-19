// EchoFlow DSP worklet: plucked-string physical model and an auto-swell. Pure math on audio samples; no I/O.

// Karplus-Strong strings with fractional-delay tuning, pick-position excitation and per-note decay.
class KS extends AudioWorkletProcessor{
  constructor(o){
    super();this.v=[];this.q=[];
    const ev=o&&o.processorOptions&&o.processorOptions.events;if(Array.isArray(ev))ev.forEach(e=>this.q.push(e));
    this.q.sort((a,b)=>a.when-b.when);
    this.port.onmessage=e=>{const m=e.data;if(!m||typeof m!=='object')return;
      if(m.type==='on'){this.q.push(m);this.q.sort((a,b)=>a.when-b.when)}
      else if(m.type==='off'){for(const v of this.v)if(v.id===m.id){v.offAt=Math.min(v.offAt,Math.round((+m.when||0)*sampleRate));if(m.hard)v.hard=true}}
      else if(m.type==='allOff'){this.q=[];this.v.forEach(v=>{v.hard=true;v.offAt=0})}};
  }
  start(m,at){
    const f=440*2**((m.midi-69)/12),N=sampleRate/f,s=Math.min(.5,Math.max(.05,+m.s||.4)),L=Math.max(2,Math.floor(N-s-.1)),d=N-s-L,buf=new Float32Array(L+2);
    const pos=Math.max(1,Math.round((+m.pos||.2)*L)),vel=Math.min(1,Math.max(.02,+m.vel||.8));
    // excitation: low-passed noise burst shaped by velocity, minus a delayed copy (pick position comb)
    let y=0;const a=.25+vel*.7,ex=new Float32Array(L);for(let i=0;i<L;i++){y+=a*((Math.random()*2-1)-y);ex[i]=y}
    for(let i=0;i<L;i++)buf[i]=(ex[i]-(i>=pos?ex[i-pos]:0))*vel*.9;
    const t60=Math.max(.05,+m.t60||3)*(f>200?(200/f)**.35:1),g=10**(-3/(t60*f));
    if(this.v.length>=24)this.v.shift();
    const pan=Math.max(-1,Math.min(1,+m.pan||0));
    this.v.push({id:m.id,buf,L,idx:0,s,c:(1-d)/(1+d),x1:0,y1:0,g,gRel:10**(-3/(.12*f)),ring:!!m.ring,offAt:at+Math.round(Math.max(.02,+m.dur||1)*sampleRate),hard:false,
      gl:Math.cos((pan+1)*Math.PI/4),gr:Math.sin((pan+1)*Math.PI/4),quiet:0,age:0});
  }
  process(_,outs){
    const out=outs[0],Lc=out[0],Rc=out[1]||out[0],n=Lc.length,now=currentFrame;
    while(this.q.length&&this.q[0].when*sampleRate<now+n){const m=this.q.shift();this.start(m,Math.max(now,Math.round(m.when*sampleRate)))}
    for(let k=this.v.length-1;k>=0;k--){
      const v=this.v[k],b=v.buf,L=v.L;let pk=0;
      for(let i=0;i<n;i++){
        const fr=now+i,off=fr>=v.offAt&&!v.ring,g=v.hard&&fr>=v.offAt?.97:off?v.gRel:v.g;
        const j=v.idx,j1=j+1<L?j+1:0,x=g*((1-v.s)*b[j]+v.s*b[j1]);
        const yy=v.c*x+v.x1-v.c*v.y1;v.x1=x;v.y1=yy;b[j]=yy;v.idx=j1;
        Lc[i]+=yy*v.gl;if(Rc!==Lc)Rc[i]+=yy*v.gr;const a=yy<0?-yy:yy;if(a>pk)pk=a}
      v.age+=n;if(pk<1e-5&&v.age>sampleRate*.05){if(++v.quiet>8)this.v.splice(k,1)}else v.quiet=0;
    }
    return true;
  }
}
registerProcessor('ef-ks',KS);

// Auto-swell: detects each new note and fades it in from silence (volume-knob swell).
class Swell extends AudioWorkletProcessor{
  static get parameterDescriptors(){return[{name:'sens',defaultValue:.55,minValue:0,maxValue:1},{name:'rise',defaultValue:.6,minValue:.01,maxValue:5}]}
  constructor(){super();this.env=0;this.slow=0;this.g=1;this.armed=true}
  process(ins,outs,p){
    const inp=ins[0],out=outs[0];if(!inp||!inp.length){for(const ch of out)ch.fill(0);return true}
    const n=out[0].length,sens=p.sens[0],rise=Math.max(.01,p.rise[0]),thr=.004+(1-sens)*.08,att=1-Math.exp(-1/(sampleRate*.002)),rel=1-Math.exp(-1/(sampleRate*.06)),sl=1-Math.exp(-1/(sampleRate*.35)),ramp=1/(rise*sampleRate);
    for(let i=0;i<n;i++){
      let x=0;for(let c=0;c<inp.length;c++){const a=Math.abs(inp[c][i]);if(a>x)x=a}
      this.env+=(x>this.env?att:rel)*(x-this.env);this.slow+=sl*(this.env-this.slow);
      if(this.armed&&this.env>thr&&this.env>this.slow*1.8){this.g=0;this.armed=false}
      if(!this.armed&&this.env<this.slow*1.15)this.armed=true;
      if(this.g<1)this.g=Math.min(1,this.g+ramp);
      const gg=this.g*this.g;for(let c=0;c<out.length;c++){const src=inp[c]||inp[0];out[c][i]=src[i]*gg}
    }
    return true;
  }
}
registerProcessor('ef-swell',Swell);
