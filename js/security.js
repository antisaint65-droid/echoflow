// EchoFlow security core (main thread, outside every AI model).
// - Settings: offline mode, verify-on-load, resource limits (user-controlled only).
// - Hash-chained, append-only audit log in IndexedDB.
// - authorize(): the ONLY way sensitive operations get approval — a trusted UI prompt, never model output.
// - Self-test that checks the security boundaries actually hold in this browser.
import { db } from './db.js';

/* ---------------- settings (user-controlled) ---------------- */
const SKEY = 'echoflow.security.v1';
const DEFAULTS = { offline: false, verifyOnLoad: true, aiMemGB: 3, aiMaxMinutes: 6, approved: {} };
export const settings = (() => {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(SKEY)) || {}; } catch (e) { }
  const out = { ...DEFAULTS, ...s };
  out.offline = out.offline === true;
  out.verifyOnLoad = out.verifyOnLoad !== false;
  out.aiMemGB = [1, 2, 3, 4].includes(out.aiMemGB) ? out.aiMemGB : 3;
  out.aiMaxMinutes = [3, 6, 10, 20].includes(out.aiMaxMinutes) ? out.aiMaxMinutes : 6;
  if (!out.approved || typeof out.approved !== 'object') out.approved = {};
  return out;
})();
const listeners = new Set();
export function onSettings(fn) { listeners.add(fn); }
export function saveSettings() {
  try { localStorage.setItem(SKEY, JSON.stringify(settings)); } catch (e) { }
  listeners.forEach(f => { try { f(settings); } catch (e) { } });
}

/* ---------------- text hygiene ---------------- */
export const safeText = (s, max = 200) => String(s ?? '').replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, ' ').slice(0, max);
export const safeColor = (c, fb) => /^#[0-9a-f]{6}$/i.test(String(c)) ? c : fb;
export const safeId = s => /^[a-z0-9_-]{1,48}$/i.test(String(s)) ? String(s) : null;

/* ---------------- audit log (hash-chained) ---------------- */
async function sha256hex(str) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
  return Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
}
function scrub(detail) {
  const out = {};
  for (const [k, v] of Object.entries(detail || {})) {
    if (/token|password|secret|cookie|credential|auth/i.test(k)) continue;
    if (typeof v === 'number' || typeof v === 'boolean') out[k] = v;
    else if (v != null) out[k] = safeText(v, 200);
  }
  return out;
}
let tail = null, chain = Promise.resolve();
const MAX_AUDIT = 3000;
export function audit(type, detail) {
  const ts = Date.now();
  chain = chain.then(async () => {
    if (tail === null) { const last = await db.lastAudit().catch(() => null); tail = last ? last.hash : 'genesis'; }
    const e = { ts, type: safeText(type, 60), detail: scrub(detail), prev: tail };
    e.hash = await sha256hex(JSON.stringify([e.ts, e.type, e.detail, e.prev]));
    await db.addAudit(e);
    tail = e.hash;
    if (Math.random() < 0.02) await db.trimAudit(MAX_AUDIT);
  }).catch(() => { });
  return chain;
}
export async function verifyAudit() {
  await chain;
  const all = await db.allAudit();
  for (let i = 0; i < all.length; i++) {
    const e = all[i];
    const h = await sha256hex(JSON.stringify([e.ts, e.type, e.detail, e.prev]));
    if (h !== e.hash || (i > 0 && e.prev !== all[i - 1].hash)) return { ok: false, count: all.length, at: i };
  }
  return { ok: true, count: all.length };
}

