// Studio FX rack shared by every Lab: Parametric EQ → Compressor → Amp & Cab → Ping-pong Delay → Reverb → Limiter.
// The same builder runs live (monitoring/preview) and offline (bounce for Move to DAW).
export const dbToGain = db => Math.pow(10, db / 20);
export const DIVS = { '1/4': 1, '1/8': 0.5, '1/8D': 0.75, '1/16': 0.25 };
export const AMPS = {
  clean: { label: 'Clean', pre: 1.2, curve: 'tube', mid: 0 },
  crunch: { label: 'Crunch', pre: 4, curve: 'tube', mid: 2 },
  lead: { label: 'Lead', pre: 12, curve: 'tube', mid: 4 },
  tape: { label: 'Tape', pre: 2, curve: 'tape', mid: -1 }
};
export const REVERBS = ['Hall', 'Plate', 'Room', 'Shimmer'];

export function defaultFx() {
  return {
    eq: { on: true, bands: [
      { type: 'highpass', f: 60, q: 0.7, g: 0, on: false, label: 'Low cut' },
      { type: 'lowshelf', f: 150, q: 0.7, g: 0, on: true, label: 'Low' },
      { type: 'peaking', f: 1000, q: 1, g: 0, on: true, label: 'Bell' },
      { type: 'highshelf', f: 6000, q: 0.7, g: 0, on: true, label: 'High' },
      { type: 'lowpass', f: 16000, q: 0.7, g: 0, on: false, label: 'High cut' }
    ] },
    comp: { on: false, threshold: -18, ratio: 3, attack: 0.01, release: 0.2, knee: 6, makeup: 3 },
    amp: { on: false, model: 'crunch', drive: 40, tone: 0, level: -6, cab: true },
    delay: { on: false, div: '1/8D', feedback: 0.35, mix: 0.25, hp: 300, lp: 6000 },
    reverb: { on: false, preset: 'Plate', decay: 2.2, predelay: 20, mix: 0.25 },
    limiter: { on: true, ceiling: -1 }
  };
}

const curveCache = new Map();
export function ampCurve(model, drive) {
  const key = model + ':' + Math.round(drive);
  if (curveCache.has(key)) return curveCache.get(key);
  const n = 4096, c = new Float32Array(n), a = AMPS[model] || AMPS.crunch, k = a.pre * (1 + drive / 25), bias = 0.15;
  let m = 0;
  for (let i = 0; i < n; i++) {
    const x = i * 2 / n - 1, v = x * k;
    c[i] = a.curve === 'tape' ? v / (1 + Math.abs(v)) : Math.tanh(v + bias) - Math.tanh(bias); // tube: asymmetric soft clip
    m = Math.max(m, Math.abs(c[i]));
  }
  for (let i = 0; i < n; i++) c[i] /= m || 1;
  curveCache.set(key, c);
  return c;
}

// Generated impulse responses (no downloads): density, damping and early reflections differ per preset.
export function impulse(ctx, preset, decay) {
  const sr = ctx.sampleRate;
  const P = { Room: { d: 0.5, damp: 0.35, early: 14 }, Plate: { d: 1, damp: 0.1, early: 0 }, Hall: { d: 1.35, damp: 0.22, early: 8 }, Shimmer: { d: 2, damp: 0.05, early: 0, shim: true } }[preset] || { d: 1, damp: 0.2, early: 0 };
  const len = Math.max(256, Math.floor(sr * Math.max(0.2, decay * P.d))), b = ctx.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len, env = Math.pow(1 - t, 2.2) * Math.exp(-3 * t);
      const a = 1 - Math.min(0.96, P.damp * (1 + 4 * t));
      lp += a * ((Math.random() * 2 - 1) * env - lp);
      let x = lp;
      if (P.shim) x += Math.sin(2 * Math.PI * (1318.5 + ch * 2) * i / sr + 3 * Math.sin(i / sr * 4)) * env * 0.12 * Math.min(1, t * 3) * (0.5 + Math.random() * 0.5);
      d[i] = x;
    }
    for (let e = 0; e < P.early; e++) {
      const p = Math.floor(sr * (0.004 + Math.random() * 0.06));
      if (p < len) d[p] += (0.2 + Math.random() * 0.8) * (Math.random() < 0.5 ? -1 : 1) * 0.5;
    }
  }
  return b;
}

