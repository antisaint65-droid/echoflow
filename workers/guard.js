// EchoFlow network gateway for AI workers — DEFAULT DENY.
// Imported first by every AI worker, before the inference engine, so the engine's fetch() goes through here.
// Second, independent layer: these workers are started from a blob wrapper, so they inherit the page's
// Content Security Policy (connect-src allowlist) too.
import { Sha256 } from '../js/sha256.js';

const realFetch = self.fetch.bind(self);
let cfg = { offline: true, models: {} }; // nothing allowed until the main thread configures the trusted registry
export function configure(c) {
  cfg = { offline: c.offline === true, models: Object.assign(Object.create(null), c.models || {}) };
}
export const isOffline = () => cfg.offline;

const FILE_OK = /\.(onnx|onnx_data|json|txt|model|jinja)$/i; // weights must be ONNX; no pickle/.bin/.pt
const audit = (event, detail) => { try { postMessage({ type: 'audit', event, detail }); } catch (e) { } };
const short = u => { try { const x = new URL(u); return x.host + x.pathname.slice(0, 90); } catch (e) { return String(u).slice(0, 90); } };

export function check(url, method) {
  let u;
  try { u = new URL(url, self.location.href); } catch (e) { return 'bad-url'; }
  if (method !== 'GET' && method !== 'HEAD') return 'method';
  if (u.origin === self.location.origin) return /\/(vendor|js|workers)\//.test(u.pathname) ? null : 'path';
  if (cfg.offline) return 'offline';
  if (u.protocol !== 'https:' || u.hostname !== 'huggingface.co') return 'host';
  const m = u.pathname.match(/^\/([^/]+\/[^/]+)\/resolve\/([0-9a-f]{40})\/([^?#]+)$/);
  if (!m) return 'unpinned';
  const rev = cfg.models[decodeURIComponent(m[1])];
  if (!rev) return 'model';
  if (rev !== m[2]) return 'revision';
  if (!FILE_OK.test(m[3]) || m[3].includes('..')) return 'filetype';
  return null;
}

self.fetch = async (input, init = {}) => {
  const url = typeof input === 'string' ? input : (input && input.url) || String(input);
  const method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
  const why = check(url, method);
  if (why) {
    audit('network.blocked', { to: short(url), reason: why });
    throw new TypeError('Blocked by EchoFlow network gateway (' + why + ')');
  }
  const res = await realFetch(input, { ...init, method, credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'follow', cache: 'no-store' });
  const u = new URL(url, self.location.href);
  if (u.hostname === 'huggingface.co' && res.ok && res.body && /\.(onnx|onnx_data)$/i.test(u.pathname)) {
    // Fingerprint every weight file as it downloads, hashing each chunk as it passes through. (A tee() here let the
    // hashing side fall behind on multi-GB files and pile up a second copy of the download in memory.)
    const s = new Sha256();
    const a = res.body.pipeThrough(new TransformStream({
      transform(chunk, ctl) { s.update(chunk); ctl.enqueue(chunk); },
      flush() { postMessage({ type: 'hash', url: u.href, sha256: s.hex(), size: s.total }); }
    }));
    return new Response(a, { status: res.status, statusText: res.statusText, headers: res.headers });
  }
  return res;
};
// Remove other ways to open connections from inside the AI sandbox.
for (const k of ['XMLHttpRequest', 'WebSocket', 'EventSource', 'WebTransport', 'RTCPeerConnection']) {
  try { Object.defineProperty(self, k, { value: undefined, configurable: false, writable: false }); } catch (e) { try { self[k] = undefined; } catch (er) { } }
}