/* ---------------- authorization (trusted UI) ---------------- */
// Returns true only if the person approves this exact operation in this prompt.
export function authorize({ title, what, resources = [], consequences, irreversible = false, confirmWord = 'DELETE', approveLabel = 'Approve' }) {
  return new Promise(resolve => {
    const prev = document.activeElement;
    const ov = document.createElement('div');
    ov.className = 'authov';
    ov.setAttribute('role', 'alertdialog'); ov.setAttribute('aria-modal', 'true');
    const box = document.createElement('div'); box.className = 'authbox'; ov.appendChild(box);
    const h = document.createElement('h2'); h.textContent = title; box.appendChild(h);
    const p = document.createElement('p'); p.textContent = what; box.appendChild(p);
    if (resources.length) {
      const ul = document.createElement('ul');
      resources.slice(0, 12).forEach(r => { const li = document.createElement('li'); li.textContent = safeText(r, 160); ul.appendChild(li); });
      if (resources.length > 12) { const li = document.createElement('li'); li.textContent = `…and ${resources.length - 12} more`; ul.appendChild(li); }
      box.appendChild(ul);
    }
    if (consequences) { const c = document.createElement('p'); c.className = 'authwarn'; c.textContent = consequences; box.appendChild(c); }
    let input = null;
    if (irreversible) {
      const l = document.createElement('label'); l.className = 'authtype';
      l.textContent = `This can't be undone. Type ${confirmWord} to confirm.`;
      input = document.createElement('input'); input.className = 'in'; input.autocomplete = 'off'; input.spellcheck = false;
      l.appendChild(input); box.appendChild(l);
    }
    const row = document.createElement('div'); row.className = 'authrow';
    const no = document.createElement('button'); no.textContent = 'Cancel';
    const yes = document.createElement('button'); yes.className = irreversible ? 'danger-btn' : 'cta'; yes.textContent = approveLabel;
    if (input) { yes.disabled = true; input.addEventListener('input', () => { yes.disabled = input.value.trim().toUpperCase() !== confirmWord; }); }
    row.append(no, yes); box.appendChild(row);
    const done = ok => {
      ov.remove(); document.removeEventListener('keydown', esc, true);
      audit(ok ? 'auth.approved' : 'auth.denied', { op: title, n: resources.length });
      try { prev && prev.focus && prev.focus(); } catch (e) { }
      resolve(ok);
    };
    const esc = e => { if (e.key === 'Escape') { e.stopPropagation(); done(false); } };
    no.onclick = () => done(false);
    yes.onclick = () => { if (!yes.disabled) done(true); };
    ov.addEventListener('click', e => { if (e.target === ov) done(false); });
    document.addEventListener('keydown', esc, true);
    document.body.appendChild(ov);
    (input || no).focus();
  });
}

