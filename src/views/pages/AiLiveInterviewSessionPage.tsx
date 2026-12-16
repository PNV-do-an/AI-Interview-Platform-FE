import React, { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useMockInterviewController } from '../../controllers/useMockInterviewController';
import { useAuth } from '../../context/AuthContext';
import { useGeminiLiveInterview } from '../../hooks/useGeminiLiveInterview';
import { InterviewSession } from '../../models/Interview.model';
import ConfirmDialog from '../components/ConfirmDialog';
import { Card, buttonClass } from '../components/ui';

/**
 * Phòng phỏng vấn thoại AI Live (mode AI_LIVE, thay phòng AVATAR cũ):
 * CV + JD -> interview context (BE) -> Gemini Live -> transcript realtime -> báo cáo AI.
 */

const PIPELINE = [
  { icon: 'upload_file', label: 'CV đã tải lên' },
  { icon: 'auto_awesome', label: 'Gemini phân tích CV' },
  { icon: 'psychology', label: 'Trích xuất kỹ năng & kinh nghiệm' },
  { icon: 'tune', label: 'Tạo interview context' },
  { icon: 'bolt', label: 'Gemini Live' },
  { icon: 'mic', label: 'Phỏng vấn thoại thời gian thực' },
  { icon: 'assessment', label: 'Báo cáo AI' },
];

const formatTime = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

const PipelineSteps: React.FC = () => (
  <ol className="flex flex-wrap items-center gap-2">
    {PIPELINE.map((step, index) => (
      <li key={step.label} className="flex items-center gap-2">
        <span className="flex items-center gap-1.5 rounded-full bg-surface-low px-3 py-1.5 text-label-sm text-ink-variant">
          <span className="material-symbols-outlined text-[16px] text-primary">{step.icon}</span>
          {step.label}
        </span>
        {index < PIPELINE.length - 1 && (
          <span className="material-symbols-outlined text-[16px] text-slate-400">arrow_forward</span>
        )}
      </li>
    ))}
  </ol>
);

