// Model registry, device capability detection and the ModelLifecycleManager.
// Every model runs inside its own dedicated module Web Worker (workers/*.worker.js),
// so the UI and the Web Audio thread never block.
import { db } from './db.js';

export const MODELS = {
  musicgen: { id: 'Xenova/musicgen-small', label: 'MusicGen Small', kind: 'musicgen', approx: { gpu: 1250, wasm: 660 }, note: 'Audio stems, 4–12 s' },
  ministral: { id: 'mistralai/Ministral-3-3B-Instruct-2512-ONNX', label: 'Ministral 3 · 3B', kind: 'llm', approx: { gpu: 3000 }, gpuOnly: true, note: 'Best lyrics and arrangement tips (WebGPU only)' },
  qwen: { id: 'onnx-community/Qwen2.5-0.5B-Instruct', label: 'Qwen2.5 · 0.5B Lite', kind: 'llm', approx: { gpu: 500, wasm: 520 }, note: 'Small fallback for low memory' },
  whisperTiny: { id: 'Xenova/whisper-tiny.en', label: 'Whisper tiny.en', kind: 'whisper', approx: { gpu: 160, wasm: 45 }, note: 'Fast English transcription' },
  whisperBase: { id: 'onnx-community/whisper-base', label: 'Whisper base', kind: 'whisper', approx: { gpu: 220, wasm: 80 }, note: 'More accurate, multilingual' }
};

let capsP = null;
export function caps() {
  if (!capsP) capsP = (async () => {
    const c = {
      webgpu: false, fp16: false, maxBuf: 0, gpu: '',
      sab: typeof SharedArrayBuffer !== 'undefined' && !!self.crossOriginIsolated,
      mem: navigator.deviceMemory || 4,
      threads: navigator.hardwareConcurrency || 4,
      mic: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)
    };
    try {
      if (navigator.gpu) {
        const a = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
        if (a) {
          c.webgpu = true;
          c.fp16 = a.features.has('shader-f16');
          c.maxBuf = a.limits.maxBufferSize || 0;
          c.gpu = (a.info && (a.info.vendor + ' ' + (a.info.architecture || '')).trim()) || '';
        }
      }
    } catch (e) { /* no WebGPU — WASM fallback */ }
    return c;
  })();
  return capsP;
}

// Pick the lyric model: the user's choice, else Ministral on a capable GPU, else the Lite model.
export async function resolveLLM(pref) {
  if (pref === 'ministral' || pref === 'qwen') return pref;
  const c = await caps();
  const broken = localStorage.getItem('echoflow.ministralFailed') === '1';
  return (!broken && c.webgpu && c.fp16 && c.mem >= 6) ? 'ministral' : 'qwen';
}