/* ---------------- self-test of security boundaries ---------------- */
export async function selfTest(spawn) {
  const R = [];
  const add = (name, pass, note) => R.push({ name, pass, note });
  const meta = document.querySelector('meta[http-equiv="Content-Security-Policy"]');
  const csp = meta ? meta.content : '';
  add('Content Security Policy is active', /default-src 'none'/.test(csp) && !/'unsafe-eval'/.test(csp), csp ? 'default-src none; no unsafe-eval' : 'missing');
  add('No inline scripts allowed', !/script-src[^;]*'unsafe-inline'/.test(csp), 'script-src has no unsafe-inline');
  // Page cannot reach unapproved sites.
  const viol = new Promise(r => { const f = e => { if (e.violatedDirective.startsWith('connect-src')) { document.removeEventListener('securitypolicyviolation', f); r(true); } }; document.addEventListener('securitypolicyviolation', f); setTimeout(() => r(false), 3000); });
  let reached = false;
  try { await fetch('https://example.com/echoflow-probe', { cache: 'no-store' }); reached = true; } catch (e) { }
  add('Page blocked from unapproved websites', !reached && await viol, 'test request to example.com');
  let evalOK = false;
  try { (0, eval)('1'); evalOK = true; } catch (e) { }
  add('Dynamic code (eval) blocked', !evalOK, 'eval throws');
  add('Not embedded in another site', window.top === window.self, window.top === window.self ? 'top-level window' : 'framed');
  add('Secure connection', location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1', location.protocol);
  // AI worker sandbox: CSP inheritance + network gateway.
  try {
    const r = await new Promise((res, rej) => {
      const w = spawn('workers/selftest.worker.js');
      const t = setTimeout(() => { w.terminate(); rej(new Error('timeout')); }, 8000);
      w.onmessage = e => { if (e.data && e.data.type) return; clearTimeout(t); w.terminate(); res(e.data); };
      w.onerror = e => { clearTimeout(t); w.terminate(); rej(new Error(e.message || 'worker error')); };
    });
    add('AI workers inherit the security policy', r.cspBlocked, 'raw request from worker blocked by CSP');
    add('AI gateway denies unapproved hosts', r.hostBlocked, 'example.com refused');
    add('AI gateway denies unapproved models', r.modelBlocked, 'unknown repo refused');
    add('AI gateway denies unpinned versions', r.revBlocked, '"main" branch refused, pinned commit only');
    add('AI gateway refuses pickle/.bin files', r.extBlocked, 'only .onnx/.json/.txt');
    add('AI gateway denies uploads (POST)', r.postBlocked, 'GET only');
    add('Offline mode blocks all downloads', r.offlineBlocked, 'approved model refused when offline');
    add('No WebSocket/XHR in AI workers', r.noSockets, 'APIs removed');
  } catch (e) { add('AI worker sandbox test ran', false, e.message); }
  const a = await verifyAudit();
  add('Security log is intact', a.ok, `${a.count} entries, hash chain ${a.ok ? 'verified' : 'BROKEN at #' + a.at}`);
  let persisted = false; try { persisted = await navigator.storage.persisted(); } catch (e) { }
  R.push({ name: 'Storage protected from auto-cleanup', pass: true, info: !persisted, note: persisted ? 'persistent' : 'optional — Chrome decides; installing the app helps' });
  audit('security.selftest', { passed: R.filter(x => x.pass).length, total: R.length });
  return R;
}

/* ---------------- Security & privacy panel ---------------- */
const TYPES = {
  'auth.approved': 'You approved', 'auth.denied': 'You declined', 'model.install': 'Model download started', 'model.ready': 'Model loaded',
  'model.unload': 'Model unloaded', 'model.delete': 'Model deleted', 'model.file.hashed': 'Model file fingerprinted', 'integrity.ok': 'Model files verified',
  'integrity.fail': 'MODEL FILES FAILED VERIFICATION', 'network.blocked': 'Network request blocked', 'resource.timeout': 'AI stopped (time limit)',
  'resource.stall': 'AI stopped (not responding)', 'mic.granted': 'Microphone allowed', 'mic.denied': 'Microphone blocked', 'export.wav': 'WAV exported',
  'export.project': 'Project file exported', 'import.project': 'Project file imported', 'project.trash': 'Project moved to trash', 'project.restore': 'Project restored',
  'project.purge': 'Project permanently deleted', 'take.delete': 'Lab take deleted', 'settings.change': 'Security setting changed', 'security.selftest': 'Security self-test run',
  'move.daw': 'Lab audio moved to DAW', 'worker.crash': 'AI worker crashed', 'app.start': 'App opened',
  'phoneai.connect': 'Phone AI app connected', 'phoneai.disconnect': 'Phone AI app disconnected', 'studio.connect': 'Studio server connected', 'studio.disconnect': 'Studio server disconnected', 'studio.send': 'Take sent to Studio server',
  'file.import': 'File opened', 'file.save': 'File saved to phone', 'file.share': 'File shared', 'take.cleanup': 'Take cleaned up'
};
export async function openSecurityPanel(spawn) {
  document.getElementById('secov')?.remove();
  const ov = document.createElement('div'); ov.className = 'ov on'; ov.id = 'secov'; ov.style.zIndex = 70;
  const sh = document.createElement('div'); sh.className = 'sh'; sh.setAttribute('role', 'dialog'); ov.appendChild(sh);
  const log = (await db.allAudit().catch(() => [])).slice(-120).reverse();
  const chainOk = await verifyAudit();
  const sel = (id, vals, cur, fmt) => `<select id="${id}">${vals.map(v => `<option value="${v}"${v === cur ? ' selected' : ''}>${fmt(v)}</option>`).join('')}</select>`;
  sh.innerHTML = `<div class="shh"><h2>Security &amp; privacy</h2><button class="xb" data-x aria-label="Close">✕</button></div>
  <div class="card" style="margin-top:0"><p class="hint" style="margin:0"><b>Everything you make stays on this phone</b> unless you connect your own Studio server. Projects, recordings, lyrics and AI results are never uploaded anywhere else. Network traffic is limited to downloading approved AI models from huggingface.co after you approve each one (that reveals your IP address and browser to Hugging Face, nothing you created) and, only if you connect one, sending takes you approve to your Studio server.</p></div>
  <div class="card"><label class="ck"><input type="checkbox" id="sOff"${settings.offline ? ' checked' : ''}> <span><b>Offline mode</b> — block all model downloads; use only models already on this phone</span></label>
  <label class="ck"><input type="checkbox" id="sVer"${settings.verifyOnLoad ? ' checked' : ''}> <span><b>Verify model files every time they load</b> (slower start, catches tampering)</span></label>
  <label class="sl"><span>AI memory limit</span>${sel('sMem', [1, 2, 3, 4], settings.aiMemGB, v => v + ' GB')}<output></output></label>
  <label class="sl"><span>AI time limit</span>${sel('sMin', [3, 6, 10, 20], settings.aiMaxMinutes, v => v + ' min per task')}<output></output></label></div>
  <div class="card"><h3>Security self-test</h3><p class="hint" style="margin:4px 0 8px">Checks that the protections are actually working in this browser right now.</p><button class="cta" id="sTest">Run self-test</button><div id="sRes"></div></div>
  <div class="card"><h3>Network allowlist</h3><p class="hint" style="margin:4px 0 0">Default: deny. AI workers may only download pinned versions of the approved models below from huggingface.co (HTTPS, GET only). If you connect a Studio server, the page (never the AI workers) may also send takes you approve to that server, which must be an HTTPS Cloudflare tunnel address (*.trycloudflare.com). If you connect a phone AI app, the page may also send the lines in the lyric booth to that app at a 127.0.0.1 or localhost address, which never leaves this phone. Every other site is blocked by the browser's Content Security Policy and by EchoFlow's gateway.</p></div>
  <div class="card"><div class="ch3"><h3 style="flex:1">Activity log</h3><span class="guard" style="color:${chainOk.ok ? 'var(--mint)' : 'var(--rec)'}">${chainOk.ok ? 'Tamper check passed' : 'Tamper check FAILED'}</span></div>
  <div class="slog">${log.map(e => `<div><time>${new Date(e.ts).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</time> <b>${esc(TYPES[e.type] || e.type)}</b> <span>${esc(Object.entries(e.detail || {}).map(([k, v]) => k + ': ' + v).join(' · '))}</span></div>`).join('') || '<p class="hint">Nothing yet.</p>'}</div></div>
  <div class="card"><h3>Your data</h3><p class="hint" style="margin:4px 0 8px">Download a backup of all your projects (not audio). AI models can't export, share or delete anything — only you can, from buttons like these.</p><button id="sExp">Download projects backup (.json)</button></div>`;
  document.body.appendChild(ov);
  const close = () => ov.remove();
  ov.addEventListener('click', async e => {
    if (e.target === ov || e.target.closest('[data-x]')) return close();
    if (e.target.id === 'sTest') {
      const res = sh.querySelector('#sRes'); res.textContent = 'Running…';
      const r = await selfTest(spawn);
      const pass = r.filter(x => x.pass && !x.info).length, tot = r.filter(x => !x.info).length;
      res.innerHTML = `<p class="hint" style="margin:10px 0 6px"><b>${pass} of ${tot} security checks passed.</b></p>` + r.map(x => `<div class="strow"><span class="${x.info ? '' : x.pass ? 'ok' : 'bad'}">${x.info ? 'i' : x.pass ? '✓' : '✕'}</span><span>${esc(x.name)}<small>${esc(x.note || '')}</small></span></div>`).join('');
    }
    if (e.target.id === 'sExp') {
      const raw = localStorage.getItem('echoflow.projects.v2') || '{}';
      const blob = new Blob([raw], { type: 'application/json' }), url = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = url; a.download = 'echoflow-projects-backup.json'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 8000);
      audit('export.project', { scope: 'all projects' });
    }
  });
  ov.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'sOff') settings.offline = t.checked;
    else if (t.id === 'sVer') settings.verifyOnLoad = t.checked;
    else if (t.id === 'sMem') settings.aiMemGB = +t.value;
    else if (t.id === 'sMin') settings.aiMaxMinutes = +t.value;
    else return;
    saveSettings();
    audit('settings.change', { offline: settings.offline, verify: settings.verifyOnLoad, memGB: settings.aiMemGB, minutes: settings.aiMaxMinutes });
  });
}
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const st = document.createElement('style');
st.textContent = `.authov{position:fixed;inset:0;z-index:100;background:rgba(5,6,10,.8);display:flex;align-items:center;justify-content:center;padding:16px}
.authbox{background:var(--s1);border:1px solid var(--hair);border-radius:18px;padding:18px;width:min(100%,440px);max-height:90dvh;overflow:auto;box-shadow:0 20px 60px #000a}
.authbox h2{margin:0 0 8px;font-size:19px}.authbox p{margin:6px 0;font-size:14.5px;line-height:1.45}.authbox ul{margin:6px 0;padding-left:20px;font-size:14px;color:var(--dim)}
.authwarn{color:var(--solo)}.authtype{display:grid;gap:6px;font-size:14px;margin-top:10px}.authrow{display:flex;gap:8px;justify-content:flex-end;margin-top:14px}.authrow button{min-width:110px}
.danger-btn{background:var(--rec);color:#fff;border:0;font-weight:700}.danger-btn:disabled{opacity:.4}
.slog{max-height:260px;overflow:auto;font-size:12.5px;display:grid;gap:4px;margin-top:6px;-webkit-user-select:text;user-select:text}.slog time{color:var(--dim)}.slog span{color:var(--dim)}
.strow{display:grid;grid-template-columns:22px 1fr;gap:6px;font-size:13.5px;margin:4px 0}.strow small{display:block;color:var(--dim);font-size:12px}.strow .ok{color:var(--mint);font-weight:700}.strow .bad{color:var(--rec);font-weight:700}
.ck span{line-height:1.35}`;
document.head.appendChild(st);
