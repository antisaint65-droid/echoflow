// Whisper Transcription Lab worker (pinned commits). Mono mix + 16 kHz resample happen here, off the main thread.
import { T, applyConfig, revisionOf, hasGPU, tracker, verifyCached, fail } from './common.js';

const CONF = {
  whisperTiny: { id: 'Xenova/whisper-tiny.en', gpu: { device: 'webgpu', dtype: { encoder_model: 'fp32', decoder_model_merged: 'fp32' } }, wasm: { device: 'wasm', dtype: 'q8' } },
  whisperBase: { id: 'Xenova/whisper-base', gpu: { device: 'webgpu', dtype: { encoder_model: 'fp32', decoder_model_merged: 'q4' } }, wasm: { device: 'wasm', dtype: 'q8' } }
};
let pipe = null, key = null, device = null;

async function dispose() {
  try { if (pipe) await pipe.dispose(); } catch (e) { }
  pipe = null; key = null;
}

async function load(id, k, expect, verify) {
  if (pipe && key === k) return { device, dtype: k };
  await dispose();
  const c = CONF[k];
  if (!c) throw Object.assign(new Error('Unknown model'), { code: 'untrusted' });
  const rev = revisionOf(c.id), tr = tracker(id);
  const v = await verifyCached(id, c.id, rev, expect, verify);
  let last = null;
  for (const o of ((await hasGPU()) ? ['gpu', 'wasm'] : ['wasm'])) {
    try {
      postMessage({ id, type: 'progress', stage: 'loading', device: c[o].device });
      pipe = await T.pipeline('automatic-speech-recognition', c.id, { ...c[o], revision: rev, progress_callback: tr.cb });
      device = c[o].device; last = null; break;
    } catch (e) { last = e; }
  }
  if (last) throw last;
  key = k;
  return { device, dtype: k, bytes: tr.total().total, verified: v.checked };
}

function to16k(channels, sr) {
  const n = channels[0].length, mono = new Float32Array(n);
  for (const c of channels) for (let i = 0; i < n; i++) mono[i] += c[i] / channels.length;
  if (sr === 16000) return mono;
  const ratio = sr / 16000, out = new Float32Array(Math.floor(n / ratio)), w = Math.max(1, ratio), ps = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) ps[i + 1] = ps[i] + mono[i];
  for (let j = 0; j < out.length; j++) {
    const c = j * ratio, a = Math.max(0, Math.floor(c - w / 2)), b = Math.min(n, Math.floor(c + w / 2) + 1);
    out[j] = (ps[b] - ps[a]) / Math.max(1, b - a);
  }
  return out;
}

self.onmessage = async ({ data: m }) => {
  if (m.type === 'config') { applyConfig(m); return; }
  if (m.type === 'dispose') { await dispose(); return; }
  if (m.type === 'cancel') return;
  if (m.type === 'load') {
    try { const r = await load(m.id, m.model, m.expect, m.verify); postMessage({ id: m.id, type: 'done', ...r }); } catch (e) { fail(m.id, e); }
    return;
  }
  if (m.type === 'transcribe') {
    try {
      if (!pipe) throw new Error('Model not loaded');
      const chans = (m.channels || []).slice(0, 2).filter(c => c instanceof Float32Array);
      const sr = Number(m.sr);
      if (!chans.length || !(sr >= 8000 && sr <= 192000)) throw new Error('Invalid audio');
      if (chans[0].length / sr > 600) throw new Error('Takes longer than 10 minutes are too long to transcribe here.');
      postMessage({ id: m.id, type: 'progress', stage: 'resample' });
      const audio = to16k(chans, sr);
      postMessage({ id: m.id, type: 'progress', stage: 'transcribe', seconds: audio.length / 16000 });
      const opts = { chunk_length_s: 30, stride_length_s: 5, return_timestamps: true };
      if (key === 'whisperBase') Object.assign(opts, { language: 'english', task: 'transcribe' });
      const r = await pipe(audio, opts);
      const chunks = (r.chunks || []).slice(0, 400).map(c => ({ start: Math.max(0, +c.timestamp[0] || 0), end: c.timestamp[1] == null ? null : +c.timestamp[1], text: String(c.text || '').trim().slice(0, 200) })).filter(c => c.text);
      postMessage({ id: m.id, type: 'done', text: String(r.text || '').trim().slice(0, 10000), chunks, device });
    } catch (e) { fail(m.id, e); }
  }
};
