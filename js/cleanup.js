// EchoFlow Clean-up: background-noise removal and timing tightening for recorded takes.
// Plain DSP on the phone (no AI model, no network). Long files are processed in slices with pauses so the page stays responsive.

const pause = () => new Promise(r => setTimeout(r, 0));

// In-place radix-2 FFT (inverse when inv is true; the inverse is not scaled).
function fft(re, im, inv) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (inv ? 2 : -2) * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang), h = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < h; k++) {
        const a = i + k, b = a + h, xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
}
const hann = n => { const w = new Float32Array(n); for (let i = 0; i < n; i++) w[i] = .5 - .5 * Math.cos(2 * Math.PI * i / n); return w; };

function mixMono(buf) {
  const n = buf.length, m = new Float32Array(n), ch = buf.numberOfChannels;
  for (let c = 0; c < ch; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) m[i] += d[i] / ch; }
  return m;
}
const makeBuf = (like, len = like.length) => new AudioBuffer({ length: Math.max(1, len), numberOfChannels: like.numberOfChannels, sampleRate: like.sampleRate });

/* ---------- noise removal (spectral gate) ----------
   1. Find the quietest moments of the take and learn the noise there: for every frequency band, its typical level and spread.
   2. For every moment, keep the bands that rise clearly above that noise and turn the rest down by `reduction` dB.
   3. The keep/turn-down decision is smoothed over neighbouring bands and released slowly, so notes ring out naturally. */
export async function denoise(buf, { reduction = 14, sensitivity = 5, onProgress } = {}) {
  const N = 2048, H = 512, B = N / 2 + 1, sr = buf.sampleRate, len = buf.length, win = hann(N);
  if (len < N * 2) throw new Error('short');
  const nstd = 2.6 - .2 * Math.max(1, Math.min(10, sensitivity)), floor = 10 ** (-reduction / 20);
  const frames = Math.ceil((len + N) / H);
  // quietest frames from the mono mix
  const mono = mixMono(buf), rms = new Float32Array(frames);
  for (let f = 0; f < frames; f++) { const s = f * H - N / 2; let e = 0; for (let i = 0; i < N; i++) { const v = mono[s + i] || 0; e += v * v; } rms[f] = e / N; }
  const order = [...rms.keys()].filter(f => f * H - N / 2 >= 0 && f * H + N / 2 <= len).sort((a, b) => rms[a] - rms[b]);
  const pick = order.slice(0, Math.max(8, Math.round(order.length * .12)));
  const noiseSec = pick.length * H / sr;
  // if even the quietest moments are nearly as loud as the music, there is no noise-only part to learn from
  const pw = f => rms[f], med = pw(order[order.length >> 1]) || 0, qmean = pick.reduce((a, f) => a + pw(f), 0) / pick.length;
  if (med > 1e-10 && qmean > med * .06) throw new Error('noquiet');
  const release = Math.exp(-H / sr / .09), out = makeBuf(buf), re = new Float32Array(N), im = new Float32Array(N), db = new Float32Array(B);
  const nc = buf.numberOfChannels, total = nc * frames + nc * pick.length;
  let done = 0;
  for (let c = 0; c < nc; c++) {
    const x = buf.getChannelData(c), y = out.getChannelData(c);
    // noise profile for this channel
    const mean = new Float32Array(B), sq = new Float32Array(B);
    for (const f of pick) {
      const s = f * H - N / 2;
      for (let i = 0; i < N; i++) { re[i] = (x[s + i] || 0) * win[i]; im[i] = 0; }
      fft(re, im, false);
      for (let k = 0; k < B; k++) { const d = 10 * Math.log10(re[k] * re[k] + im[k] * im[k] + 1e-20); mean[k] += d; sq[k] += d * d; }
      if (++done % 256 === 0) { onProgress && onProgress(done / total); await pause(); }
    }
    const thr = new Float32Array(B);
    for (let k = 0; k < B; k++) { const m = mean[k] / pick.length, v = Math.max(0, sq[k] / pick.length - m * m); thr[k] = m + nstd * Math.sqrt(v) + 1.5; }
    // gate every frame and overlap-add
    const acc = new Float32Array(len + 2 * N), mask = new Float32Array(B), prev = new Float32Array(B), sm = new Float32Array(B);
    for (let f = 0; f < frames; f++) {
      const s = f * H - N / 2;
      for (let i = 0; i < N; i++) { re[i] = (x[s + i] || 0) * win[i]; im[i] = 0; }
      fft(re, im, false);
      for (let k = 0; k < B; k++) { db[k] = 10 * Math.log10(re[k] * re[k] + im[k] * im[k] + 1e-20); mask[k] = Math.min(1, Math.max(0, (db[k] - thr[k] + 4) / 6)); }
      for (let k = 0; k < B; k++) { let a = 0, w = 0; for (let j = -2; j <= 2; j++) { const q = k + j; if (q >= 0 && q < B) { a += mask[q]; w++; } } sm[k] = Math.max(a / w, prev[k] * release); prev[k] = sm[k]; }
      for (let k = 0; k < B; k++) { const g = floor + (1 - floor) * sm[k]; re[k] *= g; im[k] *= g; if (k && k < N / 2) { re[N - k] *= g; im[N - k] *= g; } }
      fft(re, im, true);
      for (let i = 0; i < N; i++) acc[s + i + N] += re[i] / N * win[i];
      if (++done % 256 === 0) { onProgress && onProgress(done / total); await pause(); }
    }
    for (let i = 0; i < len; i++) y[i] = acc[i + N] / 1.5; // Hann x Hann at 75% overlap sums to 1.5
  }
  onProgress && onProgress(1);
  return { buffer: out, noiseSec };
}

