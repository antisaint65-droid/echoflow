// Riff analysis worker (no AI model): estimates key and tempo of a recorded riff,
// so MusicGen can be prompted to match it. Pitch: YIN-style difference function. Key: Krumhansl profiles.
self.onmessage = ({ data: { id, mono, sr } }) => {
  try { postMessage({ id, type: 'done', ...analyze(mono, sr) }); }
  catch (e) { postMessage({ id, type: 'error', message: String(e) }); }
};

function analyze(x, sr) {
  const f = Math.max(1, Math.round(sr / 11025)), n = Math.floor(x.length / f), y = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < f; j++) s += x[i * f + j]; y[i] = s / f; }
  const r = sr / f;

  // Pitch-class histogram weighted by loudness.
  const W = 1024, H = 512, minL = Math.floor(r / 1000), maxL = Math.floor(r / 70), pc = new Float64Array(12), d = new Float32Array(maxL + 1);
  for (let s = 0; s + W + maxL < n; s += H) {
    let e = 0;
    for (let i = 0; i < W; i++) e += y[s + i] * y[s + i];
    const rms = Math.sqrt(e / W);
    if (rms < 0.01) continue;
    for (let l = minL; l <= maxL; l++) { let sum = 0; for (let i = 0; i < W; i++) { const v = y[s + i] - y[s + i + l]; sum += v * v; } d[l] = sum; }
    let cum = 0, best = -1, bv = Infinity;
    for (let l = minL; l <= maxL; l++) {
      cum += d[l];
      const nv = d[l] * (l - minL + 1) / (cum || 1);
      if (nv < 0.15) { best = l; break; }
      if (nv < bv) { bv = nv; best = l; }
    }
    if (best > 0 && bv < 0.6) {
      const hz = r / best, midi = 69 + 12 * Math.log2(hz / 440);
      pc[((Math.round(midi) % 12) + 12) % 12] += rms;
    }
  }
  const MAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
  const MIN = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
  const NN = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const corr = (a, b) => {
    const ma = a.reduce((p, q) => p + q) / 12, mb = b.reduce((p, q) => p + q) / 12;
    let s = 0, sa = 0, sb = 0;
    for (let i = 0; i < 12; i++) { s += (a[i] - ma) * (b[i] - mb); sa += (a[i] - ma) ** 2; sb += (b[i] - mb) ** 2; }
    return s / Math.sqrt(sa * sb || 1);
  };
  let key = null, kc = -2;
  const hist = Array.from(pc);
  for (let k = 0; k < 12; k++) for (const [prof, q] of [[MAJ, 'Maj'], [MIN, 'Min']]) {
    const rot = Array.from({ length: 12 }, (_, i) => prof[(i - k + 12) % 12]);
    const c = corr(hist, rot);
    if (c > kc) { kc = c; key = NN[k] + ' ' + q; }
  }

  // Tempo: autocorrelation of an energy-flux onset envelope, 70–180 BPM.
  const fh = 256, frames = Math.floor(n / fh), env = new Float32Array(frames);
  let prev = 0;
  for (let i = 0; i < frames; i++) { let e = 0; for (let j = 0; j < fh; j++) e += Math.abs(y[i * fh + j]); env[i] = Math.max(0, e - prev); prev = e; }
  const fr = r / fh;
  let bpm = 0, bc = -1;
  for (let b = 70; b <= 180; b++) {
    const lag = fr * 60 / b, l0 = Math.floor(lag), t = lag - l0;
    let s = 0;
    for (let i = 0; i + l0 + 1 < frames; i++) s += env[i] * (env[i + l0] * (1 - t) + env[i + l0 + 1] * t);
    if (s > bc) { bc = s; bpm = b; }
  }
  const voiced = hist.reduce((a, b) => a + b, 0);
  return { key: voiced > 0 ? key : null, keyConf: Math.max(0, kc), bpm: frames > fr * 3 ? bpm : null };
}