export function buildChain(ctx, fx, getBpm) {
  const ch = { input: ctx.createGain(), output: ctx.createGain(), fx, nodes: [], eq: [] };
  ch.rebuild = () => {
    ch.nodes.forEach(n => { try { n.disconnect(); } catch (e) { } });
    try { ch.input.disconnect(); } catch (e) { }
    ch.nodes = []; ch.eq = []; ch.comp = ch.mk = ch.amp = ch.dl = ch.rv = ch.lim = null;
    const N = n => { ch.nodes.push(n); return n; };
    let cur = ch.input;
    const link = n => { cur.connect(n); cur = n; };
    const f = ch.fx;
    if (f.eq.on) f.eq.bands.forEach((b, i) => { if (!b.on) return; const q = N(ctx.createBiquadFilter()); q.type = b.type; ch.eq[i] = q; link(q); });
    if (f.comp.on) { ch.comp = N(ctx.createDynamicsCompressor()); ch.mk = N(ctx.createGain()); link(ch.comp); link(ch.mk); }
    if (f.amp.on) {
      const a = ch.amp = { pre: N(ctx.createGain()), ws: N(ctx.createWaveShaper()), lo: N(ctx.createBiquadFilter()), mid: N(ctx.createBiquadFilter()), hi: N(ctx.createBiquadFilter()), lv: N(ctx.createGain()) };
      a.ws.oversample = '4x'; a.lo.type = 'lowshelf'; a.lo.frequency.value = 250; a.mid.type = 'peaking'; a.mid.frequency.value = 800; a.mid.Q.value = 0.8; a.hi.type = 'highshelf'; a.hi.frequency.value = 2500;
      link(a.pre); link(a.ws); link(a.lo); link(a.mid); link(a.hi);
      if (f.amp.cab) { // 1x12 cab voicing
        const h = N(ctx.createBiquadFilter()), p = N(ctx.createBiquadFilter()), l = N(ctx.createBiquadFilter());
        h.type = 'highpass'; h.frequency.value = 90; p.type = 'peaking'; p.frequency.value = 2200; p.Q.value = 1.2; p.gain.value = -4; l.type = 'lowpass'; l.frequency.value = 5200; l.Q.value = 0.9;
        link(h); link(p); link(l);
      }
      link(a.lv);
    }
    const sum = N(ctx.createGain());
    cur.connect(sum);
    if (f.delay.on) {
      const d = ch.dl = { send: N(ctx.createGain()), L: N(ctx.createDelay(4)), R: N(ctx.createDelay(4)), fb: N(ctx.createGain()), hp: N(ctx.createBiquadFilter()), lp: N(ctx.createBiquadFilter()), mg: N(ctx.createChannelMerger(2)), wet: N(ctx.createGain()) };
      d.hp.type = 'highpass'; d.lp.type = 'lowpass';
      cur.connect(d.send); d.send.connect(d.L); d.L.connect(d.mg, 0, 0); d.L.connect(d.R); d.R.connect(d.mg, 0, 1);
      d.R.connect(d.hp); d.hp.connect(d.lp); d.lp.connect(d.fb); d.fb.connect(d.L); // damped ping-pong feedback
      d.mg.connect(d.wet); d.wet.connect(sum);
    }
    if (f.reverb.on) {
      const r = ch.rv = { send: N(ctx.createGain()), pd: N(ctx.createDelay(1)), cv: N(ctx.createConvolver()), wet: N(ctx.createGain()) };
      r.cv.buffer = impulse(ctx, f.reverb.preset, f.reverb.decay);
      ch.rvKey = f.reverb.preset + '|' + f.reverb.decay;
      cur.connect(r.send); r.send.connect(r.pd); r.pd.connect(r.cv); r.cv.connect(r.wet); r.wet.connect(sum);
    }
    cur = sum;
    if (f.limiter.on) { ch.lim = N(ctx.createDynamicsCompressor()); link(ch.lim); }
    cur.connect(ch.output);
    ch.structure = structKey(f);
    ch.update(true);
  };
  ch.update = instant => {
    const f = ch.fx, now = ctx.currentTime, set = (p, v) => { if (instant) p.value = v; else p.setTargetAtTime(v, now, 0.012); };
    if (structKey(f) !== ch.structure || (f.reverb.on && ch.rvKey !== f.reverb.preset + '|' + f.reverb.decay)) { ch.rebuild(); return; }
    f.eq.bands.forEach((b, i) => { const q = ch.eq[i]; if (!q) return; set(q.frequency, b.f); set(q.Q, b.q); set(q.gain, b.g); });
    if (ch.comp) { set(ch.comp.threshold, f.comp.threshold); set(ch.comp.ratio, f.comp.ratio); set(ch.comp.attack, f.comp.attack); set(ch.comp.release, f.comp.release); set(ch.comp.knee, f.comp.knee); set(ch.mk.gain, dbToGain(f.comp.makeup)); }
    if (ch.amp) { const a = ch.amp; set(a.pre.gain, 1); a.ws.curve = ampCurve(f.amp.model, f.amp.drive); set(a.lo.gain, -f.amp.tone * 6); set(a.hi.gain, f.amp.tone * 6); set(a.mid.gain, (AMPS[f.amp.model] || AMPS.crunch).mid); set(a.lv.gain, dbToGain(f.amp.level)); }
    if (ch.dl) { const d = ch.dl, t = (DIVS[f.delay.div] || 0.5) * 60 / (getBpm ? getBpm() : 120); set(d.L.delayTime, t); set(d.R.delayTime, t); set(d.fb.gain, f.delay.feedback); set(d.hp.frequency, f.delay.hp); set(d.lp.frequency, f.delay.lp); set(d.wet.gain, f.delay.mix); }
    if (ch.rv) { set(ch.rv.pd.delayTime, f.reverb.predelay / 1000); set(ch.rv.wet.gain, f.reverb.mix); }
    if (ch.lim) { const l = ch.lim; set(l.threshold, f.limiter.ceiling - 0.5); l.knee.value = 0; l.ratio.value = 20; l.attack.value = 0.001; l.release.value = 0.08; }
  };
  ch.reduction = () => ch.comp ? ch.comp.reduction : 0;
  ch.dispose = () => { ch.nodes.forEach(n => { try { n.disconnect(); } catch (e) { } }); try { ch.input.disconnect(); ch.output.disconnect(); } catch (e) { } };
  ch.rebuild();
  return ch;
}
function structKey(f) {
  return [f.eq.on, f.eq.bands.map(b => b.on ? b.type : '-').join(','), f.comp.on, f.amp.on, f.amp.cab, f.delay.on, f.reverb.on, f.limiter.on].join('|');
}

