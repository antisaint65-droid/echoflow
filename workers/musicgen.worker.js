// MusicGen Audio Lab worker — Xenova/musicgen-small.
// WebGPU fp16 first, WASM q8 fallback. Returns Float32Array PCM as a Transferable.
import { T, hasGPU, tracker, Stopper, fail, isOOM } from './common.js';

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

async function load(id, pref) {
  if (model && (!pref || pref === cfg)) return { device: CONF[cfg].device, dtype: cfg };
  await dispose();
  const tr = tracker(id);
  if (!tok) tok = await T.AutoTokenizer.from_pretrained(MID, { progress_callback: tr.cb });
  const order = pref ? [pref] : ((await hasGPU()) ? ['gpu', 'wasm'] : ['wasm']);
  let last;
  for (const k of order) {
    try {
      postMessage({ id, type: 'progress', stage: 'loading', device: CONF[k].device });
      model = await T.MusicgenForConditionalGeneration.from_pretrained(MID, { ...CONF[k], progress_callback: tr.cb });
      cfg = k;
      postMessage({ type: 'status', status: 'ready', device: CONF[k].device, dtype: k === 'gpu' ? 'fp16' : 'q8' });
      return { device: CONF[k].device, dtype: k === 'gpu' ? 'fp16' : 'q8', bytes: tr.total().total };
    } catch (e) {
      last = e;
      postMessage({ id, type: 'progress', stage: 'fallback', message: (isOOM(e) ? 'Not enough GPU memory' : 'GPU load failed') + ' — trying the smaller CPU version…' });
    }
  }
  throw last;
}

// Seeded RNG: transformers.js samples with Math.random, so a seed makes results repeatable.
function seeded(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

self.onmessage = async ({ data: m }) => {
  if (m.type === 'cancel') { if (stopper) stopper.interrupt(); return; }
  if (m.type === 'dispose') { await dispose(); return; }
  if (m.type === 'load') {
    try { const r = await load(m.id, m.pref); postMessage({ id: m.id, type: 'done', ...r }); } catch (e) { fail(m.id, e); }
    return;
  }
  if (m.type === 'generate') {
    const R = Math.random;
    try {
      await load(m.id, m.pref);
      const steps = Math.round(m.seconds * 50) + 4; // MusicGen makes ~50 audio tokens per second
      let n = 0;
      stopper = new Stopper(() => { n++; if (n % 6 === 0) postMessage({ id: m.id, type: 'progress', stage: 'gen', step: n, total: steps }); });
      if (Number.isFinite(m.seed)) Math.random = seeded(m.seed);
      const inputs = tok(m.prompt);
      const out = await model.generate({
        ...inputs, max_new_tokens: steps, do_sample: true,
        guidance_scale: m.guidance, temperature: m.temperature, stopping_criteria: stopper
      });
      const pcm = new Float32Array(out.data);
      let bad = 0;
      for (let i = 0; i < pcm.length; i += 97) if (!Number.isFinite(pcm[i])) { bad++; break; }
      if (bad) { fail(m.id, new Error('The GPU returned invalid audio'), 'nan'); return; }
      const sr = (model.config.audio_encoder && model.config.audio_encoder.sampling_rate) || 32000;
      postMessage({ id: m.id, type: 'done', audio: pcm, sr, device: CONF[cfg].device, interrupted: stopper.interrupted }, [pcm.buffer]);
    } catch (e) {
      fail(m.id, e);
    } finally {
      Math.random = R; stopper = null;
    }
  }
};
