// Trusted model registry + ModelLifecycleManager.
// Models run only inside sandboxed Web Workers. They receive text/audio and return text/audio — they have no
// tools, no DOM, no storage handles and no way to call application functions. All permissions (downloads,
// deletes, exports) are decided here and in security.js, by the person, through trusted UI.
import { db } from './db.js';
import { settings, onSettings, audit, authorize } from './security.js';

// Trusted registry: publisher, repository and an immutable commit. Updating a model = editing this list in a
// reviewed app update; nothing updates silently.
// Keep in step with VERSION in sw.js; shown in the Labs so it's clear which build a phone is running.
export const APP_VERSION = 'v29';

export const MODELS = {
  musicgen: { id: 'Xenova/musicgen-small', rev: '6a8096dabfff72909ef5eae41461408e29ae20fd', publisher: 'Xenova (Hugging Face)', license: 'CC-BY-NC-4.0 (non-commercial use only)', label: 'MusicGen Small', kind: 'musicgen', approx: { gpu: 1250, wasm: 660 }, note: 'Audio stems, 4–12 s' },
  ministral: { id: 'mistralai/Ministral-3-3B-Instruct-2512-ONNX', rev: 'e1128d389145f96bb1c3c2625cb8ca255ffa7034', publisher: 'Mistral AI', license: 'Apache-2.0', label: 'Ministral 3 · 3B', kind: 'llm', approx: { gpu: 3000 }, gpuOnly: true, note: 'Best lyrics and arrangement tips (GPU only)' },
  qwen: { id: 'onnx-community/Qwen2.5-0.5B-Instruct', rev: 'cc5cc01a65cc3ff17bdb73a7de33d879f62599b0', publisher: 'ONNX Community (from Qwen)', license: 'Apache-2.0', label: 'Qwen2.5 · 0.5B Lite', kind: 'llm', approx: { gpu: 500, wasm: 520 }, note: 'Small fallback for low memory' },
  qwen15: { id: 'onnx-community/Qwen2.5-1.5B-Instruct', rev: 'd54957e3af1be04546436e874a60fe386041b244', publisher: 'ONNX Community (from Qwen)', license: 'Apache-2.0', label: 'Qwen2.5 · 1.5B', kind: 'llm', approx: { gpu: 1250, wasm: 1600 }, note: 'Better lyrics than Lite; runs on the CPU where the GPU garbles text' },
  whisperTiny: { id: 'Xenova/whisper-tiny.en', rev: '79fb389fc764e7c395bd330e9531d9d32ada7049', publisher: 'Xenova (from OpenAI)', license: 'Apache-2.0', label: 'Whisper tiny.en', kind: 'whisper', approx: { gpu: 160, wasm: 45 }, note: 'Fast English transcription' },
  whisperBase: { id: 'Xenova/whisper-base', rev: '64da57285918e20ea79ea5c88eed7197933abaa8', publisher: 'Xenova (from OpenAI)', license: 'Apache-2.0', label: 'Whisper base', kind: 'whisper', approx: { gpu: 220, wasm: 80 }, note: 'More accurate' }
};
const registry = () => Object.fromEntries(Object.values(MODELS).map(m => [m.id, m.rev]));
const idToKey = id => Object.keys(MODELS).find(k => MODELS[k].id === id);

// Start a worker from a blob wrapper so it inherits the page's Content Security Policy
// (a worker loaded directly from its URL would not — verified in Chrome).
export function spawn(path, classic) {
  const abs = new URL('../' + path, import.meta.url).href;
  const src = classic ? `importScripts(${JSON.stringify(abs)});` : `import ${JSON.stringify(abs)};`;
  const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
  const w = new Worker(url, classic ? {} : { type: 'module' });
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return w;
}

let capsP = null;
export function caps() {
  if (!capsP) capsP = (async () => {
    const c = { webgpu: false, fp16: false, maxBuf: 0, gpu: '', sab: typeof SharedArrayBuffer !== 'undefined' && !!self.crossOriginIsolated, mem: navigator.deviceMemory || 4, threads: navigator.hardwareConcurrency || 4 };
    try {
      if (navigator.gpu) {
        const a = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
        if (a) { c.webgpu = true; c.fp16 = a.features.has('shader-f16'); c.maxBuf = a.limits.maxBufferSize || 0; c.gpu = (a.info && [a.info.vendor, a.info.architecture].filter(Boolean).join(' ')) || ''; }
      }
    } catch (e) { }
    return c;
  })();
  return capsP;
}

