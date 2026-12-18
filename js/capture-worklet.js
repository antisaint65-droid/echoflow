// Microphone capture: copies input frames to the main thread only while recording (after the person taps Record).
class Capture extends AudioWorkletProcessor {
  constructor() {
    super(); this.on = false; this.at = 0;
    this.port.onmessage = e => {
      if (e.data.cmd === 'start') { this.on = true; this.at = e.data.at; }
      else if (e.data.cmd === 'stop') { this.on = false; this.port.postMessage({ done: true }); }
    };
  }
  process(inputs) {
    const i = inputs[0];
    if (this.on && i && i[0]) {
      const end = currentFrame + i[0].length;
      if (end > this.at) { const s = Math.max(0, this.at - currentFrame); this.port.postMessage(i[0].slice(s)); }
    }
    return true;
  }
}
registerProcessor('ef-capture', Capture);