// Combined EQ magnitude (dB) at the given frequencies, for drawing the curve.
let mathCtx = null;
export function eqResponse(fx, freqs) {
  if (!mathCtx) mathCtx = new OfflineAudioContext(1, 128, 44100);
  const tot = new Float32Array(freqs.length), mag = new Float32Array(freqs.length), ph = new Float32Array(freqs.length);
  if (!fx.eq.on) return tot;
  fx.eq.bands.forEach(b => {
    if (!b.on) return;
    const q = mathCtx.createBiquadFilter();
    q.type = b.type; q.frequency.value = b.f; q.Q.value = b.q; q.gain.value = b.g;
    q.getFrequencyResponse(freqs, mag, ph);
    for (let i = 0; i < freqs.length; i++) tot[i] += 20 * Math.log10(mag[i] || 1e-6);
  });
  return tot;
}

// True-peak protection for bounced audio: checks 4x-interpolated peaks and scales under the ceiling.
export function truePeakLimit(buf, ceilingDb) {
  const ceil = dbToGain(ceilingDb);
  let peak = 0;
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c);
    for (let i = 1; i < d.length - 2; i++) {
      const p0 = d[i - 1], p1 = d[i], p2 = d[i + 1], p3 = d[i + 2];
      for (let k = 0; k < 4; k++) {
        const t = k / 4, v = p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
        const a = v < 0 ? -v : v;
        if (a > peak) peak = a;
      }
    }
  }
  if (peak > ceil) {
    const g = ceil / peak;
    for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] *= g; }
  }
  return peak;
}
