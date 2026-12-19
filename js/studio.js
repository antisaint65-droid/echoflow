// EchoFlow Studio Server client: sends a take to the user's own GPU server (the Colab notebook in /notebooks,
// or their own PC) for bigger models, and brings the results back as takes.
// Off until the user connects one. Every send is approved first, offline mode blocks it, and only HTTPS servers are allowed
// (the page's Content Security Policy limits them to Cloudflare tunnel addresses).
import { audit, authorize, settings, safeText } from './security.js';

const KEY = 'echoflow.studio.v1';
let cfg = null;
try { cfg = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { }
const save = () => { try { cfg ? localStorage.setItem(KEY, JSON.stringify(cfg)) : localStorage.removeItem(KEY); } catch (e) { } };

export const COLAB = 'https://colab.research.google.com/github/antisaint65-droid/echoflow/blob/main/notebooks/EchoFlow_Studio_Server.ipynb';
export const studio = () => cfg;
export function cleanUrl(u) {
  try {
    const x = new URL(String(u).trim());
    if (x.protocol !== 'https:' || !/\.trycloudflare\.com$/i.test(x.hostname)) return null;
    return x.origin;
  } catch (e) { return null; }
}
const host = () => cfg ? new URL(cfg.url).hostname : '';

async function call(path, opts = {}, ms = 20000) {
  if (!cfg) throw Object.assign(new Error('not connected'), { code: 'none' });
  if (settings.offline) throw Object.assign(new Error('offline'), { code: 'offline' });
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(cfg.url + path, { ...opts, signal: ac.signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', headers: { ...(opts.headers || {}), 'X-EchoFlow-Key': cfg.key } });
    if (r.status === 401) throw Object.assign(new Error('passcode'), { code: 'passcode' });
    if (!r.ok) { let d = ''; try { d = (await r.json()).detail || ''; } catch (e) { } throw Object.assign(new Error(d || 'HTTP ' + r.status), { code: 'http' }); }
    return r;
  } catch (e) {
    if (e.code) throw e;
    throw Object.assign(new Error('unreachable'), { code: 'net' });
  } finally { clearTimeout(t); }
}

export async function connect(url, key) {
  const u = cleanUrl(url);
  if (!u) throw Object.assign(new Error('bad url'), { code: 'url' });
  key = String(key || '').trim().slice(0, 100);
  if (!key) throw Object.assign(new Error('no key'), { code: 'key' });
  const ok = await authorize({
    title: 'Connect a Studio server?',
    what: 'EchoFlow will be able to send takes you choose to this server, which runs bigger music models. Nothing is sent until you approve each job.',
    resources: [`Server: ${new URL(u).hostname}`, 'Use only a server you started yourself (your Colab notebook or your own PC), or one from someone you trust.'],
    approveLabel: 'Connect'
  });
  if (!ok) return null;
  const prev = cfg; cfg = { url: u, key };
  try {
    const h = await (await call('/health', {}, 15000)).json();
    if (!h || h.app !== 'echoflow-studio') throw Object.assign(new Error('not an EchoFlow server'), { code: 'http' });
    cfg.gpu = safeText(h.gpu, 60); save(); audit('studio.connect', { host: host(), gpu: cfg.gpu });
    return h;
  } catch (e) { cfg = prev; throw e; }
}
export function disconnect() { if (cfg) audit('studio.disconnect', { host: host() }); cfg = null; save(); }
export async function health() { const h = await (await call('/health', {}, 12000)).json(); if (cfg) { cfg.gpu = safeText(h.gpu, 60); save(); } return h; }

const LABEL = { generate: 'Generate music (MusicGen Medium)', continue: 'Continue your riff', melody: 'Follow your melody (MusicGen Melody)', isolate: 'Isolate the guitar', stems: 'Split into stems' };
// Runs one job: approval → upload → wait in line → results. onState gets {state, position, elapsed}.
export async function runJob(kind, { wav = null, takeName = '', seconds = 0, params = {}, onState, signal } = {}) {
  const ok = await authorize({
    title: 'Send to your Studio server?',
    what: `${LABEL[kind] || kind} on ${host()}.`,
    resources: [wav ? `Audio: “${takeName}” (${seconds.toFixed(1)} s, ${(wav.size / 1048576).toFixed(1)} MB)` : 'No audio — only your text prompt', ...(params.prompt ? [`Prompt: ${params.prompt}`] : []), `Server: ${host()}${cfg.gpu ? ' · ' + cfg.gpu : ''}`],
    consequences: wav ? 'This recording leaves your phone and goes to that server. The EchoFlow server keeps nothing after sending the result back.' : undefined,
    approveLabel: 'Send'
  });
  if (!ok) throw Object.assign(new Error('denied'), { code: 'denied' });
  const fd = new FormData();
  fd.append('kind', kind); fd.append('params', JSON.stringify(params));
  if (wav) fd.append('audio', wav, 'take.wav');
  const { id } = await (await call('/jobs', { method: 'POST', body: fd }, 180000)).json();
  audit('studio.send', { host: host(), job: kind, bytes: wav ? wav.size : 0 });
  const t0 = performance.now();
  let fails = 0;
  for (;;) {
    if (signal && signal.aborted) { call('/jobs/' + id, { method: 'DELETE' }).catch(() => { }); throw Object.assign(new Error('cancelled'), { code: 'cancel' }); }
    await new Promise(r => setTimeout(r, 1500));
    if ((performance.now() - t0) / 60000 > 20) throw Object.assign(new Error('timeout'), { code: 'timeout' });
    let s;
    try { s = await (await call('/jobs/' + id, {}, 120000)).json(); fails = 0; }
    catch (e) { if (e.code === 'net' && ++fails < 5) continue; throw e; }
    onState && onState(s);
    if (s.state === 'error') throw Object.assign(new Error(safeText(s.error || 'server error', 200)), { code: 'job' });
    if (s.state === 'done') return s;
  }
}
// base64 WAV from the server → AudioBuffer, with size and length limits
export async function decodeB64(ctx, b64) {
  if (typeof b64 !== 'string' || b64.length > 160 * 1048576) throw new Error('too big');
  const bin = atob(b64), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  const b = await ctx.decodeAudioData(u.buffer);
  if (b.duration > 660) throw new Error('too long');
  for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) if (!Number.isFinite(d[i])) d[i] = 0; }
  return b;
}
export function friendlyStudio(e) {
  const c = e && e.code;
  if (c === 'denied') return 'Not sent.';
  if (c === 'offline') return 'Offline mode is on, so nothing can be sent. Turn it off in Security & privacy.';
  if (c === 'passcode') return 'The server refused the passcode. Run the Colab cell again and reconnect with the new link.';
  if (c === 'net') return 'Can’t reach the server. Is the Colab tab still open and running? Free sessions stop after a while — run the cell again and reconnect.';
  if (c === 'url') return 'That link isn’t a Studio server link (it should start with https:// and end in trycloudflare.com).';
  if (c === 'key') return 'Paste the passcode too.';
  if (c === 'timeout') return 'The server took too long. Try a shorter take or length.';
  if (c === 'cancel') return 'Cancelled.';
  return 'The server had a problem: ' + safeText((e && e.message) || 'unknown', 160);
}
