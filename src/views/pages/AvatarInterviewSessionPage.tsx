/**
 * Phòng "Phỏng vấn Video call AI trực tiếp" cho phiên mode=AVATAR
 * 
 * Hỗ trợ 2 chế độ:
 * 1. Text Mode (Browser TTS): Câu hỏi tự sinh, giọng đọc trình duyệt, gõ trả lời
 * 2. LiveTalking Mode (WebRTC): Kết nối với Python AI service, có video avatar thật + mic
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AIService from '../../services/ai.service';
import ProgramService from '../../services/program.service';
import { useLiveTalkingController } from '../../controllers/useLiveTalkingController';
import { useMockInterviewController } from '../../controllers/useMockInterviewController';
import { useAuth } from '../../context/AuthContext';
import { useSpeechInput } from '../../hooks/useSpeechInput';
import { InterviewTranscriptEntry, AVATAR_RUBRIC_VERSION } from '../../models/Interview.model';
import { buildFallbackEvaluation } from '../../utils/avatarEvaluation';
import ConfirmDialog from '../components/ConfirmDialog';
import { ICON } from '../components/candidateKit';
import { adminButton, ErrorBlock, LoadingBlock, Pill, fmtServer } from '../components/adminKit';

const HARD_MAX_TURNS = 40; // trần an toàn của BE 012; số câu thật lấy từ session.questionCount

/** Đọc interview mode từ localStorage (text hoặc avatar) */
const getInterviewMode = (): 'text' | 'avatar' => {
  const stored = localStorage.getItem('ai_interview_mode');
  return (stored === 'avatar') ? 'avatar' : 'text';
};

/* --------------------------------- câu hỏi AI --------------------------------- */

const cleanSkill = (s: string) => s.replace(/\(.*?\)/g, '').trim();

/**
 * JD thật của vị trí: `jdText` đưa cho AI service để LLM sinh câu hỏi, `skills` nuôi ngân hàng
 * câu hỏi dự phòng — avatar rơi giữa phiên thì phòng phải tự chạy tiếp bằng text mode.
 */
const fetchJobBrief = async (jobId?: number): Promise<{ skills: string[]; jdText: string }> => {
  if (!jobId) return { skills: [], jdText: '' };
  try {
    const job = (await ProgramService.getJobDetail(jobId)).data.data;
    return {
      skills: (job?.requiredSkills ?? '').split(/[,;\n•]+/).map(cleanSkill).filter(Boolean).slice(0, 6),
      jdText: [job?.description, job?.requirements, job?.requiredSkills]
        .filter(Boolean).join('\n').slice(0, 4000),
    };
  } catch {
    return { skills: [], jdText: '' };
  }
};

/** Sinh câu hỏi lượt tiếp theo từ JD thật; xoay vòng 5 nhóm, kỹ năng lấy từ `requiredSkills`. */
export const buildAvatarQuestion = (
  turn: number,
  jobTitle: string,
  skills: string[],
): string => {
  const s = skills.length ? skills : [jobTitle];
  const pick = s[turn % s.length];
  const templates = [
    `Trình độ hiểu biết của bạn về ${pick} trong bối cảnh vị trí ${jobTitle} như thế nào? Hãy cho một ví dụ cụ thể.`,
    `Hãy kể một tình huống thực tế bạn đã dùng ${pick} để giải quyết vấn đề. Kết quả đo được là gì?`,
    `Nếu phải thiết kế một hệ thống nhỏ dựa trên ${pick}, bạn sẽ bắt đầu từ đâu và đánh đổi những gì?`,
    `Áp dụng mô hình STAR: mô tả một lần bạn xử lý xung đột kỹ thuật liên quan đến ${pick}.`,
    `Bạn tự đánh giá mình ở mức nào với ${pick}, và kế hoạch bù đắp khoảng trống cho vị trí ${jobTitle} là gì?`,
  ];
  return templates[turn % templates.length];
};

/* ----------------------------------- TTS ------------------------------------ */

const useSpeech = () => {
  const [speaking, setSpeaking] = useState(false);
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const stop = useCallback(() => {
    if (supported) window.speechSynthesis.cancel();
    setSpeaking(false);
  }, [supported]);

  const speak = useCallback((text: string) => {
    if (!supported || !text) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const voices = window.speechSynthesis.getVoices();
    const vi = voices.find(v => v.lang?.toLowerCase().startsWith('vi'));
    if (vi) u.voice = vi;
    u.lang = vi?.lang ?? 'vi-VN';
    u.rate = 0.95;
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(u);
  }, [supported]);

  useEffect(() => stop, [stop]);
  return { supported, speaking, speak, stop };
};

/* ------------------------------ media (cam/mic) ------------------------------ */

/** Lý do getUserMedia thất bại, kèm cách mở khoá để ứng viên tự xử lý mà không phải tải lại trang. */
const isEmbeddedPreview = typeof navigator !== 'undefined' && /OpenCode|Electron/i.test(navigator.userAgent);

const mediaFailureReason = (err: unknown): string => {
  const name = (err as { name?: string })?.name || '';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return isEmbeddedPreview
      ? 'Khung xem trước của OpenCode/Electron đang chặn camera và micro. Hãy mở trang này bằng Chrome hoặc Edge.'
      : 'Trình duyệt đang chặn quyền camera/micro. Mở khoá trong Cài đặt trang rồi bấm "Xin lại quyền".';
  }
  if (name === 'NotFoundError' || name === 'NotReadableError' || name === 'OverconstrainedError') {
    return 'Không tìm thấy camera/micro, hoặc ứng dụng khác đang giữ thiết bị. Kiểm tra lại rồi bấm "Xin lại quyền".';
  }
  return `Không mở được camera/micro${name ? ` (${name})` : ''}. Bấm "Xin lại quyền" để thử lại.`;
};

const stopTracks = (stream: MediaStream | null) => stream?.getTracks().forEach(t => t.stop());