const TranscriptPanel: React.FC<{
  lines: { id: number; role: 'ai' | 'user'; text: string }[];
  aiSpeaking: boolean;
}> = ({ lines, aiSpeaking }) => {
  const boxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    boxRef.current?.scrollTo({ top: boxRef.current.scrollHeight, behavior: 'smooth' });
  }, [lines]);

  return (
    <Card className="flex min-h-[320px] flex-col bg-card">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="m-0 text-headline-sm text-ink">Hội thoại trực tiếp</h3>
        <span className="flex items-center gap-1.5 text-label-sm text-ink-variant">
          <span className={`h-2 w-2 rounded-full ${aiSpeaking ? 'animate-pulse bg-primary' : 'bg-slate-300'}`} />
          {aiSpeaking ? 'AI đang nói' : 'Đang nghe'}
        </span>
      </div>
      <div ref={boxRef} className="flex max-h-[420px] flex-1 flex-col gap-3 overflow-y-auto pr-1">
        {lines.length === 0 ? (
          <p className="m-0 text-body-sm text-ink-variant">
            Transcript sẽ hiện ở đây ngay khi AI bắt đầu nói.
          </p>
        ) : (
          lines.map((line) => (
            <div
              key={line.id}
              className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-body-sm leading-relaxed ${
                line.role === 'ai'
                  ? 'self-start rounded-tl-sm bg-surface-low text-ink'
                  : 'self-end rounded-tr-sm bg-primary text-on-primary'
              }`}
            >
              <div className={`mb-0.5 text-[10px] font-bold uppercase tracking-wide ${
                line.role === 'ai' ? 'text-primary' : 'text-on-primary/70'
              }`}>
                {line.role === 'ai' ? 'NVA · Nhà tuyển dụng AI' : 'Bạn'}
              </div>
              {line.text}
            </div>
          ))
        )}
      </div>
    </Card>
  );
};

const LiveRoom: React.FC<{ session: InterviewSession }> = ({ session }) => {
  const navigate = useNavigate();
  const {
    status, error, notice, lines, elapsed, maxMinutes, muted, aiSpeaking, savedTurns,
    connect, endCall, toggleMute,
  } = useGeminiLiveInterview(session);
  const [confirmEnd, setConfirmEnd] = useState(false);

  useEffect(() => {
    if (status === 'ended') {
      navigate(`/mock-interviews/${session.id}/result`, { replace: true });
    }
  }, [status, navigate, session.id]);

  const inCall = status === 'live' || status === 'connecting'
    || status === 'reconnecting' || status === 'ending';
  const statusLabel =
    status === 'connecting' ? 'Đang kết nối Gemini Live…'
      : status === 'reconnecting' ? 'Đang nối lại cuộc gọi…'
        : status === 'ending' ? 'Đang tổng hợp báo cáo…'
          : status === 'live' ? (aiSpeaking ? 'AI đang nói…' : 'Đang lắng nghe bạn…')
            : status === 'error' ? 'Kết nối bị gián đoạn'
              : 'Sẵn sàng bắt đầu';

  const runEnd = async () => {
    setConfirmEnd(false);
    await endCall();
  };

  return (
    <div className="flex flex-col gap-4">
      <Card className="bg-card">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2 rounded-full bg-surface-low px-3 py-1">
              <span className={`h-2.5 w-2.5 rounded-full ${
                status === 'live' ? 'animate-ping bg-primary' : 'bg-slate-300'
              }`} />
              <span className="text-label-sm font-semibold text-ink">Phỏng vấn thoại AI Live</span>
              <span className="text-slate-500">/</span>
              <span className="text-label-md text-ink">{session.jobTitle ?? session.topic}</span>
            </div>
            <div className="flex items-baseline gap-1 font-mono text-[12px]">
              <span className="text-ink-variant">Thời gian</span>
              <span className="font-medium text-ink tabular-nums">
                {formatTime(elapsed)} / {formatTime(maxMinutes * 60)}
              </span>
            </div>
          </div>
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
      </Card>

      {error && (
        <div className="flex items-start gap-2 rounded-lg bg-danger-bg px-3 py-2.5 text-body-sm text-danger-text" role="alert">
          <span className="material-symbols-outlined shrink-0 text-[18px]">error</span>
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="flex items-start gap-2 rounded-lg bg-primary-fixed px-3 py-2.5 text-body-sm text-on-primary-fixed" role="status">
          <span className="material-symbols-outlined shrink-0 text-[18px]">sync</span>
          <span>{notice}</span>
        </div>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Card className="flex flex-col items-center gap-4 bg-card px-6 py-8">
          {/* Orb trạng thái: vòng lan khi AI nói, im lặng khi chờ */}
          <div className="relative flex h-40 w-40 items-center justify-center">
            <span className={`absolute inset-0 rounded-full bg-indigo-500/15 ${aiSpeaking ? 'animate-ping' : ''}`} />
            <span className={`absolute inset-4 rounded-full bg-indigo-500/20 ${aiSpeaking ? 'animate-pulse' : ''}`} />
            <span className="relative flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg">
              <span className="material-symbols-outlined text-[44px]">
                {aiSpeaking ? 'graphic_eq' : 'mic'}
              </span>
            </span>
          </div>

          <div className="text-center">
            <p className="m-0 text-headline-sm text-ink">{statusLabel}</p>
            <p className="m-0 mt-1 text-body-sm text-ink-variant">
              Trả lời bằng giọng nói; AI sẽ hỏi tiếp dựa trên CV và mô tả công việc.
            </p>
          </div>

          {status === 'idle' || status === 'error' ? (
            <div className="flex w-full flex-col items-center gap-4">
              <PipelineSteps />
              <p className="m-0 max-w-xl text-center text-body-sm text-ink-variant">
                Hệ thống dùng CV mới nhất của bạn, phân tích lại cùng tin tuyển dụng đã chọn rồi mở
                cuộc gọi với Gemini 3.1 Flash Live. Cần quyền micro và API key Gemini Live đã cấu hình.
              </p>
              <button type="button" onClick={() => void connect()} className={buttonClass('primary', 'gap-1')}>
                <span className="material-symbols-outlined text-[18px]">play_arrow</span>
                {status === 'error' ? 'Thử kết nối lại' : 'Bắt đầu buổi phỏng vấn'}
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={toggleMute}
                disabled={status !== 'live'}
                className={buttonClass('secondary', 'gap-1 disabled:opacity-40')}
              >
                <span className="material-symbols-outlined text-[18px]">
                  {muted ? 'mic_off' : 'mic'}
                </span>
                {muted ? 'Đang tắt micro' : 'Tắt micro'}
              </button>
              <span className="rounded-full bg-surface-low px-3 py-1 text-label-sm text-ink-variant tabular-nums">
                Đã lưu {savedTurns} lượt / tối đa {session.questionCount} câu
              </span>
            </div>
          )}
        </Card>

        <TranscriptPanel lines={lines} aiSpeaking={aiSpeaking} />
      </div>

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
