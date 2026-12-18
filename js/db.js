// EchoFlowCacheDB — origin-scoped IndexedDB.
// Stores: audio (recordings/bounces), models (download manifest), hashes (per-file SHA-256 of model files),
// audit (hash-chained security log). Model weights live in the Cache API ("transformers-cache").
const NAME = 'EchoFlowCacheDB';
let opening = null;

function open() {
  if (!opening) {
    opening = new Promise((resolve, reject) => {
      const req = indexedDB.open(NAME, 2);
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains('audio')) d.createObjectStore('audio');
        if (!d.objectStoreNames.contains('models')) d.createObjectStore('models', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('hashes')) d.createObjectStore('hashes', { keyPath: 'url' });
        if (!d.objectStoreNames.contains('audit')) d.createObjectStore('audit', { keyPath: 'seq', autoIncrement: true });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return opening;
}

async function run(store, mode, fn) {
  const d = await open();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(req ? req.result : undefined);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export const db = {
  putAudio(key, buf) {
    const ch = [];
    for (let i = 0; i < buf.numberOfChannels; i++) ch.push(buf.getChannelData(i).slice());
    return run('audio', 'readwrite', s => s.put({ sr: buf.sampleRate, ch }, key));
  },
  async getAudio(key) {
    const v = await run('audio', 'readonly', s => s.get(key));
    if (!v || !Array.isArray(v.ch) || !v.ch.length || !(v.ch[0] instanceof Float32Array)) return null;
    const sr = Number(v.sr);
    if (!(sr >= 3000 && sr <= 384000) || v.ch.length > 8) return null; // integrity check of stored audio
    const b = new AudioBuffer({ length: v.ch[0].length, sampleRate: sr, numberOfChannels: v.ch.length });
    v.ch.forEach((c, i) => b.copyToChannel(c, i));
    return b;
  },
  delAudio: key => run('audio', 'readwrite', s => s.delete(key)),
  putModel: m => run('models', 'readwrite', s => s.put(m)),
  models: () => run('models', 'readonly', s => s.getAll()),
  delModel: id => run('models', 'readwrite', s => s.delete(id)),

  putHash: h => run('hashes', 'readwrite', s => s.put(h)),
  async hashesFor(modelId) { return (await run('hashes', 'readonly', s => s.getAll())).filter(h => h.model === modelId); },
  async delHashes(modelId) {
    const all = await this.hashesFor(modelId);
    await run('hashes', 'readwrite', s => { all.forEach(h => s.delete(h.url)); return null; });
  },

  addAudit: e => run('audit', 'readwrite', s => s.add(e)),
  allAudit: () => run('audit', 'readonly', s => s.getAll()),
  async lastAudit() {
    const d = await open();
    return new Promise((resolve, reject) => {
      const req = d.transaction('audit').objectStore('audit').openCursor(null, 'prev');
      req.onsuccess = () => resolve(req.result ? req.result.value : null);
      req.onerror = () => reject(req.error);
    });
  },
  async trimAudit(keep) {
    const d = await open();
    return new Promise((resolve, reject) => {
      const tx = d.transaction('audit', 'readwrite'), st = tx.objectStore('audit'), cnt = st.count();
      cnt.onsuccess = () => {
        let extra = cnt.result - keep;
        if (extra <= 0) return;
        st.openCursor().onsuccess = ev => { const c = ev.target.result; if (c && extra-- > 0) { c.delete(); c.continue(); } };
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
};