const useLocalMedia = () => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const aliveRef = useRef(true);
  const [state, setState] = useState<'idle' | 'requesting' | 'granted' | 'denied'>('idle');
  const [hasVideo, setHasVideo] = useState(false);
  const [hasAudio, setHasAudio] = useState(false);
  const [reason, setReason] = useState('');
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);

  /**
   * Xin quyền thiết bị. Chạy lúc vào phòng và chạy lại được khi người dùng vừa mở khoá trong trình duyệt.
   * Camera và micro được xin riêng: một thiết bị bị chặn/không có vẫn không kéo theo thiết bị còn lại.
   */
  const request = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setState('denied');
      setReason('Trình duyệt này không hỗ trợ mở camera/micro. Bạn vẫn gõ được câu trả lời.');
      return;
    }
    setState('requesting');
    setReason('');
    let videoTracks: MediaStreamTrack[] = [];
    let audioTracks: MediaStreamTrack[] = [];
    let failure: unknown;

    // Một prompt duy nhất khi cả camera lẫn micro đều dùng được.
    try {
      const combined = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      if (!aliveRef.current) {
        stopTracks(combined);
        return;
      }
      videoTracks = combined.getVideoTracks();
      audioTracks = combined.getAudioTracks();
    } catch (err) {
      failure = err;
      // Thiếu hoặc bị chặn một thiết bị: xin riêng để giữ được thiết bị còn lại.
      const [videoReq, audioReq] = await Promise.allSettled([
        navigator.mediaDevices.getUserMedia({ video: true }),
        navigator.mediaDevices.getUserMedia({ audio: true }),
      ]);
      if (!aliveRef.current) {
        stopTracks(videoReq.status === 'fulfilled' ? videoReq.value : null);
        stopTracks(audioReq.status === 'fulfilled' ? audioReq.value : null);
        return;
      }
      videoTracks = videoReq.status === 'fulfilled' ? videoReq.value.getVideoTracks() : [];
      audioTracks = audioReq.status === 'fulfilled' ? audioReq.value.getAudioTracks() : [];
      if (videoTracks.length === 0 && audioTracks.length === 0) {
        const reasonErr = videoReq.status === 'rejected' ? videoReq.reason
          : audioReq.status === 'rejected' ? audioReq.reason : failure;
        setHasVideo(false);
        setHasAudio(false);
        setState('denied');
        setReason(mediaFailureReason(reasonErr));
        return;
      }
      const failed = videoTracks.length === 0 ? videoReq : audioReq;
      failure = failed.status === 'rejected' ? failed.reason : failure;
    }

    const next = new MediaStream([...videoTracks, ...audioTracks]);
    stopTracks(streamRef.current);
    streamRef.current = next;
    setHasVideo(videoTracks.length > 0);
    setHasAudio(audioTracks.length > 0);
    setState('granted');
    setMicOn(true);
    setCamOn(true);
    if (videoTracks.length === 0 || audioTracks.length === 0) {
      setReason(`${mediaFailureReason(failure)} ${videoTracks.length ? 'Camera' : 'Micro'} vẫn dùng được.`);
    }
  }, []);

  useEffect(() => {
    aliveRef.current = true;
    void request();
    return () => {
      aliveRef.current = false;
      stopTracks(streamRef.current);
    };
  }, [request]);

  // Dùng callback ref: gán srcObject + play() ngay khi <video> mount vào DOM.
  // Đây là cách đáng tin cậy nhất — tránh race condition giữa setState batch
  // và useEffect chạy trước khi <video> thực sự xuất hiện trong DOM.
  const setVideoRef = useCallback((el: HTMLVideoElement | null) => {
    (videoRef as React.MutableRefObject<HTMLVideoElement | null>).current = el;
    if (el && streamRef.current) {
      el.srcObject = streamRef.current;
      void el.play().catch(() => {});
    }
  }, []);

  const toggleMic = () => {
    const track = streamRef.current?.getAudioTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    setMicOn(track.enabled);
  };
  const toggleCam = () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    setCamOn(track.enabled);
  };
  return { videoRef, setVideoRef, state, hasVideo, hasAudio, reason, micOn, camOn, request, toggleMic, toggleCam };
};

/* --------------------------------- RTT probe -------------------------------- */

/** RTT thật tới edge Vercel gần người dùng; /health của AI chạy nền chỉ để ẩn badge khi AI chết. */
const useLatency = () => {
  const [rtt, setRtt] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    let aiUp = false;
    let pingReq: AbortController | null = null;
    let healthReq: AbortController | null = null;

    const ping = async () => {
      if (pingReq || !aiUp) return;
      const controller = new AbortController();
      pingReq = controller;
      const t0 = performance.now();
      try {
        const res = await fetch('/api/ping', { signal: controller.signal, cache: 'no-store' });
        const body = await res.json().catch(() => null);
        if (!res.ok || body?.status !== 'ok') throw new Error('ping không hợp lệ');
        if (alive && aiUp) setRtt(Math.round(performance.now() - t0));
      } catch {
        if (alive) setRtt(null);
      } finally {
        if (pingReq === controller) pingReq = null;
      }
    };

    const health = async () => {
      if (healthReq || !AIService.isConfigured()) return;
      const controller = new AbortController();
      healthReq = controller;
      try {
        await AIService.healthAtUrl(AIService.getServiceUrl(), controller.signal);
        if (!alive) return;
        const wasUp = aiUp;
        aiUp = true;
        if (!wasUp) void ping();
      } catch {
        aiUp = false;
        if (alive) setRtt(null);
      } finally {
        if (healthReq === controller) healthReq = null;
      }
    };

    void health();
    const pingId = setInterval(ping, 10000);
    const healthId = setInterval(health, 30000);

    return () => {
      alive = false;
      clearInterval(pingId);
      clearInterval(healthId);
      pingReq?.abort();
      healthReq?.abort();
    };
  }, []);

  return { rtt };
};

/* ----------------------------------- page ----------------------------------- */

