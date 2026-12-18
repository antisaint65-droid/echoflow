// Shared setup for AI workers.
// Order matters: the network gateway is imported BEFORE the inference engine so every engine request is mediated.
import { configure, isOffline } from './guard.js';
import { hashStream } from '../js/sha256.js';
// transformers.js + ONNX Runtime are vendored into /vendor by the verified GitHub Actions build
// (pinned versions, npm registry signature check, SBOM). No third-party script is loaded at runtime.
import * as T from '../vendor/transformers.js';
export { T };

T.env.allowLocalModels = false;
T.env.useBrowserCache = true;
T.env.remoteHost = 'https://huggingface.co/';
try {
  T.env.backends.onnx.wasm.wasmPaths = new URL('../vendor/ort/', import.meta.url).href;
  T.env.backends.onnx.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1;
  T.env.backends.onnx.wasm.proxy = false;
} catch (e) { }

let registry = {};
export function applyConfig(m) {
  registry = Object.assign(Object.create(null), m.models || {});
  configure(m);
  T.env.allowRemoteModels = !m.offline;
}
// Only models in the trusted registry, at their pinned commit, may load.
export function revisionOf(id) {
  const r = registry[id];
  if (!r) throw Object.assign(new Error(`"${id}" is not in EchoFlow's trusted model registry`), { code: 'untrusted' });
  return r;
}

export async function hasGPU() {
  try { return !!(navigator.gpu && await navigator.gpu.requestAdapter()); } catch (e) { return false; }
}

export function tracker(id) {
  const files = {};
  const total = () => { let l = 0, t = 0; for (const k in files) { l += files[k].loaded || 0; t += files[k].total || 0; } return { loaded: l, total: t }; };
  const cb = p => {
    if (p.status === 'progress' && p.file) { files[p.file] = { loaded: p.loaded, total: p.total }; postMessage({ id, type: 'progress', stage: 'download', ...total(), file: p.file }); }
  };
  return { cb, total };
}

// Integrity check: re-hash cached weight files and compare with fingerprints recorded at download.
// Files with no recorded fingerprint get one now (baseline). Mismatch => refuse to load (fail closed).
export async function verifyCached(id, modelId, rev, expect, enabled) {
  if (!enabled) return { checked: 0 };
  let cache;
  try { cache = await caches.open('transformers-cache'); } catch (e) { return { checked: 0 }; }
  const prefix = `https://huggingface.co/${modelId}/resolve/${rev}/`;
  const keys = (await cache.keys()).filter(k => k.url.startsWith(prefix) && /\.(onnx|onnx_data)$/i.test(k.url));
  if (!keys.length) return { checked: 0 };
  const want = new Map((expect || []).map(e => [e.url, e.sha256]));
  let done = 0, total = 0;
  const sized = [];
  for (const k of keys) { const r = await cache.match(k); const n = +(r && r.headers.get('content-length')) || 0; total += n; sized.push([k, r]); }
  for (const [k, r] of sized) {
    if (!r || !r.body) continue;
    const { sha256, size } = await hashStream(r.body, n => { done += n; postMessage({ id, type: 'progress', stage: 'verify', loaded: done, total }); });
    const exp = want.get(k.url);
    if (exp && exp !== sha256) {
      throw Object.assign(new Error('A saved model file does not match its recorded fingerprint. It may be corrupted or tampered with, so it was not loaded.'), { code: 'integrity', file: k.url.slice(prefix.length) });
    }
    if (!exp) postMessage({ type: 'hash', url: k.url, sha256, size });
  }
  return { checked: keys.length };
}

export const isOOM = e => /out of memory|alloc|oom|device (was )?lost|buffer size|exceed|too large/i.test(String((e && e.message) || e));
export class Stopper extends T.InterruptableStoppingCriteria {
  constructor(onStep) { super(); this.onStep = onStep; }
  _call(ids, scores) { if (this.onStep) this.onStep(ids); return super._call(ids, scores); }
}
export function fail(id, e, code) {
  postMessage({ id, type: 'error', code: code || (e && e.code) || (isOOM(e) ? 'oom' : (isOffline() && /fetch|gateway|network/i.test(String(e && e.message)) ? 'offline' : 'error')), message: String((e && e.message) || e) });
}
