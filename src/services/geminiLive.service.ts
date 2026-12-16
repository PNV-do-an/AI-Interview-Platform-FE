import { LiveSessionToken } from '../models/Interview.model';

/**
 * Client WebSocket tối giản cho Gemini Live API (client-to-server + ephemeral token).
 * Giao thức: setup -> realtimeInput (audio/text) -> serverContent (audio PCM + transcript).
 * Tài liệu: ai.google.dev/gemini-api/docs/live-api/get-started-websocket
 */

export interface GeminiLiveCallbacks {
  onOpen?: () => void;
  onSetupComplete?: () => void;
  /** Audio PCM16 24kHz mono trả về từ model (đã decode base64). */
  onAudioChunk?: (pcm: ArrayBuffer) => void;
  /** Transcript lời ứng viên (fragment, cộng dồn trong lượt). */
  onInputTranscript?: (text: string) => void;
  /** Transcript lời AI (fragment, cộng dồn trong lượt). */
  onOutputTranscript?: (text: string) => void;
  onTurnComplete?: () => void;
  onInterrupted?: () => void;
  onGoAway?: () => void;
  /** Handle mới để nối lại đúng ngữ cảnh sau khi mất kết nối. */
  onResumptionUpdate?: (handle: string) => void;
  onError?: (message: string) => void;
  onClose?: (code: number, reason: string) => void;
}

interface LiveServerContent {
  modelTurn?: { parts?: Array<{ inlineData?: { data?: string; mimeType?: string } }> };
  inputTranscription?: { text?: string };
  outputTranscription?: { text?: string };
  turnComplete?: boolean;
  interrupted?: boolean;
}

export class GeminiLiveClient {
  private ws: WebSocket | null = null;

  constructor(
    private readonly config: LiveSessionToken,
    private readonly callbacks: GeminiLiveCallbacks,
    private readonly resumptionHandle?: string,
  ) {}

  connect(): void {
    const url = `${this.config.websocketUrl}?access_token=${encodeURIComponent(this.config.token)}`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      // Message đầu tiên bắt buộc là setup, khớp cấu hình BE đã khoá vào token.
      // sessionResumption: {} bật handle nối lại; khi reconnect thì gửi handle cũ
      // để Gemini tiếp tục đúng ngữ cảnh hội thoại.
      const setup = {
        ...this.config.setup,
        sessionResumption: this.resumptionHandle ? { handle: this.resumptionHandle } : {},
      };
      ws.send(JSON.stringify({ setup }));
      this.callbacks.onOpen?.();
    };

    ws.onmessage = async (event: MessageEvent) => {
      const raw = typeof event.data === 'string' ? event.data : await event.data.text();
      let message: Record<string, unknown>;
      try {
        message = JSON.parse(raw);
      } catch {
        return;
      }
      this.handle(message);
    };

    ws.onerror = () => this.callbacks.onError?.('Lỗi kết nối tới Gemini Live');
    ws.onclose = (event: CloseEvent) => this.callbacks.onClose?.(event.code, event.reason);
  }

  private handle(message: Record<string, unknown>): void {
    if (message.setupComplete) {
      this.callbacks.onSetupComplete?.();
      return;
    }
    if (message.goAway) {
      this.callbacks.onGoAway?.();
      return;
    }
    const resumption = message.sessionResumptionUpdate as
      { newHandle?: string; resumable?: boolean } | undefined;
    if (resumption?.resumable && resumption.newHandle) {
      this.callbacks.onResumptionUpdate?.(resumption.newHandle);
    }
    const content = message.serverContent as LiveServerContent | undefined;
    if (!content) {
      return;
    }
    content.modelTurn?.parts?.forEach((part) => {
      const data = part.inlineData?.data;
      if (data) {
        this.callbacks.onAudioChunk?.(base64ToArrayBuffer(data));
      }
    });
    if (content.inputTranscription?.text) {
      this.callbacks.onInputTranscript?.(content.inputTranscription.text);
    }
    if (content.outputTranscription?.text) {
      this.callbacks.onOutputTranscript?.(content.outputTranscription.text);
    }
    if (content.interrupted) {
      this.callbacks.onInterrupted?.();
    }
    if (content.turnComplete) {
      this.callbacks.onTurnComplete?.();
    }
  }

  /** Gửi audio PCM16 16kHz mono từ micro. */
  sendAudio(pcm: ArrayBuffer): void {
    if (this.ws?.readyState !== WebSocket.OPEN) {
      return;
    }
    this.ws.send(JSON.stringify({
      realtimeInput: {
        audio: { data: arrayBufferToBase64(pcm), mimeType: 'audio/pcm;rate=16000' },
      },
    }));
  }

  /** Gửi text (dùng để mở đầu buổi phỏng vấn hoặc chen ngang). */
  sendText(text: string): void {
    if (this.ws?.readyState !== WebSocket.OPEN) {
      return;
    }
    this.ws.send(JSON.stringify({ realtimeInput: { text } }));
  }

  close(): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.close(1000, 'finished');
    }
    this.ws = null;
  }
}

const arrayBufferToBase64 = (buffer: ArrayBuffer): string => {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    const slice = bytes.subarray(i, i + chunk);
    for (let j = 0; j < slice.length; j++) {
      binary += String.fromCharCode(slice[j]);
    }
  }
  return window.btoa(binary);
};

const base64ToArrayBuffer = (base64: string): ArrayBuffer => {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
};
