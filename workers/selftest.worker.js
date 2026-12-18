// Probes the AI sandbox: is the page CSP inherited, and does the gateway deny what it should?
const out = {};
(async () => {
  // 1) Raw fetch (before the gateway is installed) to an unapproved site must be stopped by CSP.
  let cspViolation = false;
  self.addEventListener('securitypolicyviolation', () => { cspViolation = true; });
  try { await fetch('https://example.com/echoflow-worker-probe', { cache: 'no-store' }); out.cspBlocked = false; }
  catch (e) { await new Promise(r => setTimeout(r, 150)); out.cspBlocked = cspViolation; }
  // 2) Gateway rules.
  const g = await import('./guard.js');
  g.configure({ offline: false, models: { 'Xenova/whisper-tiny.en': '79fb389fc764e7c395bd330e9531d9d32ada7049' } });
  const pinned = 'https://huggingface.co/Xenova/whisper-tiny.en/resolve/79fb389fc764e7c395bd330e9531d9d32ada7049/';
  out.hostBlocked = g.check('https://example.com/x.onnx', 'GET') === 'host';
  out.modelBlocked = g.check('https://huggingface.co/evil/model/resolve/79fb389fc764e7c395bd330e9531d9d32ada7049/model.onnx', 'GET') === 'model';
  out.revBlocked = g.check('https://huggingface.co/Xenova/whisper-tiny.en/resolve/main/config.json', 'GET') === 'unpinned';
  out.extBlocked = g.check(pinned + 'pytorch_model.bin', 'GET') === 'filetype';
  out.postBlocked = g.check(pinned + 'config.json', 'POST') === 'method';
  const allowedOnline = g.check(pinned + 'onnx/encoder_model.onnx', 'GET') === null;
  g.configure({ offline: true, models: { 'Xenova/whisper-tiny.en': '79fb389fc764e7c395bd330e9531d9d32ada7049' } });
  out.offlineBlocked = allowedOnline && g.check(pinned + 'onnx/encoder_model.onnx', 'GET') === 'offline';
  let gatewayThrew = false;
  try { await fetch('https://example.com/y'); } catch (e) { gatewayThrew = /gateway/.test(e.message); }
  out.hostBlocked = out.hostBlocked && gatewayThrew;
  out.noSockets = typeof WebSocket === 'undefined' && typeof XMLHttpRequest === 'undefined' && typeof EventSource === 'undefined';
  postMessage(out);
})().catch(e => postMessage({ error: String(e) }));
