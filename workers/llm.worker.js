// Mistral Lyric & Arrangement Lab worker.
// Default: Ministral 3 3B Instruct (WebGPU, q4f16 decoder). Fallback: Qwen2.5 0.5B Instruct (WebGPU q4f16 or WASM q8).
// Guardrail: generation is interrupted mid-stream as soon as the text passes the requested line count.
import { T, hasGPU, tracker, Stopper, fail } from './common.js';

const CONF = {
  ministral: { id: 'mistralai/Ministral-3-3B-Instruct-2512-ONNX', vlm: true, gpu: { device: 'webgpu', dtype: { embed_tokens: 'fp16', vision_encoder: 'q4', decoder_model_merged: 'q4f16' } } },
  qwen: { id: 'onnx-community/Qwen2.5-0.5B-Instruct', gpu: { device: 'webgpu', dtype: 'q4f16' }, wasm: { device: 'wasm', dtype: 'q8' } }
};
let model = null, tokenizer = null, key = null, device = null, stopper = null;

async function dispose() {
  try { if (model) await model.dispose(); } catch (e) { }
  model = null; tokenizer = null; key = null;
}

async function load(id, k) {
  if (model && key === k) return { device, dtype: k };
  await dispose();
  const c = CONF[k], tr = tracker(id), gpu = await hasGPU();
  if (c.vlm) {
    if (!gpu) throw Object.assign(new Error('Ministral needs WebGPU'), { code: 'nogpu' });
    postMessage({ id, type: 'progress', stage: 'loading', device: 'webgpu' });
    const proc = await T.AutoProcessor.from_pretrained(c.id, { progress_callback: tr.cb });
    tokenizer = proc.tokenizer || proc;
    model = await T.AutoModelForImageTextToText.from_pretrained(c.id, { ...c.gpu, progress_callback: tr.cb });
    device = 'webgpu';
  } else {
    tokenizer = await T.AutoTokenizer.from_pretrained(c.id, { progress_callback: tr.cb });
    const order = gpu ? ['gpu', 'wasm'] : ['wasm'];
    let last;
    for (const o of order) {
      try {
        postMessage({ id, type: 'progress', stage: 'loading', device: c[o].device });
        model = await T.AutoModelForCausalLM.from_pretrained(c.id, { ...c[o], progress_callback: tr.cb });
        device = c[o].device; last = null; break;
      } catch (e) { last = e; }
    }
    if (last) throw last;
  }
  key = k;
  postMessage({ type: 'status', status: 'ready', device, dtype: k });
  return { device, dtype: k, bytes: tr.total().total };
}

self.onmessage = async ({ data: m }) => {
  if (m.type === 'cancel') { if (stopper) stopper.interrupt(); return; }
  if (m.type === 'dispose') { await dispose(); return; }
  if (m.type === 'load') {
    try { const r = await load(m.id, m.model); postMessage({ id: m.id, type: 'done', ...r }); } catch (e) { fail(m.id, e, e.code); }
    return;
  }
  if (m.type === 'generate') {
    try {
      if (!model) throw new Error('Model not loaded');
      const inputs = tokenizer.apply_chat_template(m.messages, { add_generation_prompt: true, return_dict: true });
      let text = '';
      stopper = new Stopper();
      const streamer = new T.TextStreamer(tokenizer, {
        skip_prompt: true, skip_special_tokens: true,
        callback_function: t => {
          text += t;
          postMessage({ id: m.id, type: 'token', text });
          if (m.maxLines) {
            const lines = text.split('\n').map(s => s.trim()).filter(Boolean);
            if (lines.length > m.maxLines || (lines.length === m.maxLines && /\n\s*$/.test(text))) stopper.interrupt();
          }
        }
      });
      await model.generate({
        ...inputs, max_new_tokens: m.maxTokens || 160,
        do_sample: (m.temperature || 0) > 0, temperature: m.temperature || 0.8, top_p: 0.9,
        repetition_penalty: 1.1, streamer, stopping_criteria: stopper
      });
      postMessage({ id: m.id, type: 'done', text, stopped: stopper.interrupted, device });
    } catch (e) {
      fail(m.id, e);
    } finally { stopper = null; }
  }
};
