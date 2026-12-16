/**
 * AudioWorklet thu âm cho AI Live: downsample từ sampleRate của AudioContext
 * (thường 48kHz) về PCM16 16kHz mono đúng định dạng Gemini Live nhận,
 * gom thành chunk ~100ms rồi postMessage về main thread.
 */
class Pcm16CaptureProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.targetSampleRate = options?.processorOptions?.targetSampleRate || 16000;
    this.ratio = sampleRate / this.targetSampleRate;
    this.chunkSamples = Math.round(this.targetSampleRate / 10);
    this.pending = [];
  }

  process(inputs) {
    const input = inputs[0]?.[0];
    if (!input) {
      return true;
    }
    const outLength = Math.round(input.length / this.ratio);
    for (let i = 0; i < outLength; i++) {
      const pos = i * this.ratio;
      const i0 = Math.floor(pos);
      const i1 = Math.min(i0 + 1, input.length - 1);
      const frac = pos - i0;
      const sample = input[i0] * (1 - frac) + input[i1] * frac;
      const clamped = Math.max(-1, Math.min(1, sample));
      this.pending.push(clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff);
    }
    while (this.pending.length >= this.chunkSamples) {
      const chunk = new Int16Array(this.pending.splice(0, this.chunkSamples));
      this.port.postMessage(chunk.buffer, [chunk.buffer]);
    }
    return true;
  }
}

registerProcessor('pcm16-capture', Pcm16CaptureProcessor);
