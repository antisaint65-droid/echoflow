// Phone AI app client: lets Lyric Lab use a bigger model running in a separate Android app on the same phone
// (OlliteRT, or any app with an OpenAI-style /v1/chat/completions server). That app runs outside Chrome, so
// Chrome's per-tab memory limit doesn't apply to it.
// Only loopback addresses (127.0.0.1 / localhost) are accepted, so lyrics never leave the phone. The page's
// Content Security Policy also allows only those addresses for this. Connecting needs the person's approval.
import { audit, authorize, safeText } from './security.js';
import { isChatter } from './chatter.js';

const KEY = 'echoflow.phoneai.v1';
let cfg = null;
try { cfg = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { }
const save = () => { try { cfg ? localStorage.setItem(KEY, JSON.stringify(cfg)) : localStorage.removeItem(KEY); } catch (e) { } };

export const DEFAULT_PORT = 8000;
export const phoneAI = () => cfg;
export const appOrigin = () => location.origin;

// "8000", "127.0.0.1:8000" or "http://localhost:8000/v1" → "http://127.0.0.1:8000". Anything not on this phone → null.
export function cleanAddr(v) {
  let s = String(v ?? '').trim();
  if (!s) s = String(DEFAULT_PORT);
  if (/^\d{2,5}$/.test(s)) s = '127.0.0.1:' + s;
  if (!/^[a-z]+:\/\//i.test(s)) s = 'http://' + s;
  try {
    const u = new URL(s);
    if (u.protocol !== 'http:' || u.username || u.password) return null;
    if (!['127.0.0.1', 'localhost'].includes(u.hostname)) return null;
    const port = +(u.port || 80);
    if (port < 1024 || port > 65535) return null;
    return `http://${u.hostname}:${port}`;
  } catch (e) { return null; }
}

const err = (code, msg) => Object.assign(new Error(msg || code), { code });
async function req(c, path, opts = {}, ms = 15000, signal) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
  const stop = () => ac.abort(); if (signal) signal.addEventListener('abort', stop);
  const headers = { Accept: 'application/json', ...(opts.headers || {}) };
  if (c.key) headers.Authorization = 'Bearer ' + c.key;
  try {
    // targetAddressSpace tells Chrome this is a request to the phone itself, so it can ask for the
    // "local network" permission instead of blocking it. Browsers that don't know the option ignore it.
    const r = await fetch(c.url + path, { ...opts, headers, signal: ac.signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', targetAddressSpace: 'loopback' });
    if (r.status === 401) throw err('key');
    if (r.status === 403) throw err('origin');
    if (!r.ok) { let d = ''; try { const j = await r.json(); d = (j.error && (j.error.message || j.error)) || j.detail || ''; } catch (e) { } throw err('http', safeText(String(d || 'HTTP ' + r.status), 160)); }
    return r;
  } catch (e) {
    if (e.code) throw e;
    if (signal && signal.aborted) throw err('cancelled');
    if (ac.signal.aborted) throw err('timeout');
    throw err('net');
  } finally { clearTimeout(t); if (signal) signal.removeEventListener('abort', stop); }
}

// A blocked cross-origin read and a stopped app look the same to fetch(). A no-cors request can still tell them
// apart: it succeeds (with an unreadable reply) when the app is running but hasn't allowed EchoFlow's address.
async function reachableButBlocked(c) {
  try { await fetch(c.url + '/v1/models', { mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', targetAddressSpace: 'loopback' }); return true; }
  catch (e) { return false; }
}

async function models(c) {
  let j;
  try { j = await (await req(c, '/v1/models')).json(); }
  catch (e) { if (e.code === 'net' && await reachableButBlocked(c)) throw err('origin'); throw e; }
  const ids = (Array.isArray(j && j.data) ? j.data : []).map(m => safeText(m && m.id, 80)).filter(Boolean);
  if (!ids.length) throw err('nomodel');
  return ids;
}

export async function connect(addr, key) {
  const url = cleanAddr(addr);
  if (!url) throw err('url');
  key = String(key || '').trim().slice(0, 200);
  const ok = await authorize({
    title: 'Connect to your phone AI app?',
    what: 'Lyric Lab will send the lines in the lyric booth to an AI app running on this phone, and show what it writes back.',
    resources: [`Address: ${url} (this phone only)`, 'Lyrics never leave the phone: EchoFlow only allows addresses on this phone for this.'],
    approveLabel: 'Connect'
  });
  if (!ok) return null;
  const c = { url, key, model: '' };
  const ids = await models(c);
  c.model = ids[0];
  cfg = c; save(); audit('phoneai.connect', { addr: url, model: c.model });
  return c;
}
export function disconnect() { if (cfg) audit('phoneai.disconnect', { addr: cfg.url }); cfg = null; save(); }
export async function check() {
  if (!cfg) throw err('none');
  const ids = await models(cfg);
  if (!ids.includes(cfg.model)) { cfg.model = ids[0]; save(); }
  return cfg;
}

// Gemma and other "thinking" models may put their reasoning in <think> tags; only the answer is kept.
export const stripThink = t => String(t || '').replace(/<think>[\s\S]*?(?:<\/think>|$)/gi, '').replace(/^\s+/, '');

// Streams a chat completion. onToken gets { text } with everything written so far. Stops once maxLines
// lines are complete, like the in-browser models.
export async function chat({ messages, maxTokens = 160, maxLines = 0, temperature = 0.8, onToken, signal }) {
  if (!cfg) throw err('none');
  const body = JSON.stringify({ model: cfg.model, messages, max_tokens: maxTokens, temperature, stream: true });
  const r = await req(cfg, '/v1/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' }, body }, 180000, signal);
  let raw = '', text = '';
  const enough = () => { if (!maxLines) return false; const n = text.split('\n').map(s => s.trim()).filter(s => s && !isChatter(s)).length; return n > maxLines || (n === maxLines && /\n\s*$/.test(text)); };
  const ct = r.headers.get('content-type') || '';
  if (!/event-stream/i.test(ct)) {
    // A server that ignores stream:true sends one JSON reply.
    const j = await r.json();
    raw = String((j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '').slice(0, 8000);
    text = stripThink(raw); onToken && onToken({ text });
    return { text, model: cfg.model };
  }
  const rd = r.body.getReader(), dec = new TextDecoder();
  let buf = '';
  try {
    for (;;) {
      const { value, done } = await rd.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (!line.startsWith('data:')) continue;
        const d = line.slice(5).trim();
        if (d === '[DONE]') return { text, model: cfg.model };
        let j; try { j = JSON.parse(d); } catch (e) { continue; }
        if (j.error) throw err('http', safeText(String(j.error.message || j.error), 160));
        const piece = j.choices && j.choices[0] && j.choices[0].delta && j.choices[0].delta.content;
        if (typeof piece !== 'string' || !piece) continue;
        raw += piece; if (raw.length > 8000) return { text, model: cfg.model };
        text = stripThink(raw);
        onToken && onToken({ text });
        if (enough()) return { text, model: cfg.model };
      }
    }
  } catch (e) {
    if (e.code) throw e;
    if (signal && signal.aborted) throw err('cancelled');
    throw err('net');
  } finally { try { rd.cancel(); } catch (e) { } }
  return { text, model: cfg.model };
}

export function friendlyPhone(e) {
  const c = e && e.code;
  if (c === 'url') return 'That isn’t an address on this phone. Type the port number the AI app shows (for example 8000).';
  if (c === 'origin') return `The AI app is running but hasn’t allowed EchoFlow yet. In OlliteRT, open Settings → CORS origins, enter ${appOrigin()} and restart the server.`;
  if (c === 'key') return 'The AI app wants a bearer token. Copy it from the app’s settings into the Token box here.';
  if (c === 'net') return 'Can’t reach the AI app. Open it and press Start, then try again. If Chrome asked about your local network, tap Allow.';
  if (c === 'nomodel') return 'The AI app has no model loaded. Pick and load one in the app first.';
  if (c === 'timeout') return 'The AI app took too long to answer.';
  if (c === 'cancelled') return 'Stopped.';
  if (c === 'none') return 'Connect your phone AI app first.';
  return 'The AI app had a problem: ' + safeText((e && e.message) || 'unknown', 160);
}
