/**
 * Màn chi tiết chương trình ôn tập (route /study/:id, shell CandidateLayout).
 *
 * Nối thật API Study Program: GET /study/programs/{id}, GET /study/programs/{id}/topics,
 * GET /study/topics/{topicId}/questions (phân trang, size 1–50) và
 * POST /study/topics/{topicId}/answer (chấm câu trả lời). Chủ đề/câu hỏi của user khác
 * BE trả 404 — màn hiển thị message lỗi từ BE.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useStudyController } from '../../controllers/useStudyController';
import { useAuth } from '../../context/AuthContext';
import {
  AnswerEvaluationResponse,
  AnswerCriterion,
  RubricEvaluationMetadata,
  ARCHETYPE_LABELS,
  DIFFICULTY_LABELS,
  PROGRAM_STATUS_LABELS,
  PROGRAM_TYPE_LABELS,
  QUESTION_TYPE_LABELS,
  QuestionResponse,
} from '../../models/Study.model';
import { adminButton, adminInputClass, fmtServer, Pagination } from '../components/adminKit';
import { CARD, CandidatePageHeader, ICON, SOFT } from '../components/candidateKit';

const PAGE_SIZE = 10;

const note = 'text-ds-body-sm text-on-surface-variant';

const STATUS_TONE: Record<string, string> = {
  ACTIVE: 'bg-teal-100/40 text-teal-700',
  COMPLETED: 'bg-indigo-600 text-on-primary',
  ARCHIVED: 'bg-slate-200 text-slate-600',
};

const TYPE_CHIP: Record<string, string> = {
  MCQ: 'bg-primary-fixed text-primary',
  ESSAY: 'bg-teal-100/40 text-teal-700',
};

function getAnswerFailureMessage(error: any): string {
  const detail = error?.response?.data?.detail;
  const status = detail?.providerStatus;
  const errorType = detail?.providerErrorType;
  const errorCode = String(detail?.providerErrorCode ?? '').toUpperCase();

  if (status === 429 || errorCode.includes('RESOURCE_EXHAUSTED')) {
    return 'AI đang nhận quá nhiều yêu cầu. Vui lòng thử lại sau.';
  }
  if (status === 503 || errorCode === 'UNAVAILABLE') {
    return 'Dịch vụ AI đang quá tải. Vui lòng thử lại sau.';
  }
  if (errorType === 'NETWORK_OR_TIMEOUT') {
    return 'Không thể kết nối dịch vụ AI. Vui lòng thử lại sau.';
  }
  return 'Không đánh giá được câu trả lời. Vui lòng thử lại sau.';
}

export function RubricEvaluationDetails({ evaluation }: { evaluation: RubricEvaluationMetadata & { criteria?: AnswerCriterion[] } }) {
  return <div className="flex flex-col gap-1 text-ds-body-sm">
    {evaluation.classification && <span className="font-semibold text-primary">Mức luyện tập: {evaluation.classification}</span>}
    <div className="flex flex-wrap gap-2 text-on-surface-variant">
      {evaluation.rubricArchetype && <span>Dạng câu hỏi: {ARCHETYPE_LABELS[evaluation.rubricArchetype] ?? evaluation.rubricArchetype}</span>}
      {evaluation.rubricRevision != null && <span>Bộ tiêu chí phiên bản {evaluation.rubricRevision}</span>}
    </div>
    {(evaluation.criteria ?? []).map((criterion, index) => <div key={criterion.criterionId ?? `${criterion.name}-${index}`} className="flex flex-wrap items-baseline gap-2">
      <span className="font-semibold text-on-surface">{criterion.name}</span>
      {criterion.score != null && <span className="font-semibold text-primary">{criterion.score.toFixed(1)}{criterion.maxScore != null ? `/${criterion.maxScore}` : ''}</span>}
      {criterion.weight != null && <span>Trọng số: {criterion.weight}%</span>}
      {criterion.contribution != null && <span>Đóng góp: {criterion.contribution.toFixed(2)}/10</span>}
      {criterion.comment && <span className="basis-full text-on-surface-variant">{criterion.comment}</span>}
    </div>)}
  </div>;
}

const StudyProgramDetailPage = () => {
  const { id } = useParams();
  const programId = Number(id);
  const { user } = useAuth();
  const {
    program, topics, questions, loading, error,
    summary, studyLog, resetStudy, fetchProgram, fetchTopics, fetchSummary, fetchStudyLog, fetchQuestions, submitAnswer,
  } = useStudyController();

  const [activeTopicId, setActiveTopicId] = useState<number | null>(null);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [evaluations, setEvaluations] = useState<Record<number, AnswerEvaluationResponse>>({});
  const [submittingId, setSubmittingId] = useState<number | null>(null);
  const [answerErrors, setAnswerErrors] = useState<Record<number, string>>({});
  const [activeQuestion, setActiveQuestion] = useState<QuestionResponse | null>(null);

  useEffect(() => {
    if (user?.role === 'ROLE_USER' && Number.isFinite(programId)) {
      resetStudy();
      setActiveTopicId(null);
      setAnswers({});
      setEvaluations({});
      setAnswerErrors({});
      void fetchProgram(programId);
      void fetchTopics(programId);
      void fetchSummary(programId);
      void fetchStudyLog(programId);
    }
  }, [fetchProgram, fetchStudyLog, fetchSummary, fetchTopics, programId, resetStudy, user]);

  const loadQuestions = useCallback(async (topicId: number, nextPage: number) => {
    setAnswerErrors({});
    await fetchQuestions(topicId, nextPage, PAGE_SIZE);
  }, [fetchQuestions]);

  const selectTopic = async (topicId: number) => {
    setActiveQuestion(null);
    setActiveTopicId(topicId);
    setAnswers({});
    setEvaluations({});
    setAnswerErrors({});
    const result = await fetchQuestions(topicId, 0, PAGE_SIZE);
    const firstQuestion = result?.content[0];
    if (firstQuestion) setActiveQuestion(firstQuestion);
  };

  const onPage = (nextPage: number) => {
    if (activeTopicId !== null) void loadQuestions(activeTopicId, nextPage);
  };

  const handleSubmit = async (topicId: number, question: QuestionResponse) => {
    const answer = (answers[question.id] ?? '').trim();
    if (!answer || submittingId !== null) return;
    setSubmittingId(question.id);
    setAnswerErrors((prev) => {
      const next = { ...prev };
      delete next[question.id];
      return next;
    });
    try {
      const result = await submitAnswer(topicId, question.id, answer);
      if (result) {
        setEvaluations((prev) => ({ ...prev, [question.id]: result }));
      }
    } catch (e: any) {
      setAnswerErrors((prev) => ({
        ...prev,
        [question.id]: getAnswerFailureMessage(e),
      }));
    } finally {
      setSubmittingId(null);
    }
  };

  useEffect(() => {
    if (!activeQuestion) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && submittingId === null) setActiveQuestion(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeQuestion, submittingId]);

  if (!user || user.role !== 'ROLE_USER') {
    return (
      <div className={`${CARD} p-space-lg text-ds-body-md text-slate-600`}>
        Vui lòng đăng nhập bằng tài khoản ứng viên.
      </div>
    );
  }

  const progressPct = program && program.totalTopics > 0
    ? Math.max(0, Math.min(100, Math.round((program.completedTopics / program.totalTopics) * 100)))
    : 0;

  return (
    <div className="flex flex-col gap-space-xl">
      <CandidatePageHeader
        crumbs={[
          { label: 'Trang chủ', to: '/dashboard' },
          { label: 'Lộ trình ôn tập', to: '/study' },
          { label: program?.title ?? 'Chi tiết chương trình' },
        ]}
        title={program?.title ?? 'Chương trình ôn tập'}
        subtitle={program?.description}
        actions={
          <Link to="/study" className={adminButton('ghost', 'min-h-11 no-underline')}>
            <span className={`${ICON} text-[18px] text-primary`} aria-hidden="true">arrow_back</span>
            Về danh sách
          </Link>
        }
      />

      {error && (
        <p role="alert" className="m-0 flex items-center gap-2 rounded-lg bg-red-100 px-4 py-3 text-ds-body-md text-red-700">
          <span className={`${ICON} text-[18px]`} aria-hidden="true">error</span>
          {error}
        </p>
      )}

      {program && (
        <section className={`${CARD} flex flex-col gap-space-md p-space-lg`}>
          <div className="flex flex-wrap items-center gap-space-xs text-ds-label-md text-slate-600">
            <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-ds-label-sm text-slate-900">
              {PROGRAM_TYPE_LABELS[program.programType] ?? program.programType}
            </span>
            {program.targetPosition && <span>Vị trí: {program.targetPosition}</span>}
            {program.difficultyLevel && <span>Độ khó: {DIFFICULTY_LABELS[program.difficultyLevel] ?? program.difficultyLevel}</span>}
            <span className={`ml-auto rounded-full px-2.5 py-0.5 text-ds-label-sm font-bold ${STATUS_TONE[program.status] ?? STATUS_TONE.ACTIVE}`}>
              {PROGRAM_STATUS_LABELS[program.status] ?? program.status}
            </span>
          </div>
          <div className="flex items-center gap-space-sm">
            <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-teal-600" style={{ width: `${progressPct}%` }} />
            </div>
            <span className="text-ds-body-sm text-slate-600 tabular-nums">
              {program.completedTopics}/{program.totalTopics} chủ đề
            </span>
          </div>
          <div className="flex flex-wrap gap-space-md text-ds-label-sm text-slate-500">
            <span>Tạo ngày: {program.createdAt ? fmtServer(program.createdAt, 'date') : '—'}</span>
            {program.completedAt && <span>Hoàn thành: {fmtServer(program.completedAt, 'date')}</span>}
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 items-start gap-gutter lg:grid-cols-3">
        {/* Danh sách chủ đề */}
        <section className={`${CARD} flex flex-col gap-space-sm p-space-lg lg:col-span-1`}>
          <div className="flex items-center gap-space-sm border-b border-surface-container-high pb-space-sm">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <span className={`${ICON} text-[18px]`} aria-hidden="true">topic</span>
            </span>
            <h2 className="text-ds-headline-md text-slate-900">Chủ đề ({topics.length})</h2>
          </div>

          {topics.length === 0 ? (
            <span className={note}>Chương trình chưa có chủ đề nào.</span>
          ) : (
            <div className="flex flex-col gap-space-xs">
              {topics.map((topic) => {
                const active = topic.id === activeTopicId;
                return (
                  <button
                    key={topic.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => void selectTopic(topic.id)}
                    className={`flex min-h-11 cursor-pointer flex-col gap-1 rounded-lg border-0 p-space-md text-left transition-colors ${
                      active ? 'bg-primary text-on-primary' : `${SOFT} hover:bg-slate-200`
                    }`}
                  >
                    <span className="flex items-center justify-between gap-space-xs text-ds-label-md font-semibold">
                      <span className="truncate">{topic.topicOrder}. {topic.title}</span>
                      <span className={`shrink-0 tabular-nums ${active ? 'text-on-primary/80' : 'text-on-surface-variant'}`}>
                        {topic.completedQuestions}/{topic.totalQuestions}
                      </span>
                    </span>
                    {topic.skillTag && (
                      <span className={`inline-flex self-start rounded-full px-2.5 py-0.5 text-ds-label-sm ${active ? 'bg-on-primary/15 text-on-primary' : 'bg-slate-200 text-slate-900'}`}>
                        {topic.skillTag}
                      </span>
                    )}
                    {topic.description && (
                      <span className={`line-clamp-2 text-ds-body-sm ${active ? 'text-on-primary/80' : 'text-slate-600'}`}>
                        {topic.description}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Câu hỏi + trả lời */}
        <section className={`${CARD} flex flex-col gap-space-md p-space-lg lg:col-span-2`} aria-busy={loading}>
          <div className="flex items-center gap-space-sm border-b border-surface-container-high pb-space-sm">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-600/10 text-teal-700">
              <span className={`${ICON} text-[18px]`} aria-hidden="true">quiz</span>
            </span>
            <h2 className="text-ds-headline-md text-slate-900">Câu hỏi</h2>
          </div>

          {activeTopicId === null ? (
            <div className="flex flex-col items-center gap-space-md py-space-lg text-center">
              <span className={`${ICON} text-[32px] text-on-surface-variant`} aria-hidden="true">touch_app</span>
              <span className={note}>Chọn một mục trong danh sách Chủ đề để bắt đầu luyện tập.</span>
            </div>
          ) : loading && !questions ? (
            <div className="flex flex-col items-center gap-space-sm py-space-lg text-center" role="status" aria-live="polite">
              <span className={`${ICON} animate-spin text-[28px] text-primary`} aria-hidden="true">progress_activity</span>
              <span className={note}>Đang tải câu hỏi...</span>
            </div>
          ) : questions && questions.content.length === 0 ? (
            <span className={note}>Chủ đề này chưa có câu hỏi nào.</span>
          ) : (
            <>
              {questions?.content.map((q) => {
                const evaluation = evaluations[q.id];
                const questionError = answerErrors[q.id];
                return (
                  <div key={q.id} className="flex flex-col gap-space-sm rounded-xl border border-surface-container-high p-space-md">
                    <div className="flex flex-wrap items-center gap-space-xs">
                      <span className={`rounded-full px-2.5 py-0.5 text-ds-label-sm font-bold ${TYPE_CHIP[q.questionType] ?? 'bg-slate-200 text-slate-600'}`}>
                        {QUESTION_TYPE_LABELS[q.questionType] ?? q.questionType}
                      </span>
                      {q.skillTag && <span className="text-ds-label-sm text-slate-600">{q.skillTag}</span>}
                      {q.difficulty && <span className="text-ds-label-sm text-on-surface-variant">{DIFFICULTY_LABELS[q.difficulty] ?? q.difficulty}</span>}
                    </div>
                    <p className="m-0 text-ds-body-md leading-relaxed text-slate-900">{q.questionText}</p>

                    <div className="flex flex-wrap items-center justify-between gap-space-sm">
                      <span className={note}>{evaluation ? `Đã nhận xét · ${evaluation.score == null ? '—' : `${evaluation.score.toFixed(1)} điểm`}` : 'Mở khung trả lời để gửi và nhận nhận xét'}</span>
                      <button type="button" className={adminButton(evaluation ? 'soft' : 'primary', 'min-h-11')} onClick={() => setActiveQuestion(q)}>
                        <span className={`${ICON} text-[18px]`} aria-hidden="true">{evaluation ? 'visibility' : 'edit_note'}</span>
                        {evaluation ? 'Xem nhận xét' : 'Trả lời câu hỏi'}
                      </button>
                    </div>
                  </div>
                );
              })}
              {questions && (
                <Pagination
                  page={questions.number}
                  pageSize={questions.size}
                  total={questions.totalElements}
                  onPage={onPage}
                />
              )}
            </>
          )}
        </section>
      </div>

      {activeQuestion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 sm:p-6" onMouseDown={(event) => { if (event.target === event.currentTarget && submittingId === null) setActiveQuestion(null); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="answer-dialog-title" className="flex max-h-[min(90dvh,900px)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <header className="flex items-start justify-between gap-4 border-b border-surface-container-high px-5 py-4 sm:px-7">
              <div className="flex flex-col gap-1"><span className="text-ds-label-sm font-semibold text-primary">{QUESTION_TYPE_LABELS[activeQuestion.questionType] ?? activeQuestion.questionType}{activeQuestion.skillTag ? ` · ${activeQuestion.skillTag}` : ''}</span><h2 id="answer-dialog-title" className="m-0 text-ds-headline-md text-slate-900">Trả lời câu hỏi</h2></div>
              <button type="button" aria-label="Đóng hộp trả lời" disabled={submittingId !== null} onClick={() => setActiveQuestion(null)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50"><span className={ICON} aria-hidden="true">close</span></button>
            </header>
            <div className="flex flex-col gap-space-md overflow-y-auto px-5 py-5 sm:px-7">
              <p className="m-0 whitespace-pre-wrap text-ds-body-md leading-relaxed text-slate-900">{activeQuestion.questionText}</p>
              {answerErrors[activeQuestion.id] && <div role="alert" aria-live="assertive" className="rounded-lg bg-red-100 px-3 py-2 text-ds-body-sm text-red-700">{answerErrors[activeQuestion.id]}</div>}
              {activeQuestion.questionType === 'MCQ' && activeQuestion.options.length > 0 ? <div className="flex flex-col gap-space-xs" role="radiogroup" aria-label="Chọn đáp án">
                {activeQuestion.options.map((opt) => <label key={opt.key} className={`flex min-h-11 cursor-pointer items-center gap-space-sm rounded-lg border p-space-sm text-ds-body-md ${answers[activeQuestion.id] === opt.key ? 'border-primary bg-primary/5 text-slate-900' : 'border-surface-container-high text-slate-600'}`}><input type="radio" name={`question-${activeQuestion.id}`} value={opt.key} checked={answers[activeQuestion.id] === opt.key} onChange={() => setAnswers((prev) => ({ ...prev, [activeQuestion.id]: opt.key }))} className="h-4 w-4 accent-[#3525cd]" /><span><strong>{opt.key}.</strong> {opt.text}</span></label>)}
              </div> : <label className="flex flex-col gap-space-xs" htmlFor={`answer-${activeQuestion.id}`}><span className="text-ds-label-md font-semibold text-slate-900">Câu trả lời</span><textarea id={`answer-${activeQuestion.id}`} autoFocus className={`${adminInputClass} h-auto min-h-[160px] resize-y py-space-sm leading-relaxed`} value={answers[activeQuestion.id] ?? ''} onChange={(event) => setAnswers((prev) => ({ ...prev, [activeQuestion.id]: event.target.value }))} placeholder="Nhập câu trả lời của bạn..." /></label>}
              {evaluations[activeQuestion.id] && (() => { const evaluation = evaluations[activeQuestion.id]; return <div aria-live="polite" className="flex flex-col gap-space-sm rounded-xl border border-teal-200 bg-teal-50/70 p-space-md"><div className="flex flex-wrap items-center gap-space-sm"><span className="text-ds-headline-sm font-bold text-primary">Điểm: {evaluation.score == null ? '—' : evaluation.score.toFixed(1)}</span>{activeQuestion.questionType === 'MCQ' && evaluation.isCorrect != null && <span className={`rounded-full px-2.5 py-0.5 text-ds-label-sm font-bold ${evaluation.isCorrect ? 'bg-teal-100 text-teal-700' : 'bg-red-100 text-error'}`}>{evaluation.isCorrect ? 'Đúng' : 'Sai'}</span>}</div><RubricEvaluationDetails evaluation={evaluation} />{evaluation.feedback && <p className="m-0 whitespace-pre-wrap text-ds-body-md text-slate-900">{evaluation.feedback}</p>}{evaluation.modelAnswer && <div><strong className="text-ds-label-sm text-slate-700">Đáp án mẫu</strong><p className="m-0 whitespace-pre-wrap text-ds-body-sm text-slate-600">{evaluation.modelAnswer}</p></div>}{evaluation.explanation && <div><strong className="text-ds-label-sm text-slate-700">Giải thích</strong><p className="m-0 whitespace-pre-wrap text-ds-body-sm text-slate-600">{evaluation.explanation}</p></div>}{(evaluation.strengths ?? []).length > 0 && <div><strong className="text-ds-label-sm text-teal-700">Điểm mạnh</strong><ul className="m-0 list-disc pl-5 text-ds-body-sm text-slate-600">{evaluation.strengths.map((item, index) => <li key={index}>{item}</li>)}</ul></div>}{(evaluation.improvements ?? []).length > 0 && <div><strong className="text-ds-label-sm text-error">Cần cải thiện</strong><ul className="m-0 list-disc pl-5 text-ds-body-sm text-slate-600">{evaluation.improvements.map((item, index) => <li key={index}>{item}</li>)}</ul></div>}</div>; })()}
            </div>
            {!evaluations[activeQuestion.id] && <footer className="flex flex-wrap justify-end gap-space-sm border-t border-surface-container-high px-5 py-4 sm:px-7"><button type="button" className={adminButton('ghost', 'min-h-11')} disabled={submittingId !== null} onClick={() => setActiveQuestion(null)}>Để sau</button><button type="button" className={adminButton('primary', 'min-h-11')} disabled={!((answers[activeQuestion.id] ?? '').trim()) || submittingId !== null || loading} onClick={() => activeTopicId !== null && void handleSubmit(activeTopicId, activeQuestion)}><span className={`${ICON} text-[18px] ${submittingId === activeQuestion.id ? 'animate-spin' : ''}`} aria-hidden="true">{submittingId === activeQuestion.id ? 'progress_activity' : 'send'}</span>{submittingId === activeQuestion.id ? 'Đang chấm...' : 'Gửi câu trả lời'}</button></footer>}
          </section>
        </div>
      )}

      <section className={`${CARD} flex flex-col gap-space-md p-space-lg`}>
        <div className="flex items-center justify-between gap-space-sm border-b border-surface-container-high pb-space-sm">
          <h2 className="text-ds-headline-md text-slate-900">Tổng quan tiến độ</h2>
          {summary?.stats?.avgScore != null && <span className="text-ds-headline-sm font-bold text-primary">{summary.stats.avgScore.toFixed(1)}</span>}
        </div>
        {summary?.stats ? <div className="grid grid-cols-2 gap-space-sm md:grid-cols-4">
          <div className={`${SOFT} rounded-lg p-space-sm`}><span className={note}>Tổng câu hỏi</span><strong className="block text-ds-headline-sm text-slate-900">{summary.stats.totalQuestions ?? 0}</strong></div>
          <div className={`${SOFT} rounded-lg p-space-sm`}><span className={note}>Đã trả lời</span><strong className="block text-ds-headline-sm text-slate-900">{summary.stats.answered ?? 0}</strong></div>
          <div className={`${SOFT} rounded-lg p-space-sm`}><span className={note}>Điểm trung bình</span><strong className="block text-ds-headline-sm text-slate-900">{summary.stats.avgScore == null ? '—' : summary.stats.avgScore.toFixed(1)}</strong></div>
          <div className={`${SOFT} rounded-lg p-space-sm`}><span className={note}>Mức độ</span><strong className="block text-ds-headline-sm text-slate-900">{summary.aiSummary?.level ?? '—'}</strong></div>
        </div> : <span className={note}>Chưa có đủ dữ liệu để tạo tổng quan.</span>}
        {summary?.aiSummary && <div className="grid grid-cols-1 gap-space-md md:grid-cols-3">
          <div><span className="text-ds-label-sm font-semibold uppercase text-teal-700">Điểm mạnh</span><ul className="m-0 list-disc pl-5 text-ds-body-sm text-slate-600">{summary.aiSummary.strengths.map((x) => <li key={x}>{x}</li>)}</ul></div>
          <div><span className="text-ds-label-sm font-semibold uppercase text-error">Khoảng trống</span><ul className="m-0 list-disc pl-5 text-ds-body-sm text-slate-600">{summary.aiSummary.gaps.map((x) => <li key={x}>{x}</li>)}</ul></div>
          <div><span className="text-ds-label-sm font-semibold uppercase text-slate-600">Bước tiếp theo</span><ul className="m-0 list-disc pl-5 text-ds-body-sm text-slate-600">{summary.aiSummary.nextSteps.map((x) => <li key={`${x.skillName}-${x.subtopicKey}`}>{x.skillName}: {x.reason ?? 'Tiếp tục luyện tập'}</li>)}</ul></div>
        </div>}
        {summary?.stats && (summary.stats.bySkill.length > 0 || summary.stats.byArchetype.length > 0) && <div className="grid grid-cols-1 gap-space-md md:grid-cols-2">
          <div><span className="text-ds-label-sm font-semibold uppercase text-slate-600">Theo kỹ năng</span><div className="mt-1 flex flex-col gap-1">{summary.stats.bySkill.map((item) => <div key={item.skillName} className="flex justify-between gap-2 text-ds-body-sm text-slate-600"><span>{item.skillName}</span><span>{item.avgScore == null ? '—' : item.avgScore.toFixed(1)} · {item.answered ?? 0} câu</span></div>)}</div></div>
          <div><span className="text-ds-label-sm font-semibold uppercase text-slate-600">Theo dạng câu hỏi</span><div className="mt-1 flex flex-col gap-1">{summary.stats.byArchetype.map((item) => <div key={item.archetype} className="flex justify-between gap-2 text-ds-body-sm text-slate-600"><span>{item.archetype}</span><span>{item.avgScore == null ? '—' : item.avgScore.toFixed(1)} · {item.answered ?? 0} câu</span></div>)}</div></div>
        </div>}
      </section>

      <section className={`${CARD} flex flex-col gap-space-md p-space-lg`}>
        <div className="flex items-center justify-between gap-space-sm border-b border-surface-container-high pb-space-sm">
          <h2 className="text-ds-headline-md text-slate-900">Lịch sử trả lời</h2>
          <span className={note}>{studyLog.reduce((sum, topic) => sum + topic.questions.length, 0)} câu</span>
        </div>
        {studyLog.length === 0 ? <span className={note}>Chưa có câu trả lời nào trong chương trình.</span> : studyLog.map((topic) => <div key={topic.topicId} className="flex flex-col gap-space-xs">
          <div className="flex flex-wrap items-center gap-space-xs"><strong className="text-ds-body-md text-slate-900">{topic.title}</strong>{topic.skillName && <span className="text-ds-label-sm text-slate-500">{topic.skillName}</span>}</div>
          {topic.questions.map((item) => <div key={item.questionId} className="rounded-lg border border-surface-container-high p-space-sm">
            <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-ds-body-sm text-slate-900">{item.questionText}</span><span className="font-semibold text-primary">{item.score == null ? '—' : item.score.toFixed(1)}</span></div>
            <RubricEvaluationDetails evaluation={item} />
            <span className="text-ds-label-sm text-slate-500">{item.attemptCount ?? 0} lần thử{item.archetype ? ` · ${ARCHETYPE_LABELS[item.archetype]}` : ''}</span>
          </div>)}
        </div>)}
      </section>
    </div>
  );
};

export default StudyProgramDetailPage;
