import { useCallback, useEffect, useRef, useState } from 'react';
import InterviewService from '../services/interview.service';
import OrderService from '../services/order.service';
import { GeminiLiveClient } from '../services/geminiLive.service';
import { LiveAudioSession } from '../utils/liveAudio';
import { isAiOffTopicRefusal, isOffTopicUtterance } from '../utils/offTopicFilter';
import { InterviewSession } from '../models/Interview.model';

/**
 * Điều phối một buổi phỏng vấn thoại AI Live (chế độ mic -> xem trước -> gửi text):
 * - xin ephemeral token từ BE, mở WebSocket tới Gemini Live,
 * - chỉ phát giọng nói AI trả lời (PCM16 24kHz), không stream PCM micro liên tục,
 * - ứng viên nhấn mic để chuyển giọng nói thành văn bản (xem trước/sửa) rồi bấm Gửi,
 * - chặn câu lệch chủ đề bằng bộ lọc 0-token TRƯỚC KHI gửi lên Gemini Live,
 * - vẫn lưu lượt lạc đề về BE để đưa vào đánh giá cuối buổi và tự ngắt khi chạm ngưỡng strike,
 * - tự nối lại bằng sessionResumption khi mạng chập chờn,
 * - kết thúc thì gọi finish để BE sinh báo cáo.
 */

export type LiveCallStatus =
  | 'idle' | 'connecting' | 'reconnecting' | 'live' | 'ending' | 'ended' | 'error';

export interface LiveTranscriptLine {
  id: number;
  role: 'ai' | 'user';
  text: string;
  offTopic?: boolean;
}

const MAX_RECONNECTS = 2;
const DEFAULT_MAX_OFF_TOPIC_STRIKES = 3;