// If the page dies while a model is loading (Chrome's "Aw, Snap!" when the tab runs out of memory), nothing in the
// app gets to see an error. A marker set before each load and cleared after it tells us on the next start.
const LOADING = 'echoflow.loadingModel';
export const crashedWhileLoading = (() => { try { const k = localStorage.getItem(LOADING); localStorage.removeItem(LOADING); return k; } catch (e) { return null; } })();
if (crashedWhileLoading === 'ministral') { try { localStorage.setItem('echoflow.ministralFailed2', '1'); } catch (e) { } }
if (crashedWhileLoading === 'qwen15') { try { localStorage.setItem('echoflow.qwen15Crashed', '1'); } catch (e) { } }
const markLoading = key => { try { key ? localStorage.setItem(LOADING, key) : localStorage.removeItem(LOADING); } catch (e) { } };

// Lyrics models from biggest to smallest. A model that crashed the tab while loading is skipped from then on,
// until it's picked again in the Model menu.
const LADDER = ['ministral', 'qwen15', 'qwen'];
const crashed = k => k === 'ministral' ? localStorage.getItem('echoflow.ministralFailed2') === '1' : k === 'qwen15' ? localStorage.getItem('echoflow.qwen15Crashed') === '1' : false;
const fitFrom = k => LADDER.slice(LADDER.indexOf(k)).find(x => !crashed(x)) || 'qwen';

export async function resolveLLM(pref) {
  if (LADDER.includes(pref)) return fitFrom(pref);
  const c = await caps();
  return fitFrom((c.webgpu && c.fp16 && c.mem >= 6) ? 'ministral' : c.mem >= 6 ? 'qwen15' : 'qwen');
}

function saveApproved() { try { localStorage.setItem('echoflow.security.v1', JSON.stringify(settings)); } catch (e) { } }

// Ask before any model is downloaded the first time. Approval is per model + pinned revision.
async function approveInstall(key, pref) {
  const M = MODELS[key];
  if (settings.approved[key] === M.rev) return true;
  const cached = await cachedModels();
  if ((cached.files[M.id] || 0) > 0) { settings.approved[key] = M.rev; saveApproved(); return true; }
  if (settings.offline) { const e = new Error(`${M.label} isn't on this phone yet, and offline mode is blocking downloads.`); e.code = 'offline'; throw e; }
  const c = await caps();
  const mb = (pref === 'wasm' || !c.webgpu) ? (M.approx.wasm || M.approx.gpu) : M.approx.gpu;
  const yes = await authorize({
    title: `Download ${M.label}?`,
    what: 'EchoFlow will download this AI model once and keep it on this phone. It runs entirely in your browser — nothing you create is uploaded.',
    resources: [`Publisher: ${M.publisher}`, `Source: huggingface.co/${M.id}`, `Pinned version: ${M.rev.slice(0, 12)}`, `License: ${M.license}`, `Size: about ${mb >= 1000 ? (mb / 1000).toFixed(1) + ' GB' : mb + ' MB'} (use Wi-Fi)`],
    consequences: 'Each weight file is fingerprinted (SHA-256) as it downloads and checked again before every load.',
    approveLabel: 'Download'
  });
  if (!yes) { const e = new Error('Download not approved.'); e.code = 'denied'; throw e; }
  settings.approved[key] = M.rev; saveApproved();
  audit('model.install', { model: M.id, rev: M.rev.slice(0, 12) });
  return true;
}