class ModelLifecycleManager {
  constructor() {
    this.slots = {};
    this.subs = new Set();
    this.budgetMB = Math.min(4000, (navigator.deviceMemory || 4) * 1024 * 0.55);
  }
  subscribe(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
  emit() { this.subs.forEach(f => { try { f(this.state()); } catch (e) { } }); }
  state() { return Object.values(this.slots).map(s => ({ kind: s.kind, model: s.model, status: s.status, device: s.device, dtype: s.dtype, mb: s.mb, busy: s.pending.size > 0 })); }

  slot(kind) {
    let s = this.slots[kind];
    if (!s) {
      const w = new Worker(new URL(`../workers/${kind}.worker.js`, import.meta.url), { type: 'module' });
      s = this.slots[kind] = { kind, w, model: null, status: 'idle', device: null, dtype: null, mb: 0, last: Date.now(), pending: new Map(), seq: 0 };
      w.onmessage = e => this.onMsg(s, e.data);
      w.onerror = e => {
        e.preventDefault && e.preventDefault();
        const msg = (e && e.message) || '';
        const err = new Error(msg || 'The AI worker stopped unexpectedly.');
        err.code = (!msg || /import|fetch|network|load/i.test(msg)) && s.status !== 'ready' ? 'net' : 'crash';
        s.pending.forEach(p => p.rej(err));
        s.pending.clear();
        this.kill(kind);
      };
    }
    s.last = Date.now();
    return s;
  }

  onMsg(s, m) {
    if (m.type === 'status') { Object.assign(s, { status: m.status, device: m.device || s.device, dtype: m.dtype || s.dtype }); this.emit(); return; }
    const p = s.pending.get(m.id);
    if (!p) return;
    if (m.type === 'progress') p.onProgress && p.onProgress(m);
    else if (m.type === 'token') p.onToken && p.onToken(m);
    else if (m.type === 'done') { s.pending.delete(m.id); p.res(m); this.emit(); }
    else if (m.type === 'error') { s.pending.delete(m.id); const e = new Error(m.message); e.code = m.code; p.rej(e); this.emit(); }
  }

  call(kind, type, payload = {}, { onProgress, onToken, transfer } = {}) {
    const s = this.slot(kind);
    const id = ++s.seq;
    return new Promise((res, rej) => {
      s.pending.set(id, { res, rej, onProgress, onToken });
      s.w.postMessage({ id, type, ...payload }, transfer || []);
      this.emit();
    });
  }

  // Load a model, evicting least-recently-used workers so the total stays under the memory budget.
  async ensure(kind, key, pref, onProgress) {
    const s = this.slot(kind);
    if (s.model === key && s.status === 'ready' && (!pref || s.pref === pref)) { s.last = Date.now(); return s; }
    const c = await caps();
    const M = MODELS[key];
    const mb = (pref === 'wasm' || !c.webgpu) ? (M.approx.wasm || M.approx.gpu) : M.approx.gpu;
    const others = () => Object.values(this.slots).filter(x => x !== s && x.status === 'ready');
    while (others().reduce((a, x) => a + x.mb, 0) + mb > this.budgetMB) {
      const lru = others().filter(x => !x.pending.size).sort((a, b) => a.last - b.last)[0];
      if (!lru) break;
      this.unload(lru.kind);
    }
    s.status = 'loading'; s.model = key; this.emit();
    try {
      const r = await this.call(kind, 'load', { model: key, pref }, { onProgress });
      Object.assign(s, { status: 'ready', mb, device: r.device, dtype: r.dtype, pref, last: Date.now() });
      db.putModel({ id: M.id, key, bytes: r.bytes || 0, device: r.device, dtype: r.dtype, cachedAt: Date.now() }).catch(() => { });
      this.emit();
      return s;
    } catch (e) {
      s.status = 'error'; this.emit();
      throw e;
    }
  }

  cancel(kind) { const s = this.slots[kind]; if (s) s.w.postMessage({ type: 'cancel' }); }

  kill(kind) {
    const s = this.slots[kind];
    if (!s) return;
    try { s.w.terminate(); } catch (e) { }
    delete this.slots[kind];
    this.emit();
  }

  // Graceful unload: ask the worker to .dispose() its sessions, then terminate it to free memory.
  unload(kind) {
    const s = this.slots[kind];
    if (!s) return;
    const err = new Error('Model unloaded'); err.code = 'unloaded';
    s.pending.forEach(p => p.rej(err));
    s.pending.clear();
    try { s.w.postMessage({ type: 'dispose' }); } catch (e) { }
    delete this.slots[kind];
    setTimeout(() => { try { s.w.terminate(); } catch (e) { } }, 400);
    this.emit();
  }

  unloadExcept(kinds) {
    Object.values(this.slots).forEach(s => { if (!kinds.includes(s.kind) && !s.pending.size) this.unload(s.kind); });
  }
}
export const mlm = new ModelLifecycleManager();

// Run the lyric/arrangement model with automatic fallback to the Lite model.
export async function llmRun({ messages, maxTokens = 160, maxLines = 0, temperature = 0.8, pref = 'auto', onToken, onProgress }) {
  let key = await resolveLLM(pref);
  const go = async k => {
    await mlm.ensure('llm', k, null, onProgress);
    return mlm.call('llm', 'generate', { messages, maxTokens, maxLines, temperature }, { onToken, onProgress });
  };
  try {
    return await go(key);
  } catch (e) {
    if (key !== 'ministral' || e.code === 'cancelled' || e.code === 'unloaded') throw e;
    localStorage.setItem('echoflow.ministralFailed', '1');
    onProgress && onProgress({ stage: 'fallback', message: 'Ministral couldn’t run on this device, so the Lite model is taking over.' });
    mlm.unload('llm');
    return go('qwen');
  }
}

export async function cachedModels() {
  const out = {};
  try {
    const c = await caches.open('transformers-cache');
    const keys = await c.keys();
    for (const m of Object.values(MODELS)) out[m.id] = keys.filter(k => k.url.includes('/' + m.id + '/')).length;
  } catch (e) { }
  let man = [];
  try { man = await db.models(); } catch (e) { }
  const bytes = {};
  man.forEach(m => { bytes[m.id] = m.bytes; });
  return { files: out, bytes };
}

export async function deleteModelCache(id) {
  let n = 0;
  try {
    const c = await caches.open('transformers-cache');
    for (const k of await c.keys()) if (k.url.includes('/' + id + '/')) { await c.delete(k); n++; }
  } catch (e) { }
  try { await db.delModel(id); } catch (e) { }
  return n;
}