export const useGeminiLiveInterview = (session: InterviewSession) => {
  const [status, setStatus] = useState<LiveCallStatus>('idle');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [lines, setLines] = useState<LiveTranscriptLine[]>([]);
  const [elapsed, setElapsed] = useState(0);
  const [maxMinutes, setMaxMinutes] = useState<number | null>(null);
  const [aiSpeaking, setAiSpeaking] = useState(false);
  const [awaitingAi, setAwaitingAi] = useState(false);
  const [savedTurns, setSavedTurns] = useState(session.currentQuestionIndex || 0);
  const [offTopicStrikes, setOffTopicStrikes] = useState(0);
  const [maxOffTopicStrikes, setMaxOffTopicStrikes] = useState(DEFAULT_MAX_OFF_TOPIC_STRIKES);

  const statusRef = useRef<LiveCallStatus>('idle');
  const clientRef = useRef<GeminiLiveClient | null>(null);
  const audioRef = useRef<LiveAudioSession | null>(null);
  const lineSeqRef = useRef(0);
  const aiLineIdRef = useRef<number | null>(null);
  const aiTextRef = useRef('');
  const pendingUserTextRef = useRef('');
  const pendingDurationRef = useRef(1);
  const awaitingAiRef = useRef(false);
  const lastQuestionRef = useRef('');
  const turnIndexRef = useRef(session.currentQuestionIndex || 0);
  const validTurnsRef = useRef(session.currentQuestionIndex || 0);
  const offTopicStrikesRef = useRef(0);
  const maxStrikesRef = useRef(DEFAULT_MAX_OFF_TOPIC_STRIKES);
  const autoEndTimerRef = useRef<number | null>(null);
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const startedAtRef = useRef<number | null>(null);
  const turnStartedAtRef = useRef<number>(Date.now());
  const finishedRef = useRef(false);
  const unmountedRef = useRef(false);
  const resumptionHandleRef = useRef('');
  const reconnectAttemptsRef = useRef(0);
  const timeWarningSentRef = useRef(false);
  const openClientRef = useRef<((handle?: string) => Promise<void>) | null>(null);
  const endCallRef = useRef<(() => Promise<boolean>) | null>(null);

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

  const appendLine = useCallback((role: 'ai' | 'user', text: string, offTopic = false) => {
    const trimmed = text.trim();
    if (!trimmed) {
      return;
    }
    const id = ++lineSeqRef.current;
    setLines((prev) => [...prev, { id, role, text: trimmed, offTopic }]);
  }, []);

  const upsertAiLine = useCallback((text: string) => {
    if (!text.trim()) {
      return;
    }
    if (aiLineIdRef.current == null) {
      const id = ++lineSeqRef.current;
      aiLineIdRef.current = id;
      setLines((prev) => [...prev, { id, role: 'ai', text }]);
    } else {
      const id = aiLineIdRef.current;
      setLines((prev) => prev.map((line) => (line.id === id ? { ...line, text } : line)));
    }
  }, []);

  const persistTurn = useCallback((
    question: string,
    answer: string,
    durationSec: number,
    countsAsValid: boolean,
  ) => {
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
        if (countsAsValid) {
          validTurnsRef.current += 1;
          if (!unmountedRef.current) {
            setSavedTurns(validTurnsRef.current);
          }
        }
      })
      .catch(() => {
        if (!unmountedRef.current) {
          setError('Không lưu được một lượt hội thoại; báo cáo có thể thiếu lượt này.');
        }
      });
  }, [session.id]);

  const recordOffTopicStrike = useCallback(() => {
    const next = offTopicStrikesRef.current + 1;
    offTopicStrikesRef.current = next;
    setOffTopicStrikes(next);
    const limit = maxStrikesRef.current;
    if (next >= limit) {
      setNotice(
        `Phiên phỏng vấn đã tự động kết thúc do ${next}/${limit} lần hỏi lệch khỏi nội dung phỏng vấn.`,
      );
      if (autoEndTimerRef.current != null) {
        window.clearTimeout(autoEndTimerRef.current);
      }
      autoEndTimerRef.current = window.setTimeout(() => {
        autoEndTimerRef.current = null;
        if (!unmountedRef.current) {
          void endCallRef.current?.();
        }
      }, 400);
    } else {
      setNotice(
        `Nội dung vừa rồi ngoài phạm vi phỏng vấn (cảnh báo ${next}/${limit}). `
        + 'Các lượt lệch chủ đề sẽ được ghi nhận vào đánh giá cuối buổi.',
      );
    }
  }, []);

  const flushTurn = useCallback(() => {
    const aiText = aiTextRef.current.trim();
    const userText = pendingUserTextRef.current.trim();
    const durationSec = pendingDurationRef.current;
    const aiRefused = isAiOffTopicRefusal(aiText);

    if (userText) {
      persistTurn(lastQuestionRef.current, userText, durationSec, !aiRefused);
      if (aiRefused) {
        recordOffTopicStrike();
      }
    }
    // Không ghi đè câu hỏi phỏng vấn hiện tại bằng câu nhắc nhở từ chối của AI.
    if (aiText && !aiRefused) {
      lastQuestionRef.current = aiText;
    }
    aiTextRef.current = '';
    pendingUserTextRef.current = '';
    aiLineIdRef.current = null;
    turnStartedAtRef.current = Date.now();
    awaitingAiRef.current = false;
    setAwaitingAi(false);
  }, [persistTurn, recordOffTopicStrike]);

  const endCall = useCallback(async (): Promise<boolean> => {
    if (finishedRef.current) {
      return false;
    }
    finishedRef.current = true;
    if (autoEndTimerRef.current != null) {
      window.clearTimeout(autoEndTimerRef.current);
      autoEndTimerRef.current = null;
    }
    // Chốt lượt cuối còn đang chờ trước khi đóng kết nối.
    flushTurn();
    updateStatus('ending');
    clientRef.current?.close();
    clientRef.current = null;
    await audioRef.current?.stop();
    audioRef.current = null;
    setAiSpeaking(false);
    awaitingAiRef.current = false;
    setAwaitingAi(false);
    await saveQueueRef.current;
    try {
      await InterviewService.finish(session.id);
      updateStatus('ended');
      return true;
    } catch (e: any) {
      const message: string = e?.response?.data?.message || '';
      if (message.includes('đã kết thúc')) {
        updateStatus('ended');
        return true;
      }
      setError(message || 'Không kết thúc được phiên phỏng vấn');
      updateStatus('error');
      return false;
    }
  }, [flushTurn, session.id, updateStatus]);
  endCallRef.current = endCall;

  const ensureAudio = useCallback(async (): Promise<LiveAudioSession> => {
    if (audioRef.current) {
      return audioRef.current;
    }
    const audio = new LiveAudioSession();
    await audio.startPlayback();
    audioRef.current = audio;
    return audio;
  }, []);

  const interruptAi = useCallback(() => {
    audioRef.current?.interrupt();
    setAiSpeaking(false);
  }, []);

  /**
   * Gửi câu trả lời sau khi ứng viên đã kiểm tra/chỉnh sửa bản chuyển đổi từ mic.
   * Lọc lệch chủ đề 0-token TRƯỚC KHI gửi sang Gemini Live.
   */
  const submitAnswerText = useCallback((rawText: string): boolean => {
    const text = rawText.trim();
    if (!text || statusRef.current !== 'live' || finishedRef.current || awaitingAiRef.current) {
      return false;
    }
    interruptAi();
    const durationSec = Math.max(1, Math.round((Date.now() - turnStartedAtRef.current) / 1000));
    const check = isOffTopicUtterance(text);
    if (check.offTopic) {
      appendLine('user', text, true);
      const positionLabel = session.jobTitle ?? session.topic ?? 'vị trí ứng tuyển';
      const redirectReply = lastQuestionRef.current
        ? `Nội dung này ngoài phạm vi phỏng vấn cho vị trí ${positionLabel}. `
          + `Bạn vui lòng tập trung trả lời câu hỏi vừa rồi nhé: "${lastQuestionRef.current}"`
        : `Nội dung này ngoài phạm vi phỏng vấn cho vị trí ${positionLabel}. `
          + 'Bạn vui lòng tập trung vào câu hỏi tuyển dụng để chúng ta tiếp tục nhé.';
      appendLine('ai', redirectReply, true);
      persistTurn(lastQuestionRef.current, text, durationSec, false);
      turnStartedAtRef.current = Date.now();
      recordOffTopicStrike();
      return true;
    }

    appendLine('user', text);
    pendingUserTextRef.current = text;
    pendingDurationRef.current = durationSec;
    awaitingAiRef.current = true;
    setAwaitingAi(true);
    clientRef.current?.sendText(text);
    return true;
  }, [appendLine, interruptAi, persistTurn, recordOffTopicStrike, session.jobTitle, session.topic]);

  const openClient = useCallback(async (handle?: string) => {
    updateStatus(handle ? 'reconnecting' : 'connecting');
    try {
      const res = await InterviewService.mintLiveToken(session.id);
      const config = res.data.data!;
      setMaxMinutes(config.maxMinutes);
      const configuredStrikes = config.maxOffTopicStrikes && config.maxOffTopicStrikes > 0
        ? config.maxOffTopicStrikes
        : DEFAULT_MAX_OFF_TOPIC_STRIKES;
      maxStrikesRef.current = configuredStrikes;
      setMaxOffTopicStrikes(configuredStrikes);

      const audio = await ensureAudio();
      if (handle) {
        aiTextRef.current = '';
        pendingUserTextRef.current = '';
        aiLineIdRef.current = null;
      }

      const client = new GeminiLiveClient(config, {
        onSetupComplete: () => {
          setNotice('');
          updateStatus('live');
          if (startedAtRef.current == null) {
            startedAtRef.current = Date.now();
          }
          turnStartedAtRef.current = Date.now();
          awaitingAiRef.current = true;
          setAwaitingAi(true);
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
          upsertAiLine(aiTextRef.current);
        },
        onTurnComplete: () => {
          setAiSpeaking(false);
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
  }, [ensureAudio, flushTurn, session.id, updateStatus, upsertAiLine]);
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
    awaitingAiRef.current = false;
    setAwaitingAi(false);
    await audioRef.current?.stop();
    audioRef.current = null;
    await openClient(resumptionHandleRef.current || undefined);
  }, [openClient]);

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
      if (autoEndTimerRef.current != null) {
        window.clearTimeout(autoEndTimerRef.current);
        autoEndTimerRef.current = null;
      }
      clientRef.current?.close();
      void audioRef.current?.stop();
    };
  }, []);

  return {
    status,
    error,
    notice,
    lines,
    elapsed,
    maxMinutes,
    aiSpeaking,
    awaitingAi,
    savedTurns,
    offTopicStrikes,
    maxOffTopicStrikes,
    connect,
    endCall,
    interruptAi,
    submitAnswerText,
  };
};
