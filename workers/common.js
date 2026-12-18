// Shared helpers for the AI workers. transformers.js is loaded from the jsDelivr CDN.
import * as T from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1';
export { T };

T.env.allowLocalModels = false;
T.env.useBrowserCache = true; // weights persist in the Cache API ("transformers-cache")
try {
  // Multithreaded WASM needs SharedArrayBuffer (cross-origin isolation). GitHub Pages can't send
  // those headers, so we fall back to a single thread instead of failing.
  T.env.backends.onnx.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1;
} catch (e) { }

export async function hasGPU() {
  try { return !!(navigator.gpu && await navigator.gpu.requestAdapter()); } catch (e) { return false; }
}
export async function hasF16() {
  try { const a = navigator.gpu && await navigator.gpu.requestAdapter(); return !!(a && a.features.has('shader-f16')); } catch (e) { return false; }
}

// Aggregates per-file download progress into one byte count.
export function tracker(id) {
  const files = {};
  const total = () => { let l = 0, t = 0; for (const k in files) { l += files[k].loaded || 0; t += files[k].total || 0; } return { loaded: l, total: t }; };
  const cb = p => {
    if (p.status === 'progress' && p.file) {
      files[p.file] = { loaded: p.loaded, total: p.total };
      postMessage({ id, type: 'progress', stage: 'download', ...total(), file: p.file });
    } else if (p.status === 'initiate' && p.file) {
      postMessage({ id, type: 'progress', stage: 'file', file: p.file });
    }
  };
  return { cb, total };
}

export const isOOM = e => /memory|alloc|oom|device (was )?lost|buffer size|exceed|too large/i.test(String((e && e.message) || e));

export class Stopper extends T.InterruptableStoppingCriteria {
  constructor(onStep) { super(); this.onStep = onStep; }
  _call(ids, scores) { if (this.onStep) this.onStep(ids); return super._call(ids, scores); }
}

export function fail(id, e, code) {
  postMessage({ id, type: 'error', code: code || (isOOM(e) ? 'oom' : 'error'), message: String((e && e.message) || e) });
}