const fmtClock = (sec: number) =>
  `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

interface TurnView {
  index: number;
  questionText: string;
  answerText?: string;
  confirmed: boolean;
  answeredAt?: string;
}

const AvatarInterviewSessionPage: React.FC<{ sessionId: number }> = ({ sessionId }) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { result, session, loading, error, fetchResult, submitAnswer, finishSession, submitEvaluation } =
    useMockInterviewController();

  /** Số câu ứng viên đã chọn lúc tạo phiên (3/5/8/10); phiên cũ thiếu field thì giữ mặc định 5. */
  const questionCap = Math.max(1, Math.min(session?.questionCount ?? 5, HARD_MAX_TURNS));

  const [interviewMode, setInterviewMode] = useState<'text' | 'avatar'>('text'); // mặc định text mode
  const [draft, setDraft] = useState('');
  const [question, setQuestion] = useState('');
  const [turn, setTurn] = useState(0);
  const [turnElapsed, setTurnElapsed] = useState(0);
  const [sessionElapsed, setSessionElapsed] = useState(0);
  const [busy, setBusy] = useState(false);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [showStar, setShowStar] = useState(false);
  const [notes, setNotes] = useState('');
  const [tab, setTab] = useState<'live' | 'notes'>('live');
  const logRef = useRef<HTMLDivElement>(null);
  const devicesRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Đọc interview mode từ localStorage khi mount
    setInterviewMode(getInterviewMode());
  }, []);

  const speech = useSpeech();
  const media = useLocalMedia();
  const voiceInput = useSpeechInput(setDraft);
  const { rtt } = useLatency();
  const rtc = useLiveTalkingController();

  /** Lý do phòng đang chạy browser TTS thay vì avatar — rỗng khi kênh avatar còn sống. */
  const [fallbackNote, setFallbackNote] = useState('');
  const avatarLive = interviewMode === 'avatar' && rtc.link === 'live' && !fallbackNote;
  const aiSpeaking = avatarLive ? rtc.speaking : speech.speaking;
  const briefRef = useRef<{ skills: string[]; jdText: string }>({ skills: [], jdText: '' });

  useEffect(() => {
    if (interviewMode !== 'avatar' || !session || session.status === 'COMPLETED' || rtc.link !== 'off') return;
    void (async () => {
      briefRef.current = await fetchJobBrief(session.jobId);
      // Nếu không có JD, dùng topic làm jdText dự phòng để AI service có ngữ cảnh
      if (!briefRef.current.jdText && session.topic) {
        briefRef.current = { skills: session.topic.split(/[,/&]+/).map(s => s.trim()).filter(Boolean), jdText: session.topic };
      }
      const contextTitle = session.jobTitle ?? session.topic ?? 'Phỏng vấn kỹ thuật';
      await rtc.connect(contextTitle, briefRef.current.jdText, questionCap);
    })();
  }, [interviewMode, session, rtc.link]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (rtc.link === 'unavailable' && rtc.reason) setFallbackNote(`${rtc.reason} — phòng chuyển về giọng đọc trình duyệt.`);
  }, [rtc.link, rtc.reason]);

  useEffect(() => {
    if (user?.role === 'ROLE_USER') void fetchResult(sessionId);
  }, [user, sessionId, fetchResult]);

  const turns: TurnView[] = useMemo(() => {
    const list: TurnView[] = (result?.transcript ?? []).map(e => ({
      index: e.index,
      questionText: e.questionText,
      answerText: e.answerText,
      confirmed: e.confirmed,
      answeredAt: e.answeredAt,
    }));
    if (question && !list.some(x => x.index === turn)) {
      list.push({ index: turn, questionText: question, confirmed: false });
    }
    return list.sort((a, b) => a.index - b.index);
  }, [result, turn, question]);

  // khởi tạo lượt hiện tại: resume entry chưa chốt, hoặc sinh + đọc câu mới khi BE trả rỗng
  const bootedRef = useRef(false);
  useEffect(() => {
    if (!session || session.mode !== 'AVATAR' || session.status === 'COMPLETED' || bootedRef.current) return;
    // Chế độ avatar: câu hỏi do AI service sinh nên phải chờ xong bước bắt tay kênh video.
    if (interviewMode === 'avatar' && (rtc.link === 'off' || rtc.link === 'connecting')) return;
    bootedRef.current = true;
    const src: InterviewTranscriptEntry[] = result?.transcript ?? [];
    const last = src[src.length - 1];
    const idx = session.currentQuestionIndex;
    // resume giữa phiên: `turn` phải khớp chỉ số lượt BE đã lưu, nếu không lượt kế lặp câu hỏi
    setTurn(idx);
    if (idx >= questionCap) { void autoFinish(); return; }
    if (last && last.index === idx && !last.confirmed) {
      setQuestion(last.questionText);
      setDraft(last.answerText ?? '');
      if (avatarLive) void rtc.repeat(last.questionText); else speech.speak(last.questionText);
      return;
    }
    void (async () => {
      if (avatarLive) {
        const ai = await rtc.takeQuestion(true).catch(() => null);
        if (ai?.done) { void autoFinish(); return; }
        if (ai?.questionText) { setQuestion(ai.questionText); return; }
        setFallbackNote('AI service không trả về câu hỏi — phòng chuyển về giọng đọc trình duyệt.');
      }
      const contextLabel = session.jobTitle ?? session.topic ?? 'lập trình viên';
      const q = buildAvatarQuestion(idx, contextLabel, briefRef.current.skills);
      setQuestion(q);
      speech.speak(q);
    })();
  }, [session, rtc.link, interviewMode]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setTurnElapsed(0);
    const id = setInterval(() => setTurnElapsed(e => e + 1), 1000);
    return () => clearInterval(id);
  }, [turn]);

  useEffect(() => {
    const id = setInterval(() => setSessionElapsed(e => e + 1), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [turns, draft]);

  const atCap = turn >= questionCap;
  const finished = session?.status === 'COMPLETED';
  const maxAnswerSeconds = session?.maxAnswerSeconds ?? 180;
  const sttEnabled = session?.sttEnabled !== false;
  const remainingSeconds = Math.max(0, maxAnswerSeconds - turnElapsed);

  const toggleMediaMic = () => {
    if (media.micOn && voiceInput.listening) voiceInput.stop();
    media.toggleMic();
  };

  const nextTurn = async () => {
    if (!session || !draft.trim() || !question || busy || atCap) return;
    voiceInput.stop();
    setBusy(true);
    const answerText = draft.trim();
    // BE 012 mới là nơi lưu transcript; đồng bộ sang avatar chỉ để nó giữ hội thoại + sinh câu kế.
    const ok = await submitAnswer(sessionId, { questionText: question, answerText, durationSec: turnElapsed, confirm: true });
    if (ok) {
      const nextIdx = turn + 1;
      setTurn(nextIdx);
      setDraft('');
      let next = '';
      let done = nextIdx >= questionCap;
      if (avatarLive) {
        const synced = await rtc.sendAnswer({ answerText, questionIndex: turn, durationSec: turnElapsed, confirm: true }).catch(() => null);
        done = done || Boolean(synced?.next?.done);
        next = synced?.next?.questionText ?? '';
        if (!next && synced && !done) {
          const q = await rtc.takeQuestion(true).catch(() => null);
          done = done || Boolean(q?.done);
          next = q?.questionText ?? '';
        }
        if (!next && !done) setFallbackNote('Không đồng bộ được lượt trả lời với avatar — phòng chuyển về giọng đọc trình duyệt.');
      }
      if (done) {
        setBusy(false);
        void autoFinish(answerText);
        return;
      }
      if (!next) {
        const contextLabel = session.jobTitle ?? session.topic ?? 'lập trình viên';
        next = buildAvatarQuestion(nextIdx, contextLabel, briefRef.current.skills);
        speech.speak(next);
      }
      setQuestion(next);
      void fetchResult(sessionId);
    }
    setBusy(false);
  };

  /** Đổi payload AI service trả về thành body `POST /evaluation`; null khi AI không chấm được. */
  const toEvaluationBody = (evaluation: unknown) => {
    const rubric = (evaluation as { rubric?: Record<string, number> } | null)?.rubric;
    if (!rubric) return null;
    const rawAnswers = (evaluation as {
      answers?: Array<{ index?: number; score?: number; feedback?: string }>;
    } | null)?.answers;
    const answers = (rawAnswers ?? [])
      .filter(a => typeof a.index === 'number')
      .map(a => ({
        index: a.index as number,
        score: typeof a.score === 'number' ? a.score : undefined,
        feedback: typeof a.feedback === 'string' && a.feedback.trim() ? a.feedback.trim() : undefined,
      }));
    return {
      rubric: {
        chuyenMon: rubric.chuyenMon ?? 70,
        duAn: rubric.duAn ?? 70,
        tuDuy: rubric.tuDuy ?? 70,
        truyenDat: rubric.truyenDat ?? 70,
        mucKhop: rubric.mucKhop ?? 70,
      },
      rubricVersion: (evaluation as { rubricVersion?: string })?.rubricVersion ?? AVATAR_RUBRIC_VERSION,
      strengths: (evaluation as { strengths?: string })?.strengths,
      improvements: (evaluation as { improvements?: string })?.improvements,
      answers: answers.length ? answers : undefined,
    };
  };

  /**
   * Kết thúc phiên và tạo báo cáo tự động:
   * 1. Hỏi điểm AI khi kênh avatar còn sống.
   * 2. Đóng phiên trước — BE chỉ nhận rubric khi phiên đã COMPLETED.
   * 3. Gửi rubric AI; nếu AI không chấm được thì hệ thống tự tổng hợp từ transcript.
   */
  const finishWithReport = async (extra?: InterviewTranscriptEntry) => {
    setConfirmFinish(false);
    setBusy(true);
    speech.stop();
    voiceInput.stop();
    const evaluation = await rtc.evaluate().catch(() => null);
    rtc.teardown();
    const res = await finishSession(sessionId);
    if (!res) {
      setBusy(false);
      return;
    }

    const transcript = [...(res.transcript ?? result?.transcript ?? [])];
    if (extra && !transcript.some(t => t.index === extra.index)) transcript.push(extra);
    const body = toEvaluationBody(evaluation)
      ?? buildFallbackEvaluation(transcript.filter(t => t.confirmed !== false));
    await submitEvaluation(sessionId, body).catch(() => null);
    navigate(`/mock-interviews/${sessionId}/result`);
  };

  /** Hết gói câu hỏi: AI tự chấm rồi đóng phiên, không cần ứng viên bấm nộp. */
  const autoFinish = async (lastAnswerText?: string) => {
    const extra: InterviewTranscriptEntry | undefined = lastAnswerText && question
      ? {
        index: turn,
        questionText: question,
        answerText: lastAnswerText,
        confirmed: true,
        durationSec: turnElapsed,
      }
      : undefined;
    await finishWithReport(extra);
  };

  /* Voice-first: AI đọc xong tự mở micro; STT ngầm điền draft, ngừng nói ~2.5s tự nộp lượt. */
  const lastVoiceRef = useRef(Date.now());
  useEffect(() => {
    lastVoiceRef.current = Date.now();
  }, [draft, voiceInput.interimTranscript]);

  useEffect(() => {
    if (!sttEnabled || !voiceInput.supported || finished || atCap || busy || confirmFinish) return;
    if (!question || aiSpeaking || voiceInput.listening) return;
    const t = setTimeout(() => voiceInput.start(), 300);
    return () => clearTimeout(t);
  }, [question, aiSpeaking, busy, finished, atCap, confirmFinish, voiceInput.listening, voiceInput.supported, sttEnabled]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!sttEnabled || !voiceInput.listening) return;
    const id = setInterval(() => {
      if (draft.trim() && !busy && !aiSpeaking && Date.now() - lastVoiceRef.current > 2500) void nextTurn();
    }, 500);
    return () => clearInterval(id);
  }, [voiceInput.listening, draft, busy, aiSpeaking, sttEnabled]); // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * Hết thời gian admin cấu hình: tự nộp câu đang gõ; chưa có nội dung thì dừng micro chờ.
   * Ref theo lượt để lỗi mạng không khiến effect tự nộp lặp lại vô hạn.
   */
  const autoSubmittedTurnRef = useRef(-1);
  useEffect(() => {
    if (finished || atCap || busy || confirmFinish) return;
    if (turnElapsed < maxAnswerSeconds) return;
    if (autoSubmittedTurnRef.current === turn) return;
    autoSubmittedTurnRef.current = turn;
    if (draft.trim()) void nextTurn();
    else if (voiceInput.listening) voiceInput.stop();
  }, [turn, turnElapsed, maxAnswerSeconds, draft, finished, atCap, busy, confirmFinish, voiceInput.listening]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!user || user.role !== 'ROLE_USER') {
    return <div className="p-10 text-ds-body-md text-slate-600">Vui lòng đăng nhập bằng tài khoản ứng viên.</div>;
  }
  if (!session) {
    return loading ? <LoadingBlock label="Đang tải phòng phỏng vấn..." />
      : <ErrorBlock message={error || 'Không tìm thấy phiên phỏng vấn.'} onRetry={() => void fetchResult(sessionId)} />;
  }

  const contextLabel = session.jobTitle ?? session.topic ?? 'Phòng phỏng vấn AVATAR';

  return (
    <div className="flex flex-col gap-space-md">
      {/* Header phiên: REC + RTT + Kết thúc */}
      <div className="flex flex-wrap items-center justify-between gap-space-md rounded-xl bg-white p-space-md shadow-sm">
        <div className="flex min-w-0 flex-wrap items-center gap-space-md">
          <span className="truncate text-ds-headline-sm font-bold text-slate-900">{contextLabel}</span>
          {session.companyName && (
            <span className="text-ds-label-md text-slate-600">• {session.companyName}</span>
          )}
          <span className="flex items-center gap-1.5 rounded-full bg-red-100 px-3 py-1 text-ds-label-md font-bold text-red-700 tabular-nums">
            <span className="h-2 w-2 animate-pulse rounded-full bg-error" />
            REC {fmtClock(sessionElapsed)}
          </span>
          {rtt != null && (
            <Pill
              tone={rtt < 100 ? 'success' : rtt < 300 ? 'warning' : 'danger'}
              icon="wifi"
              title="RTT thật tới edge Vercel gần nhất"
            >
              AI {rtt}ms
            </Pill>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => devicesRef.current?.scrollIntoView({ behavior: 'smooth' })} className={adminButton('ghost', 'h-10')}>
            <span className={`${ICON} text-[18px]`}>tune</span>
            Thiết bị
          </button>
          <button type="button" onClick={() => setConfirmFinish(true)} disabled={busy} className={adminButton('danger', 'h-10 disabled:opacity-40')}>
            <span className={`${ICON} text-[18px]`}>task_alt</span>
            Kết thúc &amp; Xem kết quả
          </button>
        </div>
      </div>

      {/* Stepper số câu thật của phiên (3/5/8/10 do ứng viên chọn) */}
      <div className="flex items-center gap-2 overflow-x-auto rounded-xl bg-slate-50 px-space-md py-2.5 text-ds-label-md">
        {Array.from({ length: Math.min(turn + 2, questionCap) }, (_, i) => {
          const state = i < turn ? 'done' : i === turn ? 'current' : 'todo';
          return (
            <React.Fragment key={i}>
              {i > 0 && <span className={`${ICON} shrink-0 text-[14px] text-slate-400`}>arrow_forward</span>}
              <span className={`flex shrink-0 items-center gap-1 rounded-full px-3 py-1 ${
                state === 'current' ? 'bg-indigo-600 font-bold text-on-primary'
                  : state === 'done' ? 'bg-white text-teal-600'
                    : 'bg-slate-100 text-slate-400'}`}>
                {state === 'done' && <span className={`${ICON} text-[14px]`}>check_circle</span>}
                Lượt {i + 1}
              </span>
            </React.Fragment>
          );
        })}
        <span className="ml-auto shrink-0 text-slate-600 tabular-nums">
          {Math.min(turn + 1, questionCap)}/{questionCap} câu
        </span>
      </div>

      {error && <ErrorBlock message={error} />}
      {interviewMode === 'avatar' && fallbackNote && (
        <div className="rounded-lg bg-tertiary-fixed/40 px-space-md py-3 text-on-tertiary-fixed-variant">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="m-0 text-ds-label-md">{fallbackNote}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className={adminButton('soft')}
            >
              <span className={`${ICON} text-[16px]`}>refresh</span>
              Thử kết nối lại
            </button>
          </div>
        </div>
      )}
      {atCap && !finished && (
        <ErrorBlock message={`Phiên đã đủ ${questionCap} câu, hãy kết thúc để nhận báo cáo.`} />
      )}

      <div className="grid grid-cols-1 items-start gap-space-md xl:grid-cols-[minmax(0,1fr)_360px]">
        {/* Hai khung video + câu trả lời */}
        <div className="flex min-w-0 flex-col gap-space-md">
          <div className="grid grid-cols-1 gap-space-md lg:grid-cols-2">
            {/* AI panel: avatar chiếm trọn khung, phụ đề để ở khối riêng dưới để không che miệng. */}
            <div className="relative flex h-[280px] flex-col justify-between overflow-hidden rounded-xl bg-inverse-surface p-space-md text-inverse-on-surface shadow-md">
              {/* Stream avatar từ LiveTalking: WebRTC thì có tiếng ngay, HLS phải bật tiếng bằng một cú click.
                  Khung video cố định đúng tỷ lệ 3:4 của luồng nên crop không đổi theo chiều rộng tile. */}
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                {interviewMode === 'avatar' && (
                  <video
                    ref={rtc.videoRef}
                    autoPlay
                    playsInline
                    className={`h-full w-auto max-w-full aspect-[3/4] object-cover ${avatarLive ? '' : 'hidden'}`}
                  />
                )}
              </div>
              {rtc.link === 'connecting' && (
                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-inverse-surface/85 text-center">
                  <span className={`${ICON} animate-pulse text-[30px]`}>handshake</span>
                  <p className="m-0 text-ds-label-lg font-semibold">Đang kết nối avatar...</p>
                </div>
              )}
              {!avatarLive && rtc.link !== 'connecting' && (
                <div className="absolute inset-0 flex items-center justify-center text-inverse-on-surface/50">
                  <span className={`${ICON} text-[42px]`}>smart_toy</span>
                </div>
              )}
              <div className="relative flex flex-wrap items-start justify-between gap-2">
                <span className="flex items-center gap-2 rounded-lg bg-black/25 px-3 py-1.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-600">
                    <span className={`${ICON} text-[18px] text-on-primary`}>smart_toy</span>
                  </span>
                  <span className="text-ds-label-md font-semibold">Trợ lý AI</span>
                </span>
                <span className="flex items-center gap-1.5 rounded-lg bg-black/25 px-3 py-1.5 text-ds-label-sm">
                  <span className={`h-2 w-2 rounded-full ${aiSpeaking ? 'animate-pulse bg-teal-600' : 'bg-outline'}`} />
                  {aiSpeaking ? 'AI đang nói' : 'Đang chờ trả lời'}
                </span>
              </div>
            </div>

            {/* Camera ứng viên */}
            <div className="relative flex h-[280px] items-center justify-center overflow-hidden rounded-xl bg-inverse-surface shadow-md">
              {/* Video luôn render khi đã cấp quyền để callback ref có thể gán srcObject
                  ngay khi mount. hasVideo chỉ dùng để ẩn/hiện, không dùng để guard render. */}
              {media.state === 'granted' ? (
                <>
                  <video
                    ref={media.setVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className={`h-full w-full object-cover ${media.hasVideo && media.camOn ? '' : 'hidden'}`}
                  />
                  {(!media.hasVideo || !media.camOn) && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-inverse-on-surface/60">
                      <span className={`${ICON} text-[32px]`}>videocam_off</span>
                      <span className="text-ds-label-md">{!media.hasVideo ? 'Camera không khả dụng' : 'Camera đang tắt'}</span>
                    </div>
                  )}
                </>
              ) : (
                <div className="flex max-h-full w-full flex-col items-center gap-2 overflow-y-auto p-space-md text-center text-inverse-on-surface/80">
                  <span className={`${ICON} text-[30px]`}>{media.state === 'requesting' ? 'hourglass_top' : 'videocam_off'}</span>
                  <p className="m-0 text-ds-label-lg font-semibold">
                    {media.state === 'requesting'
                      ? 'Đang mở camera...'
                      : 'Chưa bật được mic và camera'}
                  </p>
                  <p className="m-0 max-w-[44ch] text-ds-body-sm">
                    {media.reason || 'Bấm nút dưới để trình duyệt hỏi quyền dùng camera và micro.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => void media.request()}
                    disabled={media.state === 'requesting'}
                    className={adminButton('primary', 'h-9 mt-1 shrink-0 disabled:opacity-40')}
                  >
                    <span className={`${ICON} text-[16px]`}>videocam</span>
                    {media.state === 'denied' ? 'Xin lại quyền' : 'Bật mic và camera'}
                  </button>
                  {media.state !== 'requesting' && (
                    <details className="w-full text-left text-ds-label-sm text-inverse-on-surface/70">
                      <summary className="cursor-pointer text-center">Cách cấp quyền</summary>
                      <ol className="mt-1 list-decimal space-y-1 pl-4">
                        <li>Bấm biểu tượng khoá/gạt cạnh địa chỉ.</li>
                        <li>Chọn “Cài đặt trang” → Camera &amp; Microphone → “Cho phép”.</li>
                        <li>Tải lại trang rồi bấm “Xin lại quyền”.</li>
                        <li>Nếu đang mở trong khung xem trước của OpenCode, hãy mở bằng Chrome/Edge.</li>
                      </ol>
                    </details>
                  )}
                </div>
              )}
              <span className="absolute left-3 top-3 flex items-center gap-1.5 rounded-lg bg-black/40 px-3 py-1.5 text-ds-label-md text-inverse-on-surface">
                <span className={`h-2 w-2 rounded-full ${media.state === 'granted' ? 'bg-teal-600' : 'bg-outline'}`} />
                {user?.fullName ?? 'Bạn'}
              </span>
              {media.state === 'granted' && (
                <span className="absolute right-3 top-3 flex items-center gap-1.5 rounded-lg bg-black/40 px-3 py-1.5 text-ds-label-sm text-inverse-on-surface">
                  <span className={`${ICON} text-[14px]`}>{media.hasAudio ? (media.micOn ? 'mic' : 'mic_off') : 'mic_off'}</span>
                  {media.hasAudio ? (media.micOn ? 'Mic bật' : 'Mic tắt') : 'Mic không khả dụng'}
                </span>
              )}
            </div>
          </div>

          {/* Phụ đề + điều khiển giọng đọc, nằm ngoài khung video để avatar không bị che mặt. */}
          <div className="rounded-xl bg-inverse-surface p-space-md text-inverse-on-surface shadow-sm">
            <div className="flex items-center justify-between text-ds-label-sm text-inverse-on-surface/70">
              <span className="flex items-center gap-1">
                <span className={`${ICON} text-[16px]`}>subtitles</span> Phụ đề AI
              </span>
              <span className="tabular-nums">Câu {turn + 1}</span>
            </div>
            <p className="mt-1 text-ds-body-md leading-relaxed">“{question || 'Đang chuẩn bị câu hỏi...'}”</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {avatarLive && rtc.mediaSource === 'hls' && (
                <button
                  type="button"
                  onClick={() => void rtc.toggleSound()}
                  className={adminButton(rtc.soundEnabled ? 'soft' : 'primary', 'h-9')}
                  title={rtc.soundEnabled ? 'Tắt tiếng video avatar' : 'Bật tiếng video avatar'}
                >
                  <span className={`${ICON} text-[16px]`}>{rtc.soundEnabled ? 'volume_off' : 'volume_up'}</span>
                  {rtc.soundEnabled ? 'Tắt tiếng avatar' : 'Bật tiếng avatar'}
                </button>
              )}
              {rtc.soundError && (
                <span role="status" className="text-ds-label-sm text-error-container">
                  {rtc.soundError}
                </span>
              )}
              <button
                type="button"
                onClick={() => (avatarLive ? void rtc.repeat(question) : speech.speak(question))}
                disabled={!question || (!avatarLive && !speech.supported)}
                className={adminButton('soft', 'h-9 bg-white disabled:opacity-40')}
                title={avatarLive ? 'Avatar đọc lại câu hỏi' : speech.supported ? 'AI đọc lại câu hỏi bằng giọng của trình duyệt' : 'Trình duyệt không hỗ trợ đọc giọng nói'}
              >
                <span className={`${ICON} text-[16px]`}>volume_up</span>
                Nghe lại
              </button>
              {rtc.speaking && (
                <button
                  type="button"
                  onClick={() => void rtc.interruptSpeaking()}
                  className={adminButton('soft', 'h-9 bg-white')}
                  title="Avatar đang đọc, bấm để ngừng"
                >
                  <span className={`${ICON} text-[16px]`}>stop_circle</span>
                  Ngừng đọc
                </button>
              )}
            </div>
          </div>

          {/* Trả lời bằng giọng nói: STT ngầm tự nộp khi ngừng nói; ô gõ chỉ là đường lùi khi trình duyệt không hỗ trợ. */}
          <div className="rounded-xl bg-white p-space-md shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-ds-label-lg font-bold text-teal-600">
                <span className={`${ICON} text-[18px]`}>{sttEnabled ? 'keyboard_voice' : 'keyboard'}</span>
                {sttEnabled ? 'Trả lời bằng giọng nói' : 'Trả lời bằng văn bản'}
              </span>
              <span className={`flex items-center gap-2 text-ds-label-sm tabular-nums ${remainingSeconds <= 30 ? 'text-error' : 'text-slate-400'}`}>
                <span className={`${ICON} text-[16px]`}>timer</span>
                Còn {fmtClock(remainingSeconds)}
              </span>
            </div>
            <p aria-live="polite" className="mt-2 min-h-[48px] whitespace-pre-wrap text-ds-body-md text-slate-900">
              {voiceInput.listening
                ? (draft.trim() || voiceInput.interimTranscript || 'Đang nghe câu trả lời của bạn...')
                : aiSpeaking
                  ? 'AI đang đọc câu hỏi — đọc xong micro sẽ tự mở.'
                  : sttEnabled ? 'Chờ mở micro...' : 'STT đang tắt — gõ câu trả lời rồi bấm gửi.'}
            </p>
            {voiceInput.listening && (
              <p className="mt-1 text-ds-label-sm text-teal-600">Ngừng nói khoảng 2 giây để tự gửi câu trả lời.</p>
            )}
            {voiceInput.error && (
              <p className="mt-1 text-ds-label-sm text-error">
                {voiceInput.error}
                {voiceInput.supported && (
                  <button type="button" onClick={voiceInput.start} className={`${adminButton('soft', 'h-8')} ml-2`}>
                    <span className={`${ICON} text-[14px]`}>mic</span>
                    Mở lại micro
                  </button>
                )}
              </p>
            )}
            {(!voiceInput.supported || !sttEnabled) && (
              <div className="mt-2">
                <textarea
                  value={draft}
                  onChange={e => setDraft(e.target.value)}
                  disabled={finished || atCap}
                  placeholder={sttEnabled
                    ? 'Trình duyệt không hỗ trợ nhận dạng giọng nói — gõ câu trả lời rồi bấm gửi.'
                    : 'STT đang tắt theo cấu hình — gõ câu trả lời rồi bấm gửi.'}
                  className="min-h-[120px] w-full resize-y rounded-lg border border-slate-200 bg-white p-3 text-ds-body-md text-slate-900 placeholder:text-slate-400 focus:border-primary focus:outline-none disabled:opacity-50"
                />
                <button type="button" onClick={() => void nextTurn()} disabled={!draft.trim() || busy || finished || atCap} className={adminButton('primary', 'h-11 mt-2 disabled:opacity-40')}>
                  Trả lời &amp; Tiếp
                  <span className={`${ICON} text-[18px]`}>arrow_forward</span>
                </button>
              </div>
            )}
            <div ref={devicesRef} className="mt-3 flex flex-wrap items-center gap-2">
              <button type="button" onClick={toggleMediaMic} disabled={media.state !== 'granted' || !media.hasAudio} title={media.state !== 'granted' ? 'Bấm "Bật mic và camera" ở khung video để cấp quyền trước' : !media.hasAudio ? 'Chưa mở được micro của thiết bị' : 'Tắt/bật track micro của thiết bị'} className={adminButton('ghost', 'h-11 disabled:opacity-40')}>
                <span className={`${ICON} text-[18px]`}>{media.micOn ? 'mic' : 'mic_off'}</span>
                {media.micOn ? 'Tắt mic thiết bị' : 'Bật mic thiết bị'}
              </button>
              <button type="button" onClick={media.toggleCam} disabled={media.state !== 'granted' || !media.hasVideo} title={media.state !== 'granted' ? 'Bấm "Bật mic và camera" ở khung video để cấp quyền trước' : !media.hasVideo ? 'Chưa mở được camera của thiết bị' : 'Tắt/bật camera trong phiên'} className={adminButton('ghost', 'h-11 disabled:opacity-40')}>
                <span className={`${ICON} text-[18px]`}>{media.camOn ? 'videocam' : 'videocam_off'}</span>
                Camera
              </button>
              <button type="button" onClick={() => setShowStar(true)} className={adminButton('soft', 'h-11')}>
                <span className={`${ICON} text-[18px]`}>lightbulb</span>
                Gợi ý STAR
              </button>
              <div className="ml-auto flex items-center gap-2">
                <button type="button" onClick={() => setConfirmFinish(true)} disabled={busy || finished} className={adminButton('danger', 'h-11 disabled:opacity-40')}>
                  <span className={`${ICON} text-[18px]`}>assignment_turned_in</span>
                  Nộp bài
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Panel phải: Bản ghi Live / Ghi chú */}
        <aside className="flex w-full flex-col rounded-xl bg-white shadow-sm xl:sticky xl:top-20">
          <div className="flex border-b border-surface-container-high text-ds-label-lg">
            {([['live', 'Bản ghi Live'], ['notes', 'Ghi chú cá nhân']] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`flex-1 px-3 py-3 font-semibold transition-colors ${
                  tab === key ? 'border-b-2 border-primary text-primary' : 'text-slate-600 hover:text-slate-900'}`}
              >
                {label}
              </button>
            ))}
          </div>
          {tab === 'live' ? (
            <div ref={logRef} className="flex max-h-[520px] min-h-[320px] flex-col gap-3 overflow-y-auto p-space-md">
              <span className="text-ds-label-sm font-bold uppercase tracking-wide text-primary">
                Chủ đề: {contextLabel}
              </span>
              {turns.map(t => (
                <div key={t.index} className="flex flex-col gap-2">
                  <div className="flex items-start gap-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-fixed text-ds-label-sm font-bold text-indigo-700">
                      AI
                    </span>
                    <div className="rounded-lg bg-slate-50 px-3 py-2 text-ds-body-sm text-slate-900">
                      {t.questionText}
                      <span className="mt-0.5 block text-ds-label-sm text-slate-400 tabular-nums">Câu {t.index + 1}</span>
                    </div>
                  </div>
                  {(t.answerText || (t.index === turn && draft)) && (
                    <div className="flex items-start gap-2">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-teal-100 text-ds-label-sm font-bold text-teal-700">
                        Bạn
                      </span>
                      <div className={`rounded-lg px-3 py-2 text-ds-body-sm text-slate-900 ${t.confirmed ? 'bg-slate-100' : 'border border-dashed border-slate-200 bg-white'}`}>
                        {t.answerText || draft}
                        {!t.confirmed && (
                          <span className="mt-0.5 block text-ds-label-sm text-slate-400">
                            Nháp — chưa chốt lượt
                          </span>
                        )}
                        {t.confirmed && t.answeredAt && (
                          <span className="mt-0.5 block text-ds-label-sm text-slate-400">{fmtServer(t.answeredAt, 'time')}</span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))}
              {turns.length === 0 && (
                <p className="py-space-xl text-center text-ds-body-sm text-slate-400">
                  AI đang chuẩn bị câu hỏi đầu tiên...
                </p>
              )}
            </div>
          ) : (
            <div className="p-space-md">
              <textarea
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder="Ghi chú cá nhân trong phiên — chỉ hiển thị trên màn hình này, không lưu vào máy chủ."
                className="min-h-[320px] w-full resize-none rounded-lg border border-slate-200 bg-white p-3 text-ds-body-md text-slate-900 placeholder:text-slate-400 focus:border-primary focus:outline-none"
              />
            </div>
          )}
          <div className="border-t border-surface-container-high px-space-md py-2.5 text-ds-label-sm text-slate-600">
            {media.state === 'granted'
              ? `${media.hasAudio ? (media.micOn ? 'Micro đang bật' : 'Micro đang tắt') : 'Micro không khả dụng'} • ${media.hasVideo ? (media.camOn ? 'Camera đang bật' : 'Camera đang tắt') : 'Camera không khả dụng'}`
              : 'Chưa cấp quyền thiết bị — transcript vẫn ghi bình thường'}
            {avatarLive ? ' • Giọng đọc: avatar LiveTalking'
              : speech.supported ? ' • Giọng đọc: trình duyệt' : ' • Trình duyệt không hỗ trợ giọng đọc'}
          </div>
        </aside>
      </div>

      {showStar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-inverse-surface/45 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg rounded-xl bg-white p-space-xl shadow-lg">
            <h3 className="flex items-center gap-2 text-ds-headline-sm font-bold text-slate-900">
              <span className={`${ICON} text-amber-500`}>lightbulb</span>
              Khung trả lời STAR
            </h3>
            <dl className="mt-4 flex flex-col gap-3 text-ds-body-md text-slate-900">
              {[
                ['Situation', 'Bối cảnh dự án/vấn đề bạn gặp'],
                ['Task', 'Nhiệm vụ của bạn, mục tiêu đo được'],
                ['Action', 'Bạn đã làm gì, vì sao chọn cách đó'],
                ['Result', 'Kết quả kèm số liệu hoặc bài học'],
              ].map(([k, v]) => (
                <div key={k} className="rounded-lg bg-slate-50 px-4 py-3">
                  <dt className="font-bold text-primary">{k}</dt>
                  <dd className="m-0 text-ds-body-sm text-slate-600">{v}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-ds-body-sm text-slate-400">
              Đây là khung gợi ý cách trình bày, không phải nhận định AI về câu trả lời của bạn.
            </p>
            <button type="button" onClick={() => setShowStar(false)} className={adminButton('primary', 'mt-4 w-full justify-center')}>
              Quay lại phiên
            </button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmFinish}
        title="Kết thúc phiên và chuyển tới báo cáo?"
        message={draft.trim()
          ? 'Lượt đang gõ dở sẽ không được chốt. Hệ thống sẽ tự tổng hợp báo cáo đánh giá từ các lượt đã trả lời.'
          : 'Hệ thống sẽ tự tổng hợp báo cáo đánh giá 5 chiều từ transcript ngay khi kết thúc.'}
        confirmLabel="Kết thúc & Xem kết quả"
        cancelLabel="Tiếp tục"
        danger
        onConfirm={() => void finishWithReport()}
        onCancel={() => setConfirmFinish(false)}
      />
    </div>
  );
};

export default AvatarInterviewSessionPage;