class ModelLifecycleManager {
  constructor() { this.slots = {}; this.subs = new Set(); }
  get budgetMB() { return Math.min(settings.aiMemGB * 1024, (navigator.deviceMemory || 4) * 1024 * 0.6); }
  subscribe(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
  emit() { this.subs.forEach(f => { try { f(this.state()); } catch (e) { } }); }
  state() { return Object.values(this.slots).map(s => ({ kind: s.kind, model: s.model, status: s.status, device: s.device, dtype: s.dtype, mb: s.mb, busy: s.pending.size > 0 })); }

  slot(kind) {
    let s = this.slots[kind];
    if (!s) {
      const w = spawn(`workers/${kind}.worker.js`);
      s = this.slots[kind] = { kind, w, model: null, status: 'idle', device: null, dtype: null, mb: 0, last: Date.now(), pending: new Map(), seq: 0 };
      w.postMessage({ type: 'config', offline: settings.offline, models: registry() });
      w.onmessage = e => this.onMsg(s, e.data);
      w.onerror = e => {
        if (e && e.preventDefault) e.preventDefault();
        const msg = (e && e.message) || '';
        const err = new Error(msg || 'The AI worker stopped unexpectedly.');
        err.code = (!msg || /import|fetch|network|load|vendor/i.test(msg)) && s.status !== 'ready' ? 'engine' : 'crash';
        audit('worker.crash', { kind, code: err.code });
        s.pending.forEach(p => { p.end(); p.rej(err); }); s.pending.clear();
        this.kill(kind);
      };
    }
    s.last = Date.now();
    return s;
  }

  onMsg(s, m) {
    if (!m || typeof m !== 'object') return;
    if (m.type === 'audit') { if (m.event === 'network.blocked') audit('network.blocked', m.detail); return; }
    if (m.type === 'hash') { this.recordHash(m); return; }
    const p = s.pending.get(m.id);
    if (!p) return;
    p.touch(m);
    if (m.type === 'progress') p.onProgress && p.onProgress(m);
    else if (m.type === 'token') p.onToken && p.onToken(m);
    else if (m.type === 'done') { p.end(); s.pending.delete(m.id); p.res(m); this.emit(); }
    else if (m.type === 'error') { p.end(); s.pending.delete(m.id); const e = new Error(m.message); e.code = m.code; p.rej(e); this.emit(); }
  }

  // Trust-on-first-download fingerprints; a later mismatch for the same pinned file is treated as tampering.
  async recordHash(m) {
    try {
      const u = new URL(m.url);
      if (u.hostname !== 'huggingface.co' || !/^[0-9a-f]{64}$/.test(m.sha256)) return;
      const mm = u.pathname.match(/^\/([^/]+\/[^/]+)\/resolve\//);
      const modelId = mm && decodeURIComponent(mm[1]);
      if (!modelId || !idToKey(modelId)) return;
      const prev = (await db.hashesFor(modelId)).find(h => h.url === m.url);
      if (prev && prev.sha256 !== m.sha256) { audit('integrity.fail', { model: modelId, file: u.pathname.split('/').pop() }); return; }
      if (!prev) {
        await db.putHash({ url: m.url, model: modelId, sha256: m.sha256, size: m.size, ts: Date.now() });
        audit('model.file.hashed', { model: modelId, file: u.pathname.split('/').pop(), sha256: m.sha256.slice(0, 16), mb: Math.round(m.size / 1048576) });
      }
    } catch (e) { }
  }

  // Every call has a watchdog: a stall timer (no progress) and a hard time limit. Either stops the worker.
  call(kind, type, payload = {}, { onProgress, onToken, transfer, stallMs = 240000 } = {}) {
    const s = this.slot(kind);
    const id = ++s.seq;
    return new Promise((res, rej) => {
      let stall = 0, hard = 0;
      // The time limit counts AI work only. Downloading or checking model files (a 3 GB model can take well over
      // the limit on phone Wi-Fi) restarts it; the stall timer still stops a download that stops making progress.
      const startHard = () => { clearTimeout(hard); hard = setTimeout(() => this.abort(kind, 'timeout'), settings.aiMaxMinutes * 60000); };
      const touch = m => {
        clearTimeout(stall); stall = setTimeout(() => this.abort(kind, 'stall'), stallMs);
        if (m && (m.stage === 'download' || m.stage === 'verify')) startHard();
      };
      const end = () => { clearTimeout(stall); clearTimeout(hard); };
      startHard(); touch();
      s.pending.set(id, { res, rej, onProgress, onToken, touch, end });
      s.w.postMessage({ id, type, ...payload }, transfer || []);
      this.emit();
    });
  }
  abort(kind, why) {
    const s = this.slots[kind];
    if (!s) return;
    audit(why === 'timeout' ? 'resource.timeout' : 'resource.stall', { kind, minutes: settings.aiMaxMinutes });
    const e = new Error(why === 'timeout' ? `Stopped: the AI hit your ${settings.aiMaxMinutes}-minute limit (you can change it in Security & privacy).` : 'Stopped: the AI stopped responding.');
    e.code = why;
    s.pending.forEach(p => { p.end(); p.rej(e); }); s.pending.clear();
    this.kill(kind);
  }

  async ensure(kind, key, pref, onProgress) {
    const M = MODELS[key];
    if (!M || M.kind !== kind) throw Object.assign(new Error('Model not in the trusted registry'), { code: 'untrusted' });
    const s0 = this.slots[kind];
    if (s0 && s0.model === key && s0.status === 'ready' && (!pref || s0.pref === pref)) { s0.last = Date.now(); return s0; }
    await approveInstall(key, pref);
    const c = await caps();
    const mb = (pref === 'wasm' || !c.webgpu) ? (M.approx.wasm || M.approx.gpu) : M.approx.gpu;
    if (mb > this.budgetMB) {
      const e = new Error(`${M.label} needs about ${(mb / 1024).toFixed(1)} GB, above your ${settings.aiMemGB} GB AI memory limit. Raise the limit in Security & privacy or pick a smaller model.`);
      e.code = 'oom'; throw e;
    }
    const s = this.slot(kind);
    const others = () => Object.values(this.slots).filter(x => x !== s && x.status === 'ready');
    while (others().reduce((a, x) => a + x.mb, 0) + mb > this.budgetMB) {
      const lru = others().filter(x => !x.pending.size).sort((a, b) => a.last - b.last)[0];
      if (!lru) break;
      this.unload(lru.kind);
    }
    s.status = 'loading'; s.model = key; this.emit();
    try {
      const expect = (await db.hashesFor(M.id)).map(h => ({ url: h.url, sha256: h.sha256 }));
      markLoading(key);
      const r = await this.call(kind, 'load', { model: key, pref, expect, verify: settings.verifyOnLoad }, { onProgress, stallMs: 300000 }).finally(() => markLoading(null));
      Object.assign(s, { status: 'ready', mb, device: r.device, dtype: r.dtype, pref, last: Date.now() });
      if (r.verified) audit('integrity.ok', { model: M.id, files: r.verified });
      audit('model.ready', { model: M.id, device: r.device });
      db.putModel({ id: M.id, key, rev: M.rev, bytes: r.bytes || 0, device: r.device, dtype: r.dtype, cachedAt: Date.now() }).catch(() => { });
      this.emit();
      return s;
    } catch (e) {
      if (e.code === 'integrity') audit('integrity.fail', { model: M.id });
      if (this.slots[kind]) this.slots[kind].status = 'error';
      this.emit();
      throw e;
    }
  }

  cancel(kind) { const s = this.slots[kind]; if (s) s.w.postMessage({ type: 'cancel' }); }
  kill(kind) { const s = this.slots[kind]; if (!s) return; try { s.w.terminate(); } catch (e) { } delete this.slots[kind]; this.emit(); }
  unload(kind) {
    const s = this.slots[kind];
    if (!s) return;
    const err = new Error('Model unloaded'); err.code = 'unloaded';
    s.pending.forEach(p => { p.end(); p.rej(err); }); s.pending.clear();
    try { s.w.postMessage({ type: 'dispose' }); } catch (e) { }
    delete this.slots[kind];
    setTimeout(() => { try { s.w.terminate(); } catch (e) { } }, 400);
    audit('model.unload', { kind });
    this.emit();
  }
  unloadExcept(kinds) { Object.values(this.slots).forEach(s => { if (!kinds.includes(s.kind) && !s.pending.size) this.unload(s.kind); }); }
  reconfigure() { Object.values(this.slots).forEach(s => s.w.postMessage({ type: 'config', offline: settings.offline, models: registry() })); }
}
export const mlm = new ModelLifecycleManager();
onSettings(() => mlm.reconfigure());

// Some phone GPUs (WebGPU fp16 on mobile drivers) load the model fine but compute garbage, which comes out as a run of
// random symbols. Real lyrics are mostly letters, so a low share of letters means the GPU output can't be trusted.
export const looksBroken = t => { const s = String(t || '').replace(/\s/g, ''); return s.length >= 12 && (s.match(/\p{L}/gu) || []).length / s.length < 0.6; };
const GPU_BAD = 'echoflow.llmGpuBad';

export async function llmRun({ messages, prefill = '', maxTokens = 160, maxLines = 0, temperature = 0.8, pref = 'auto', onToken, onProgress }) {
  const gpuBad = localStorage.getItem(GPU_BAD) === '1';
  // Ministral only runs on the GPU, so a GPU that garbles text rules it out.
  let key = await resolveLLM(pref), note = '';
  if (gpuBad && key === 'ministral') key = fitFrom('qwen15');
  if (LADDER.includes(pref) && key !== pref) {
    note = `Written by ${MODELS[key].label}: ${MODELS[pref].label} ${crashed(pref) ? 'crashed the browser while loading last time (too big for this phone’s browser memory)' : 'needs the GPU, which gave garbled text on this phone'}. To retry it, pick another model and then pick it again in the Model menu.`;
    if (onProgress) onProgress({ stage: 'fallback', message: note });
  }
  const go = async (k, dev) => {
    await mlm.ensure('llm', k, dev, onProgress);
    return mlm.call('llm', 'generate', { messages, prefill, maxTokens, maxLines, temperature }, { onToken, onProgress, stallMs: 120000 });
  };
  let r;
  try { r = await go(key, gpuBad ? 'wasm' : null); }
  catch (e) {
    // Only a device problem (no WebGPU, out of memory, crash) means Ministral can't run here. A dropped or slow
    // download is not: keep Ministral so the next try can finish it, instead of switching to Lite for good.
    const netErr = e.code === 'net' || e.code === 'stall' || /fetch|network|load failed|connection|gateway/i.test(String(e.message));
    if (key !== 'ministral' || netErr || ['cancelled', 'unloaded', 'denied', 'offline', 'integrity', 'timeout', 'engine'].includes(e.code)) throw e;
    localStorage.setItem('echoflow.ministralFailed2', '1');
    mlm.unload('llm');
    key = fitFrom('qwen15');
    if (onProgress) onProgress({ stage: 'fallback', message: `Ministral couldn’t run on this device, so ${MODELS[key].label} is taking over.` });
    r = await go(key, gpuBad ? 'wasm' : null);
  }
  if (r.device === 'webgpu' && looksBroken(r.text)) {
    localStorage.setItem(GPU_BAD, '1');
    audit('llm.gpu.garbled', { model: key });
    note = 'This phone’s GPU gave garbled text, so it was rewritten on the CPU (slower, but reliable).';
    if (onProgress) onProgress({ stage: 'fallback', message: note });
    if (onToken) onToken({ text: '' });
    mlm.unload('llm');
    if (key === 'ministral') key = fitFrom('qwen15');
    r = await go(key, 'wasm');
  }
  if (looksBroken(r.text)) throw Object.assign(new Error(`${MODELS[key].label} gave garbled text on the ${r.device === 'webgpu' ? 'GPU' : 'CPU'} (app ${APP_VERSION}). Try again, or pick another model in the Model menu.`), { code: 'garbled' });
  return { ...r, note, model: key };
}

export async function cachedModels() {
  const out = {};
  try {
    const c = await caches.open('transformers-cache'), keys = await c.keys();
    for (const m of Object.values(MODELS)) out[m.id] = keys.filter(k => k.url.includes('/' + m.id + '/')).length;
  } catch (e) { }
  let man = [];
  try { man = await db.models(); } catch (e) { }
  const bytes = {};
  man.forEach(m => { bytes[m.id] = m.bytes; });
  return { files: out, bytes };
}

// Deleting a model always goes through the trusted authorization prompt.
export async function deleteModelCache(id) {
  const key = idToKey(id), M = MODELS[key];
  const ok = await authorize({
    title: `Delete ${M ? M.label : id}?`, what: 'This removes the downloaded model files from this phone to free space.',
    resources: [`huggingface.co/${id}`], consequences: 'You can download it again later (you’ll be asked first).', approveLabel: 'Delete'
  });
  if (!ok) return -1;
  Object.values(mlm.slots).forEach(s => { if (s.model === key) mlm.unload(s.kind); });
  let n = 0;
  try { const c = await caches.open('transformers-cache'); for (const k of await c.keys()) if (k.url.includes('/' + id + '/')) { await c.delete(k); n++; } } catch (e) { }
  try { await db.delModel(id); await db.delHashes(id); } catch (e) { }
  if (key) { delete settings.approved[key]; saveApproved(); }
  audit('model.delete', { model: id, files: n });
  return n;
}
