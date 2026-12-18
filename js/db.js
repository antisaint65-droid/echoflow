// EchoFlowCacheDB — IndexedDB for recorded/bounced audio and the manifest of downloaded AI models.
// Model weights themselves live in the Cache API ("transformers-cache"), managed by transformers.js.
const NAME = 'EchoFlowCacheDB';
let opening = null;

function open() {
  if (!opening) {
    opening = new Promise((resolve, reject) => {
      const req = indexedDB.open(NAME, 1);
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains('audio')) d.createObjectStore('audio');
        if (!d.objectStoreNames.contains('models')) d.createObjectStore('models', { keyPath: 'id' });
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
    if (!v || !v.ch || !v.ch.length) return null;
    const b = new AudioBuffer({ length: v.ch[0].length, sampleRate: v.sr, numberOfChannels: v.ch.length });
    v.ch.forEach((c, i) => b.copyToChannel(c, i));
    return b;
  },
  delAudio: key => run('audio', 'readwrite', s => s.delete(key)),
  putModel: m => run('models', 'readwrite', s => s.put(m)),
  models: () => run('models', 'readonly', s => s.getAll()),
  delModel: id => run('models', 'readwrite', s => s.delete(id))
};
