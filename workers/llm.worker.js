// Lyric & arrangement model worker. Text in, text out — the model has no tools and cannot act on anything.
// Default: Ministral 3 3B Instruct (WebGPU). Fallback: Qwen2.5 0.5B Instruct (WebGPU q4f16 / WASM q8).
// Guardrail: generation is interrupted mid-stream once the text passes the requested line count.
import { isChatter } from '../js/chatter.js';
import { T, applyConfig, revisionOf, hasGPU, tracker, verifyCached, Stopper, fail } from './common.js';

const CONF = {
  ministral: { id: 'mistralai/Ministral-3-3B-Instruct-2512-ONNX', vlm: true, gpu: { device: 'webgpu', dtype: { embed_tokens: 'fp16', vision_encoder: 'q4', decoder_model_merged: 'q4f16' } } },
  qwen15: { id: 'onnx-community/Qwen2.5-1.5B-Instruct', gpu: { device: 'webgpu', dtype: 'q4f16' }, wasm: { device: 'wasm', dtype: 'q8' } },
  qwen: { id: 'onnx-community/Qwen2.5-0.5B-Instruct', gpu: { device: 'webgpu', dtype: 'q4f16' }, wasm: { device: 'wasm', dtype: 'q8' } }
};
let model = null, tokenizer = null, key = null, device = null, stopper = null;

async function dispose() {
  try { if (model) await model.dispose(); } catch (e) { }
  model = null; tokenizer = null; key = null;
}

async function load(id, k, expect, verify, pref) {
  if (model && key === k && !(pref === 'wasm' && device !== 'wasm')) return { device, dtype: k };
  await dispose();
  const c = CONF[k];
  if (!c) throw Object.assign(new Error('Unknown model'), { code: 'untrusted' });
  const rev = revisionOf(c.id), tr = tracker(id), gpu = await hasGPU();
  const v = await verifyCached(id, c.id, rev, expect, verify);
  if (c.vlm) {
    if (!gpu) throw Object.assign(new Error('Ministral needs WebGPU'), { code: 'nogpu' });
    postMessage({ id, type: 'progress', stage: 'loading', device: 'webgpu' });
    const proc = await T.AutoProcessor.from_pretrained(c.id, { revision: rev, progress_callback: tr.cb });
    tokenizer = proc.tokenizer || proc;
    model = await T.AutoModelForImageTextToText.from_pretrained(c.id, { ...c.gpu, revision: rev, progress_callback: tr.cb });
    device = 'webgpu';
  } else {
    tokenizer = await T.AutoTokenizer.from_pretrained(c.id, { revision: rev, progress_callback: tr.cb });
    let last = null;
    for (const o of (gpu && pref !== 'wasm' ? ['gpu', 'wasm'] : ['wasm'])) {
      try {
        postMessage({ id, type: 'progress', stage: 'loading', device: c[o].device });
        model = await T.AutoModelForCausalLM.from_pretrained(c.id, { ...c[o], revision: rev, progress_callback: tr.cb });
        device = c[o].device; last = null; break;
      } catch (e) { last = e; }
    }
    if (last) throw last;
  }
  key = k;
  return { device, dtype: k, bytes: tr.total().total, verified: v.checked };
}

self.onmessage = async ({ data: m }) => {
  if (m.type === 'config') { applyConfig(m); return; }
  if (m.type === 'cancel') { if (stopper) stopper.interrupt(); return; }
  if (m.type === 'dispose') { await dispose(); return; }
  if (m.type === 'load') {
    try { const r = await load(m.id, m.model, m.expect, m.verify, m.pref); postMessage({ id: m.id, type: 'done', ...r }); } catch (e) { fail(m.id, e); }
    return;
  }
  if (m.type === 'generate') {
    try {
      if (!model) throw new Error('Model not loaded');
      // Context limits: cap message count and length before tokenizing.
      const messages = (Array.isArray(m.messages) ? m.messages : []).slice(0, 4).map(x => ({ role: ['system', 'assistant'].includes(x.role) ? x.role : 'user', content: String(x.content || '').slice(0, 4000) }));
      // prefill: the start of the reply (the song so far), so a small model simply keeps writing the same song.
      const prefill = typeof m.prefill === 'string' ? m.prefill.slice(0, 600) : '';
      const inputs = prefill
        ? tokenizer(tokenizer.apply_chat_template(messages, { tokenize: false, add_generation_prompt: true }) + prefill)
        : tokenizer.apply_chat_template(messages, { add_generation_prompt: true, return_dict: true });
      let text = '';
      stopper = new Stopper();
      const streamer = new T.TextStreamer(tokenizer, {
        skip_prompt: true, skip_special_tokens: true,
        callback_function: t => {
          text += t;
          if (text.length > 6000) stopper.interrupt();
          postMessage({ id: m.id, type: 'token', text });
          if (m.maxLines) {
            const lines = text.split('\n').map(s => s.trim()).filter(s => s && !isChatter(s));
            if (lines.length > m.maxLines || (lines.length === m.maxLines && /\n\s*$/.test(text))) stopper.interrupt();
          }
        }
      });
      await model.generate({
        ...inputs, max_new_tokens: Math.min(512, Math.max(8, m.maxTokens || 160)),
        do_sample: (m.temperature || 0) > 0, temperature: Math.min(1.5, Math.max(0.1, m.temperature || 0.8)), top_p: 0.9,
        repetition_penalty: 1.1, streamer, stopping_criteria: stopper
      });
      postMessage({ id: m.id, type: 'done', text: text.slice(0, 6000), stopped: stopper.interrupted, device });
    } catch (e) { fail(m.id, e); }
    finally { stopper = null; }
  }
};