/* ---------- onsets (where each strum or note starts) ---------- */
export async function onsets(buf, onProgress) {
  const N = 1024, H = 256, sr = buf.sampleRate, mono = mixMono(buf), win = hann(N), B = N / 2;
  const frames = Math.floor((mono.length - N) / H);
  if (frames < 8) return [];
  const re = new Float32Array(N), im = new Float32Array(N), prev = new Float32Array(B), flux = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    const s = f * H;
    for (let i = 0; i < N; i++) { re[i] = mono[s + i] * win[i]; im[i] = 0; }
    fft(re, im, false);
    let v = 0;
    for (let k = 1; k < B; k++) { const m = Math.log1p(100 * Math.hypot(re[k], im[k])); v += Math.max(0, m - prev[k]); prev[k] = m; }
    flux[f] = f ? v : 0;
    if (f % 512 === 0) { onProgress && onProgress(f / frames); await pause(); }
  }
  // adaptive threshold: local median plus a share of the take's overall flux spread; peaks at least 70 ms apart
  const out = [], gap = Math.round(.07 * sr / H), wnd = 12, sorted = [...flux].sort((a, b) => a - b), base = sorted[Math.floor(sorted.length * .5)] || 0, top = sorted[Math.floor(sorted.length * .98)] || 1;
  let last = -1e9;
  for (let f = 1; f < frames - 1; f++) {
    const seg = flux.slice(Math.max(0, f - wnd), f + wnd + 1).sort((a, b) => a - b), med = seg[seg.length >> 1];
    const th = med + Math.max(.45 * (top - base), .08 * top);
    if (flux[f] > th && flux[f] >= flux[f - 1] && flux[f] >= flux[f + 1] && f - last >= gap) { out.push({ t: (f * H + N / 2 - H) / sr, w: flux[f] }); last = f; }
  }
  // refine each onset on the waveform: where a 2 ms loudness envelope first climbs halfway from its floor to its peak
  const blk = Math.max(16, Math.round(.002 * sr)), env = new Float32Array(Math.ceil(mono.length / blk));
  for (let i = 0; i < env.length; i++) { let m = 0; for (let j = i * blk; j < Math.min(mono.length, (i + 1) * blk); j++) m = Math.max(m, Math.abs(mono[j])); env[i] = m; }
  for (const o of out) {
    const c = Math.round(o.t * sr / blk), a = Math.max(0, c - Math.round(.035 * sr / blk)), z = Math.min(env.length - 1, c + Math.round(.06 * sr / blk));
    let pk = a; for (let i = a; i <= z; i++) if (env[i] > env[pk]) pk = i;
    let lo = env[a]; for (let i = a; i <= pk; i++) lo = Math.min(lo, env[i]);
    const half = lo + (env[pk] - lo) * .5; let i = pk; while (i > a && env[i - 1] >= half) i--;
    o.t = i * blk / sr; o.rise = env[pk] / (lo + 1e-6); o.pk = env[pk];
  }
  // keep real attacks: the level has to jump clearly, and not be a small flicker under a much louder passage
  const loud = Math.max(...out.map(o => o.pk), 1e-6);
  const keep = out.filter(o => o.rise >= 1.8 && o.pk >= loud * .12);
  return keep.filter((o, k) => !k || o.t - keep[k - 1].t > .05);
}

