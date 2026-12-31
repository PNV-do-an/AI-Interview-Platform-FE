/**
 * Thu âm micro -> PCM16 16kHz (đúng định dạng Gemini Live nhận) và phát lại
 * PCM16 24kHz do model trả về. Resample chạy trong AudioWorklet
 * (public/live-audio-worklet.js) để không chặn main thread.
 */
export class LiveAudioSession {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private worklet: AudioWorkletNode | null = null;
  private sink: GainNode | null = null;
  private playing: AudioBufferSourceNode[] = [];
  private playbackTime = 0;
  private muted = false;

  /**
   * Chỉ khởi tạo kênh phát audio trả lời PCM16 24kHz từ Gemini Live (không chiếm micro,
   * không stream PCM thô lên WebSocket). Dùng cho luồng nhấn mic → xem trước → gửi text.
   */
  async startPlayback(): Promise<void> {
    if (!this.ctx) {
      this.ctx = new AudioContext();
    }
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
  }

  async start(onPcm: (pcm: ArrayBuffer) => void): Promise<void> {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
    });
    this.ctx = new AudioContext();
    // Trình duyệt có thể treo AudioContext sau chuỗi await; resume ngay sau gesture mở phòng.
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    await this.ctx.audioWorklet.addModule('/live-audio-worklet.js');
    this.source = this.ctx.createMediaStreamSource(this.stream);
    this.worklet = new AudioWorkletNode(this.ctx, 'pcm16-capture', {
      processorOptions: { targetSampleRate: 16000 },
    });
    this.worklet.port.onmessage = (event: MessageEvent<ArrayBuffer>) => {
      if (!this.muted) {
        onPcm(event.data);
      }
    };
    // Worklet phải nối tới destination mới được chạy; gain 0 để không phát lại mic.
    this.sink = this.ctx.createGain();
    this.sink.gain.value = 0;
    this.source.connect(this.worklet);
    this.worklet.connect(this.sink);
    this.sink.connect(this.ctx.destination);
  }

  /** Phát một chunk PCM16 24kHz mono; xếp hàng để các chunk liền mạch. */
  play(pcm: ArrayBuffer): void {
    if (!this.ctx) {
      return;
    }
    const int16 = new Int16Array(pcm);
    if (int16.length === 0) {
      return;
    }
    const buffer = this.ctx.createBuffer(1, int16.length, 24000);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < int16.length; i++) {
      channel[i] = int16[i] / 0x8000;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(this.ctx.destination);
    const at = Math.max(this.ctx.currentTime, this.playbackTime);
    src.start(at);
    this.playbackTime = at + buffer.duration;
    this.playing.push(src);
    src.onended = () => {
      this.playing = this.playing.filter((item) => item !== src);
    };
  }

  /** Ứng viên ngắt lời: dừng ngay audio đang xếp hàng. */
  interrupt(): void {
    this.playing.forEach((src) => {
      try {
        src.stop();
      } catch {
        // source đã kết thúc
      }
    });
    this.playing = [];
    this.playbackTime = 0;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.stream?.getAudioTracks().forEach((track) => {
      track.enabled = !muted;
    });
  }

  isMuted(): boolean {
    return this.muted;
  }

  async stop(): Promise<void> {
    this.interrupt();
    this.worklet?.disconnect();
    this.source?.disconnect();
    this.sink?.disconnect();
    this.stream?.getTracks().forEach((track) => track.stop());
    if (this.ctx) {
      await this.ctx.close().catch(() => undefined);
    }
    this.ctx = null;
    this.stream = null;
    this.worklet = null;
    this.source = null;
    this.sink = null;
  }
}
