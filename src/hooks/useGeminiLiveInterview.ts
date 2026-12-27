import { useCallback, useEffect, useRef, useState } from 'react';
import InterviewService from '../services/interview.service';
import OrderService from '../services/order.service';
import { GeminiLiveClient } from '../services/geminiLive.service';
import { LiveAudioSession } from '../utils/liveAudio';
import { InterviewSession } from '../models/Interview.model';

/**
 * Điều phối một buổi phỏng vấn thoại AI Live:
 * - xin ephemeral token từ BE, mở WebSocket tới Gemini Live,
 * - thu micro (PCM16 16kHz) / phát audio trả lời (PCM16 24kHz),
 * - dựng transcript realtime và relay từng lượt hỏi-đáp về BE,
 * - tự nối lại bằng sessionResumption khi mạng chập chờn,
 * - tính thời lượng theo phút; tự kết thúc khi hết số phút của gói,
 * - kết thúc thì gọi finish để BE sinh báo cáo.
 */

export type LiveCallStatus =
  | 'idle' | 'connecting' | 'reconnecting' | 'live' | 'ending' | 'ended' | 'error';

export interface LiveTranscriptLine {
  id: number;
  role: 'ai' | 'user';
  text: string;
}

const MAX_RECONNECTS = 2;

export const useGeminiLiveInterview = (session: InterviewSession) => {
  const [status, setStatus] = useState<LiveCallStatus>('idle');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [lines, setLines] = useState<LiveTranscriptLine[]>([]);
  const [elapsed, setElapsed] = useState(0);
  const [maxMinutes, setMaxMinutes] = useState<number | null>(null);
  const [muted, setMuted] = useState(false);
  const [aiSpeaking, setAiSpeaking] = useState(false);
  const [savedTurns, setSavedTurns] = useState(session.currentQuestionIndex || 0);

  const statusRef = useRef<LiveCallStatus>('idle');
  const clientRef = useRef<GeminiLiveClient | null>(null);
  const audioRef = useRef<LiveAudioSession | null>(null);
  const lineSeqRef = useRef(0);
  const aiLineIdRef = useRef<number | null>(null);
  const userLineIdRef = useRef<number | null>(null);
  const aiTextRef = useRef('');
  const userTextRef = useRef('');
  const lastQuestionRef = useRef('');
  const turnIndexRef = useRef(session.currentQuestionIndex || 0);
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const startedAtRef = useRef<number | null>(null);
  const turnStartedAtRef = useRef<number>(Date.now());
  const finishedRef = useRef(false);
  const unmountedRef = useRef(false);
  const resumptionHandleRef = useRef('');
  const reconnectAttemptsRef = useRef(0);
  const timeWarningSentRef = useRef(false);
  const openClientRef = useRef<((handle?: string) => Promise<void>) | null>(null);

  // Hiển thị giới hạn từ gói hiện tại trước khi cấp token; không đoán mặc định 15 phút.
  useEffect(() => {
    let active = true;
    const loadMinutes = async () => {
      try {
        const response = await OrderService.getCurrentPackage();
        const feature = response.data.data?.features.find((item) =>
          /^(\d+)\s*phút(?:\s+phỏng vấn)?\s+AI\s*Live$/i.test(item.trim()));
        const minutes = feature?.trim().match(/^(\d+)\s*phút/i);
        const value = minutes ? Number(minutes[1]) : null;
        if (active && statusRef.current === 'idle' && value && value > 0) {
          setMaxMinutes(value);
          return;
        }
      } catch {
        // Phiên cũ hoặc API gói không khả dụng: thử cấu hình phỏng vấn.
      }
      if (!active || statusRef.current !== 'idle') return;
      try {
        const response = await InterviewService.getConfig();
        const value = response.data.data?.liveMaxMinutes;
        if (active && statusRef.current === 'idle' && value && value > 0) {
          setMaxMinutes(value);
          return;
        }
      } catch {
        // Không hiển thị thời lượng không xác thực khi không đọc được cấu hình.
      }
      if (active && statusRef.current === 'idle' && session.liveMaxMinutes && session.liveMaxMinutes > 0) {
        setMaxMinutes(session.liveMaxMinutes);
      }
    };
    void loadMinutes();
    return () => { active = false; };
  }, [session.id, session.liveMaxMinutes]);

  const updateStatus = useCallback((next: LiveCallStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  const upsertLine = (role: 'ai' | 'user', text: string) => {
    if (!text.trim()) {
      return;
    }
    const idRef = role === 'ai' ? aiLineIdRef : userLineIdRef;
    if (idRef.current == null) {
      const id = ++lineSeqRef.current;
      idRef.current = id;
      setLines((prev) => [...prev, { id, role, text }]);
    } else {
      const id = idRef.current;
      setLines((prev) => prev.map((line) => (line.id === id ? { ...line, text } : line)));
    }
  };

  const persistTurn = useCallback((question: string, answer: string, durationSec: number) => {
    const index = turnIndexRef.current;
    turnIndexRef.current += 1;
    // Xếp hàng tuần tự để questionIndex tăng đúng thứ tự dù mạng chậm.
    saveQueueRef.current = saveQueueRef.current
      .then(() => InterviewService.submitAnswer(session.id, {
        questionText: question || `Lượt ${index + 1}`,
        answerText: answer,
        questionIndex: index,
        durationSec,
        confirm: true,
      }))
      .then(() => {
        if (!unmountedRef.current) {
          setSavedTurns(turnIndexRef.current);
        }
      })
      .catch(() => {
        if (!unmountedRef.current) {
          setError('Không lưu được một lượt hội thoại; báo cáo có thể thiếu lượt này.');
        }
      });
  }, [session.id]);

  const flushTurn = useCallback(() => {
    const aiText = aiTextRef.current.trim();
    const userText = userTextRef.current.trim();
    const durationSec = Math.max(1, Math.round((Date.now() - turnStartedAtRef.current) / 1000));
    if (userText) {
      // Câu hỏi ứng viên vừa trả lời là lượt nói trước của AI.
      persistTurn(lastQuestionRef.current, userText, durationSec);
    }
    if (aiText) {
      lastQuestionRef.current = aiText;
    }
    aiTextRef.current = '';
    userTextRef.current = '';
    aiLineIdRef.current = null;
    userLineIdRef.current = null;
    turnStartedAtRef.current = Date.now();
  }, [persistTurn]);

  const endCall = useCallback(async (): Promise<boolean> => {
    if (finishedRef.current) {
      return false;
    }
    finishedRef.current = true;
    // Chốt lượt cuối còn đang nói dở trước khi đóng kết nối.
    flushTurn();
    setNotice('');
    updateStatus('ending');
    clientRef.current?.close();
    clientRef.current = null;
    await audioRef.current?.stop();
    audioRef.current = null;
    await saveQueueRef.current;
    try {
      await InterviewService.finish(session.id);
      updateStatus('ended');
      return true;
    } catch (e: any) {
      const message: string = e?.response?.data?.message || '';
      // Phiên đã COMPLETED ở BE (ví dụ retry sau khi finish thành công nhưng response lỗi):
      // coi như kết thúc thành công để vào trang báo cáo thay vì kẹt ở nút thử lại.
      if (message.includes('đã kết thúc')) {
        updateStatus('ended');
        return true;
      }
      setError(message || 'Không kết thúc được phiên phỏng vấn');
      updateStatus('error');
      return false;
    }
  }, [flushTurn, session.id, updateStatus]);

  const ensureAudio = useCallback(async (): Promise<LiveAudioSession> => {
    if (audioRef.current) {
      return audioRef.current;
    }
    const audio = new LiveAudioSession();
    await audio.start((pcm) => clientRef.current?.sendAudio(pcm));
    audioRef.current = audio;
    return audio;
  }, []);

  const openClient = useCallback(async (handle?: string) => {
    updateStatus(handle ? 'reconnecting' : 'connecting');
    try {
      const res = await InterviewService.mintLiveToken(session.id);
      const config = res.data.data!;
      setMaxMinutes(config.maxMinutes);
      const audio = await ensureAudio();
      if (handle) {
        // Bỏ text dở dang của kết nối cũ để không ghép lẫn vào lượt mới.
        aiTextRef.current = '';
        userTextRef.current = '';
        aiLineIdRef.current = null;
        userLineIdRef.current = null;
      }

      const client = new GeminiLiveClient(config, {
        onSetupComplete: () => {
          setNotice('');
          updateStatus('live');
          if (startedAtRef.current == null) {
            startedAtRef.current = Date.now();
          }
          turnStartedAtRef.current = Date.now();
          clientRef.current?.sendText(handle
            ? 'Kết nối lại sau sự cố mạng. Hãy tiếp tục buổi phỏng vấn từ chỗ đang dở, ngắn gọn.'
            : 'Bắt đầu buổi phỏng vấn thật sự: chào ứng viên bằng tiếng Việt, giới thiệu ngắn gọn rồi hỏi câu đầu tiên.');
        },
        onAudioChunk: (pcm) => {
          setAiSpeaking(true);
          audio.play(pcm);
        },
        onOutputTranscript: (text) => {
          aiTextRef.current += text;
          upsertLine('ai', aiTextRef.current);
        },
        onInputTranscript: (text) => {
          userTextRef.current += text;
          upsertLine('user', userTextRef.current);
        },
        onTurnComplete: () => {
          setAiSpeaking(false);
          // Có lượt hoàn chỉnh = kết nối đang khoẻ; cho phép 2 lần nối lại tiếp theo nếu cần.
          reconnectAttemptsRef.current = 0;
          flushTurn();
        },
        onInterrupted: () => {
          audio.interrupt();
          setAiSpeaking(false);
        },
        onResumptionUpdate: (newHandle) => {
          resumptionHandleRef.current = newHandle;
        },
        onGoAway: () => setNotice('Phiên Live sắp hết hạn; hệ thống sẽ kết thúc và tạo báo cáo.'),
        onError: (message) => setError(message),
        onClose: (code) => {
          if (finishedRef.current || statusRef.current === 'ending' || statusRef.current === 'ended') {
            return;
          }
          if (code === 1000) {
            return;
          }
          const resumable = resumptionHandleRef.current;
          if (resumable && reconnectAttemptsRef.current < MAX_RECONNECTS) {
            reconnectAttemptsRef.current += 1;
            setNotice(`Mất kết nối Live API, đang nối lại (${reconnectAttemptsRef.current}/${MAX_RECONNECTS})…`);
            void openClientRef.current?.(resumable);
          } else {
            setError('Kết nối Gemini Live bị ngắt. Bạn có thể thử lại; các lượt đã lưu vẫn được giữ.');
            updateStatus('error');
          }
        },
      }, handle);
      clientRef.current = client;
      client.connect();
    } catch (e: any) {
      setError(e?.response?.data?.message || e?.message
        || 'Không bắt đầu được buổi phỏng vấn AI Live');
      updateStatus('error');
      if (!handle) {
        await audioRef.current?.stop();
        audioRef.current = null;
      }
    }
  }, [ensureAudio, flushTurn, session.id, updateStatus]);
  openClientRef.current = openClient;

  const connect = useCallback(async () => {
    if (statusRef.current === 'connecting' || statusRef.current === 'reconnecting'
      || statusRef.current === 'live') {
      return;
    }
    setError('');
    setNotice('');
    setElapsed(0);
    startedAtRef.current = null;
    finishedRef.current = false;
    reconnectAttemptsRef.current = 0;
    timeWarningSentRef.current = false;
    await audioRef.current?.stop();
    audioRef.current = null;
    // Thử lại sau lỗi có thể nối tiếp ngữ cảnh cũ nếu handle còn hiệu lực.
    await openClient(resumptionHandleRef.current || undefined);
  }, [openClient]);

  const toggleMute = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) {
      return;
    }
    const next = !audio.isMuted();
    audio.setMuted(next);
    setMuted(next);
  }, []);

  // Đồng hồ buổi gọi + tự kết thúc khi chạm trần thời lượng.
  useEffect(() => {
    if (status !== 'live' || maxMinutes == null) {
      return;
    }
    const timer = window.setInterval(() => {
      if (startedAtRef.current == null) {
        return;
      }
      const sec = Math.floor((Date.now() - startedAtRef.current) / 1000);
      setElapsed(sec);
      const remaining = maxMinutes * 60 - sec;
      if (!timeWarningSentRef.current && remaining <= 60 && remaining > 0) {
        timeWarningSentRef.current = true;
        setNotice('Còn khoảng 1 phút — AI đang hỏi câu cuối và chuẩn bị kết thúc.');
        clientRef.current?.sendText(
          'Còn khoảng 1 phút. Hãy hỏi câu cuối, cảm ơn ứng viên và chuẩn bị kết thúc buổi phỏng vấn.');
      }
      if (sec >= maxMinutes * 60) {
        void endCall();
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [status, maxMinutes, endCall]);

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      clientRef.current?.close();
      void audioRef.current?.stop();
    };
  }, []);

  return {
    status, error, notice, lines, elapsed, maxMinutes, muted, aiSpeaking, savedTurns,
    connect, endCall, toggleMute,
  };
};
