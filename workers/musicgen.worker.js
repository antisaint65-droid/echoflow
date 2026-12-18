// MusicGen Audio Lab worker — Xenova/musicgen-small at a pinned commit.
// WebGPU fp16 first, WASM q8 fallback. Output is raw PCM (data only, never code), returned as a Transferable.
import { T, applyConfig, revisionOf, hasGPU, tracker, verifyCached, Stopper, fail, isOOM } from './common.js';

const MID = 'Xenova/musicgen-small';
const CONF = {
  gpu: { device: 'webgpu', dtype: { text_encoder: 'fp16', decoder_model_merged: 'fp16', encodec_decode: 'fp32' } },
  wasm: { device: 'wasm', dtype: { text_encoder: 'q8', decoder_model_merged: 'q8', encodec_decode: 'fp32' } }
};
let model = null, tok = null, cfg = null, stopper = null;

async function dispose() {
  try { if (model) await model.dispose(); } catch (e) { }
  model = null; cfg = null;
}

async function load(id, pref, expect, verify) {
  if (model && (!pref || pref === cfg)) return { device: CONF[cfg].device, dtype: cfg === 'gpu' ? 'fp16' : 'q8' };
  await dispose();
  const rev = revisionOf(MID), tr = tracker(id);
  const v = await verifyCached(id, MID, rev, expect, verify);
  if (!tok) tok = await T.AutoTokenizer.from_pretrained(MID, { revision: rev, progress_callback: tr.cb });
  const order = pref ? [pref] : ((await hasGPU()) ? ['gpu', 'wasm'] : ['wasm']);
  let last;
  for (const k of order) {
    try {
      postMessage({ id, type: 'progress', stage: 'loading', device: CONF[k].device });
      model = await T.MusicgenForConditionalGeneration.from_pretrained(MID, { ...CONF[k], revision: rev, progress_callback: tr.cb });
      cfg = k;
      return { device: CONF[k].device, dtype: k === 'gpu' ? 'fp16' : 'q8', bytes: tr.total().total, verified: v.checked };
    } catch (e) {
      last = e;
      if (e && e.code === 'integrity') throw e;
      postMessage({ id, type: 'progress', stage: 'fallback', message: (isOOM(e) ? 'Not enough GPU memory' : 'GPU load failed') + ' — trying the compact CPU version…' });
    }
  }
  throw last;
}

function seeded(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

self.onmessage = async ({ data: m }) => {
  if (m.type === 'config') { applyConfig(m); return; }
  if (m.type === 'cancel') { if (stopper) stopper.interrupt(); return; }
  if (m.type === 'dispose') { await dispose(); return; }
  if (m.type === 'load') {
    try { const r = await load(m.id, m.pref, m.expect, m.verify); postMessage({ id: m.id, type: 'done', ...r }); } catch (e) { fail(m.id, e); }
    return;
  }
  if (m.type === 'generate') {
    const R = Math.random;
    try {
      if (!model) throw new Error('Model not loaded');
      const prompt = String(m.prompt || '').slice(0, 400);
      const seconds = Math.min(12, Math.max(4, +m.seconds || 8));
      const steps = Math.round(seconds * 50) + 4;
      let n = 0;
      stopper = new Stopper(() => { n++; if (n % 6 === 0) postMessage({ id: m.id, type: 'progress', stage: 'gen', step: n, total: steps }); });
      if (Number.isFinite(m.seed)) Math.random = seeded(m.seed);
      const out = await model.generate({
        ...tok(prompt), max_new_tokens: steps, do_sample: true,
        guidance_scale: Math.min(10, Math.max(1, +m.guidance || 3)), temperature: Math.min(1.5, Math.max(0.5, +m.temperature || 1)),
        stopping_criteria: stopper
      });
      const pcm = new Float32Array(out.data);
      for (let i = 0; i < pcm.length; i += 97) if (!Number.isFinite(pcm[i])) { fail(m.id, new Error('The GPU returned invalid audio'), 'nan'); return; }
      for (let i = 0; i < pcm.length; i++) { const v = pcm[i]; pcm[i] = v > 1 ? 1 : v < -1 ? -1 : v; } // output validation: clamp
      const sr = (model.config.audio_encoder && model.config.audio_encoder.sampling_rate) || 32000;
      postMessage({ id: m.id, type: 'done', audio: pcm, sr, device: CONF[cfg].device, interrupted: stopper.interrupted }, [pcm.buffer]);
    } catch (e) { fail(m.id, e); }
    finally { Math.random = R; stopper = null; }
  }
};
