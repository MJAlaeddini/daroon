/* global AudioWorkletProcessor, sampleRate, registerProcessor */
/* The microphone at the device's own rate, brought to 16 kHz (a three-sample average, then linear between samples) and
   handed over in pieces of 40 ms. After tinyasr's demo page. */
class Mic extends AudioWorkletProcessor {
  constructor() {
    super();
    this.step = sampleRate / 16000;
    this.at = 0;
    this.lastIn = 0;
    this.last = 0;
    this.out = [];
  }
  process(inputs) {
    const c = inputs[0][0];
    if (!c) return true;
    const n = c.length,
      x = new Float32Array(n);
    for (let j = 0; j < n; j++) {
      const a = j > 0 ? c[j - 1] : this.lastIn,
        d = j + 1 < n ? c[j + 1] : c[j];
      x[j] = this.step >= 2 ? (a + c[j] + d) / 3 : c[j];
    }
    let t = this.at;
    while (t < n - 1) {
      const k = Math.floor(t),
        a = k < 0 ? this.last : x[k];
      this.out.push(a + (x[k + 1] - a) * (t - k));
      t += this.step;
    }
    this.at = t - n;
    this.lastIn = c[n - 1];
    this.last = x[n - 1];
    if (this.out.length >= 640) {
      const piece = Float32Array.from(this.out);
      this.out = [];
      this.port.postMessage(piece, [piece.buffer]);
    }
    return true;
  }
}
registerProcessor('daroon-mic', Mic);