/* ---------- tighten timing ----------
   Finds each strum, works out where the beat grid sits in the take, then nudges every strum part of the way
   toward its nearest grid line (never more than `maxMove` seconds). The audio between strums moves with it,
   joined by short crossfades; a strum that moves later re-plays the last few milliseconds of the note before it to fill the gap. */
export async function tighten(buf, { bpm = 120, grid = .5, strength = .6, maxMove = .08, onProgress } = {}) {
  const sr = buf.sampleRate, len = buf.length;
  const ons = await onsets(buf, p => onProgress && onProgress(p * .5));
  if (ons.length < 2) return { buffer: null, moved: 0, count: ons.length };
  const g = 60 / bpm * grid;
  // where the grid starts: the phase that best fits the strongest strums
  let best = 0, bestErr = Infinity;
  for (let i = 0; i < 200; i++) {
    const ph = g * i / 200; let e = 0;
    for (const o of ons) { const d = o.t - ph, r = d - Math.round(d / g) * g; e += o.w * r * r; }
    if (e < bestErr) { bestErr = e; best = ph; }
  }
  const lim = Math.min(maxMove, g * .45), pre = Math.round(.02 * sr), xf = Math.round(.015 * sr);
  const src = ons.map(o => Math.round(o.t * sr));
  let shift = ons.map(o => { const d = o.t - best, q = best + Math.round(d / g) * g; return Math.max(-lim, Math.min(lim, (q - o.t) * strength)); }).map(s => Math.round(s * sr));
  // keep the order of strums and at least 25 ms between them
  const minGap = Math.round(.025 * sr);
  for (let i = 1; i < src.length; i++) { const a = src[i - 1] + shift[i - 1], b = src[i] + shift[i]; if (b - a < minGap) shift[i] = a + minGap - src[i]; }
  // segments: [0, first strum) stays put, then one per strum (starting just before its attack).
  // When a strum moves later than the one before it, its segment starts earlier in the source so the previous
  // note's last few milliseconds play once more and fill the gap; when it moves earlier, the previous note is cut.
  const starts = [0, ...src.map(s => Math.max(0, s - pre))], sh = [0, ...shift];
  const rs = starts.map((s, i) => i ? Math.max(starts[i - 1], s - Math.max(0, sh[i] - sh[i - 1])) : 0); // where each segment reads from
  const Q = rs.map((r, i) => Math.max(0, r + sh[i]));                                                   // where it lands
  const out = makeBuf(buf);
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const x = buf.getChannelData(c), y = out.getChannelData(c);
    const rmsAt = (a, n) => { let e = 0; for (let j = a; j < a + n; j++) e += (x[j] || 0) ** 2; return Math.sqrt(e / n) + 1e-9; };
    for (let i = 0; i < Q.length; i++) {
      const q0 = Q[i], q1 = i + 1 < Q.length ? Math.min(len, Q[i + 1] + xf) : len;
      // a re-played tail starts at the level the previous note had reached, then eases back to normal by the attack
      const fill = i ? starts[i] - rs[i] : 0, w = Math.round(.004 * sr), r0 = fill > w ? Math.min(1, rmsAt(starts[i] - w, w) / rmsAt(rs[i], w)) : 1;
      for (let t = q0; t < q1; t++) {
        let gn = 1;
        if (fill > w && t - q0 < fill) gn *= r0 + (1 - r0) * ((t - q0) / fill);
        if (i > 0 && t - q0 < xf) gn *= (t - q0) / xf;
        if (i + 1 < Q.length && t >= q1 - xf) gn *= (q1 - t) / xf;
        y[t] += (x[rs[i] + (t - q0)] || 0) * gn;
      }
    }
    onProgress && onProgress(.5 + .5 * (c + 1) / buf.numberOfChannels); await pause();
  }
  const moved = shift.filter(s => Math.abs(s) > sr * .004).length;
  return { buffer: out, moved, count: ons.length, avgMs: Math.round(shift.reduce((a, s) => a + Math.abs(s), 0) / shift.length / sr * 1000) };
}
