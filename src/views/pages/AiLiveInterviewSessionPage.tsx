import React, { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useMockInterviewController } from '../../controllers/useMockInterviewController';
import { useAuth } from '../../context/AuthContext';
import { useGeminiLiveInterview, LiveTranscriptLine } from '../../hooks/useGeminiLiveInterview';
import { useSpeechInput } from '../../hooks/useSpeechInput';
import { InterviewSession } from '../../models/Interview.model';
import ConfirmDialog from '../components/ConfirmDialog';
import { buttonClass } from '../components/ui';

/**
 * Phòng phỏng vấn thoại AI Live toàn màn hình (mode AI_LIVE):
 * - Hiển thị toàn màn hình (che sidebar/header + nút bật/tắt Fullscreen trình duyệt).
 * - AI hỏi bằng giọng nói (Gemini Live 24kHz PCM) kèm phụ đề trực tiếp.
 * - Ứng viên bấm Mic để nói -> xem trước & chỉnh sửa văn bản chuyển đổi -> bấm Gửi.
 * - Chặn câu lệch chủ đề 0-token trước khi gửi và ghi nhận vào đánh giá cuối buổi.
 */

const formatTime = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

const ChatTranscript: React.FC<{
  lines: LiveTranscriptLine[];
  aiSpeaking: boolean;
  awaitingAi: boolean;
}> = ({ lines, aiSpeaking, awaitingAi }) => {
  const boxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    boxRef.current?.scrollTo({ top: boxRef.current.scrollHeight, behavior: 'smooth' });
  }, [lines, awaitingAi]);

  return (
    <div ref={boxRef} className="flex flex-1 flex-col gap-3 overflow-y-auto px-4 py-4 sm:px-8">
      {lines.length === 0 ? (
        <div className="my-auto flex flex-col items-center justify-center gap-3 text-center">
          <div className="relative flex h-24 w-24 items-center justify-center">
            <span className={`absolute inset-0 rounded-full bg-indigo-500/15 ${aiSpeaking ? 'animate-ping' : ''}`} />
            <span className="relative flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg">
              <span className="material-symbols-outlined text-[32px]">
                {aiSpeaking ? 'graphic_eq' : 'record_voice_over'}
              </span>
            </span>
          </div>
          <p className="m-0 max-w-md text-body-md text-ink-variant">
            Hội thoại phỏng vấn sẽ hiển thị ở đây. Sau khi NVA đặt câu hỏi, hãy nhấn nút Micro bên dưới để nói, kiểm tra lại nội dung đã chuyển đổi rồi bấm Gửi.
          </p>
        </div>
      ) : (
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-3">
          {lines.map((line) => (
            <div
              key={line.id}
              className={`max-w-[85%] rounded-2xl px-4 py-3 text-body-sm leading-relaxed shadow-sm ${
                line.role === 'ai'
                  ? line.offTopic
                    ? 'self-start rounded-tl-sm border border-amber-300 bg-amber-50 text-amber-950'
                    : 'self-start rounded-tl-sm bg-card text-ink border border-slate-200/70'
                  : line.offTopic
                    ? 'self-end rounded-tr-sm border border-amber-300 bg-amber-100 text-amber-950'
                    : 'self-end rounded-tr-sm bg-primary text-on-primary'
              }`}
            >
              <div
                className={`mb-1 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide ${
                  line.offTopic
                    ? 'text-amber-800'
                    : line.role === 'ai'
                      ? 'text-primary'
                      : 'text-on-primary/80'
                }`}
              >
                <span>{line.role === 'ai' ? 'NVA · Nhà tuyển dụng AI' : 'Bạn'}</span>
                {line.offTopic && (
                  <span className="rounded bg-amber-200/80 px-1.5 py-0.5 text-[9px]">
                    Lệch chủ đề
                  </span>
                )}
              </div>
              <div className="whitespace-pre-wrap">{line.text}</div>
            </div>
          ))}
          {awaitingAi && (
            <div className="self-start rounded-2xl rounded-tl-sm border border-slate-200/70 bg-card px-4 py-2.5 text-body-sm text-ink-variant">
              <span className="inline-flex items-center gap-2">
                <span className="h-2 w-2 animate-pulse rounded-full bg-primary" />
                NVA đang phản hồi…
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const LiveRoom: React.FC<{ session: InterviewSession }> = ({ session }) => {
  const navigate = useNavigate();
  const {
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
  } = useGeminiLiveInterview(session);

  const [draft, setDraft] = useState('');
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [isBrowserFullscreen, setIsBrowserFullscreen] = useState(
    typeof document !== 'undefined' && Boolean(document.fullscreenElement),
  );
  const speech = useSpeechInput(setDraft);

  useEffect(() => {
    const onFsChange = () => setIsBrowserFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (status === 'ended') {
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => undefined);
      }
      navigate(`/mock-interviews/${session.id}/result`, { replace: true });
    }
  }, [status, navigate, session.id]);

  useEffect(() => {
    if (status !== 'live' && speech.listening) {
      speech.stop();
    }
  }, [status, speech]);

  const toggleBrowserFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Trình duyệt có thể chặn Fullscreen API nếu không có cử chỉ hợp lệ.
    }
  };

  const handleToggleMic = () => {
    if (speech.listening) {
      speech.stop();
      return;
    }
    if (aiSpeaking) {
      interruptAi();
    }
    speech.start();
  };

  const handleSend = () => {
    if (awaitingAi || status !== 'live') {
      return;
    }
    const combined = [draft.trim(), speech.interimTranscript.trim()].filter(Boolean).join(' ').trim();
    if (speech.listening) {
      speech.stop();
    }
    if (!combined) {
      return;
    }
    const sent = submitAnswerText(combined);
    if (sent) {
      setDraft('');
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const runEnd = async () => {
    setConfirmEnd(false);
    if (speech.listening) {
      speech.stop();
    }
    await endCall();
  };

  const inCall = status === 'live' || status === 'connecting'
    || status === 'reconnecting' || status === 'ending';
  const statusLabel =
    status === 'connecting' ? 'Đang kết nối Gemini Live…'
      : status === 'reconnecting' ? 'Đang nối lại cuộc gọi…'
        : status === 'ending' ? 'Đang tổng hợp báo cáo…'
          : status === 'live' ? (aiSpeaking ? 'NVA đang nói…' : speech.listening ? 'Đang thu âm giọng nói…' : 'Sẵn sàng nhận câu trả lời')
            : status === 'error' ? 'Kết nối bị gián đoạn'
              : 'Sẵn sàng bắt đầu';

  const canSend = status === 'live'
    && !awaitingAi
    && Boolean(draft.trim() || speech.interimTranscript.trim());

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-surface">
      {/* Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 bg-card px-4 py-3 shadow-sm sm:px-6">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 rounded-full bg-surface-low px-3 py-1">
            <span className={`h-2.5 w-2.5 rounded-full ${
              status === 'live' ? 'animate-ping bg-primary' : 'bg-slate-300'
            }`} />
            <span className="text-label-sm font-semibold text-ink">Phỏng vấn AI Live</span>
            <span className="text-slate-400">/</span>
            <span className="max-w-[220px] truncate text-label-md text-ink sm:max-w-[360px]">
              {session.jobTitle ?? session.topic}
            </span>
          </div>

          <div className="flex items-baseline gap-1 font-mono text-[12px]">
            <span className="text-ink-variant">Thời gian</span>
            <span className="font-medium text-ink tabular-nums">
              {formatTime(elapsed)} / {maxMinutes == null ? '—' : formatTime(maxMinutes * 60)}
            </span>
          </div>

          <span className="rounded-full bg-surface-low px-2.5 py-1 text-label-sm text-ink-variant tabular-nums">
            {savedTurns} lượt hợp lệ
          </span>

          {offTopicStrikes > 0 && (
            <span
              className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-label-sm font-semibold text-amber-900 tabular-nums"
              role="status"
            >
              <span className="material-symbols-outlined text-[15px]">warning</span>
              Lệch chủ đề: {offTopicStrikes}/{maxOffTopicStrikes}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void toggleBrowserFullscreen()}
            className={buttonClass('secondary', 'gap-1')}
            title={isBrowserFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
          >
            <span className="material-symbols-outlined text-[18px]">
              {isBrowserFullscreen ? 'fullscreen_exit' : 'fullscreen'}
            </span>
            <span className="hidden sm:inline">
              {isBrowserFullscreen ? 'Thu gọn' : 'Toàn màn hình'}
            </span>
          </button>

          {!inCall && (
            <button
              type="button"
              onClick={() => navigate('/mock-interviews')}
              className={buttonClass('secondary', 'gap-1')}
            >
              <span className="material-symbols-outlined text-[18px]">arrow_back</span>
              <span>Quay lại</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setConfirmEnd(true)}
            disabled={!inCall}
            className={buttonClass('danger', 'gap-1 disabled:opacity-40')}
          >
            <span className="material-symbols-outlined text-[18px]">call_end</span>
            <span>Kết thúc phỏng vấn</span>
          </button>
        </div>
      </header>

      {/* Alerts */}
      {(error || speech.error || notice) && (
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-2 px-4 pt-3">
          {error && (
            <div className="flex items-start gap-2 rounded-lg bg-danger-bg px-3 py-2 text-body-sm text-danger-text" role="alert">
              <span className="material-symbols-outlined shrink-0 text-[18px]">error</span>
              <span>{error}</span>
            </div>
          )}
          {speech.error && (
            <div className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-body-sm text-amber-900" role="alert">
              <span className="material-symbols-outlined shrink-0 text-[18px]">mic_off</span>
              <span>{speech.error}</span>
            </div>
          )}
          {notice && (
            <div className="flex items-start gap-2 rounded-lg bg-primary-fixed px-3 py-2 text-body-sm text-on-primary-fixed" role="status">
              <span className="material-symbols-outlined shrink-0 text-[18px]">info</span>
              <span>{notice}</span>
            </div>
          )}
        </div>
      )}

      {/* Main Content */}
      {status === 'idle' || status === 'error' ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-5 px-6 text-center">
          <div className="relative flex h-36 w-36 items-center justify-center">
            <span className="absolute inset-0 rounded-full bg-indigo-500/15" />
            <span className="relative flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg">
              <span className="material-symbols-outlined text-[44px]">mic</span>
            </span>
          </div>
          <div className="max-w-lg">
            <h2 className="m-0 text-headline-md text-ink">{statusLabel}</h2>
            <p className="m-0 mt-2 text-body-sm text-ink-variant">
              AI sẽ đặt câu hỏi bằng giọng nói dựa trên CV và JD của bạn. Nhấn nút Micro để trả lời, kiểm tra lại nội dung chuyển đổi thành chữ rồi bấm Gửi.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void connect()}
            className={buttonClass('primary', 'gap-1.5 px-6 py-3 text-base')}
          >
            <span className="material-symbols-outlined text-[20px]">play_arrow</span>
            {status === 'error' ? 'Thử kết nối lại' : 'Bắt đầu buổi phỏng vấn'}
          </button>
        </div>
      ) : (
        <>
          {/* Compact AI Status Strip */}
          <div className="flex items-center justify-center gap-2 border-b border-slate-200/60 bg-surface-low/60 px-4 py-2 text-label-sm text-ink-variant">
            <span className={`material-symbols-outlined text-[18px] text-primary ${aiSpeaking ? 'animate-pulse' : ''}`}>
              {aiSpeaking ? 'graphic_eq' : 'support_agent'}
            </span>
            <span className="font-medium text-ink">{statusLabel}</span>
            {aiSpeaking && (
              <button
                type="button"
                onClick={interruptAi}
                className="ml-2 rounded-full bg-card px-2.5 py-0.5 text-[11px] font-medium text-ink hover:bg-slate-100"
              >
                Dừng giọng AI
              </button>
            )}
          </div>

          <ChatTranscript lines={lines} aiSpeaking={aiSpeaking} awaitingAi={awaitingAi} />

          {/* Bottom Voice-to-Text Preview Composer (Gemini chat style) */}
          <footer className="border-t border-slate-200/80 bg-card px-4 py-3 sm:px-6">
            <div className="mx-auto flex w-full max-w-3xl flex-col gap-2">
              {speech.listening && (
                <div className="flex items-center gap-2 rounded-lg bg-indigo-50 px-3 py-1.5 text-body-sm text-indigo-900">
                  <span className="h-2.5 w-2.5 animate-ping rounded-full bg-red-500" />
                  <span className="font-medium">Đang chuyển giọng nói sang văn bản:</span>
                  <span className="truncate italic text-indigo-700">
                    {speech.interimTranscript || 'Hãy bắt đầu nói…'}
                  </span>
                </div>
              )}

              <div className="flex items-end gap-2">
                <button
                  type="button"
                  onClick={handleToggleMic}
                  disabled={status !== 'live'}
                  className={buttonClass(
                    speech.listening ? 'danger' : 'secondary',
                    'h-11 shrink-0 gap-1.5 px-3.5 disabled:opacity-40',
                  )}
                  title={speech.listening ? 'Dừng ghi âm' : 'Nhấn để nói'}
                >
                  <span className="material-symbols-outlined text-[20px]">
                    {speech.listening ? 'stop_circle' : 'mic'}
                  </span>
                  <span className="hidden sm:inline">
                    {speech.listening ? 'Dừng nói' : 'Nhấn để nói'}
                  </span>
                </button>

                <textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={handleKeyDown}
                  disabled={status !== 'live'}
                  rows={2}
                  placeholder="Nhấn Micro để nói — kết quả chuyển đổi sẽ hiện tại đây để bạn kiểm tra, chỉnh sửa trước khi gửi (hoặc nhập trực tiếp)…"
                  className="min-h-[44px] max-h-36 flex-1 resize-none rounded-xl border border-slate-300 bg-surface px-3.5 py-2.5 text-body-sm text-ink focus:border-primary focus:outline-none disabled:opacity-50"
                />

                {draft && (
                  <button
                    type="button"
                    onClick={() => setDraft('')}
                    disabled={status !== 'live'}
                    className={buttonClass('secondary', 'h-11 shrink-0 px-3 disabled:opacity-40')}
                    title="Xóa nháp để nói lại"
                  >
                    <span className="material-symbols-outlined text-[18px]">backspace</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleSend}
                  disabled={!canSend}
                  className={buttonClass('primary', 'h-11 shrink-0 gap-1 px-4 disabled:opacity-40')}
                >
                  <span className="material-symbols-outlined text-[18px]">send</span>
                  <span>Gửi</span>
                </button>
              </div>
            </div>
          </footer>
        </>
      )}

      <ConfirmDialog
        open={confirmEnd}
        title="Kết thúc buổi phỏng vấn?"
        message="Hệ thống sẽ dừng cuộc gọi, chấm điểm 5 tiêu chí rubric và tạo báo cáo AI từ transcript. Không thể tiếp tục lại phiên này."
        confirmLabel="Kết thúc & xem báo cáo"
        cancelLabel="Tiếp tục phỏng vấn"
        danger
        onConfirm={() => void runEnd()}
        onCancel={() => setConfirmEnd(false)}
      />
    </div>
  );
};

const AiLiveInterviewSessionPage: React.FC<{ sessionId: number }> = ({ sessionId }) => {
  const { user } = useAuth();
  const { session, loading, error, fetchResult } = useMockInterviewController();

  useEffect(() => {
    if (user?.role === 'ROLE_USER') {
      void fetchResult(sessionId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, sessionId]);

  if (!user || user.role !== 'ROLE_USER') {
    return (
      <div className="p-10 text-body-md text-ink-variant">
        Vui lòng đăng nhập bằng tài khoản ứng viên.
      </div>
    );
  }
  if (!session) {
    return (
      <div className="p-10 text-body-md text-ink-variant">
        {loading ? 'Đang tải phiên phỏng vấn…' : (error || 'Không tìm thấy phiên phỏng vấn.')}
      </div>
    );
  }
  if (session.status === 'COMPLETED') {
    return <Navigate to={`/mock-interviews/${sessionId}/result`} replace />;
  }
  return <LiveRoom session={session} />;
};

export default AiLiveInterviewSessionPage;
