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
  const [answerError, setAnswerError] = useState('');

  useEffect(() => {
    if (user?.role === 'ROLE_USER' && Number.isFinite(programId)) {
      resetStudy();
      setActiveTopicId(null);
      setAnswers({});
      setEvaluations({});
      void fetchProgram(programId);
      void fetchTopics(programId);
      void fetchSummary(programId);
      void fetchStudyLog(programId);
    }
  }, [fetchProgram, fetchStudyLog, fetchSummary, fetchTopics, programId, resetStudy, user]);

  const loadQuestions = useCallback(async (topicId: number, nextPage: number) => {
    setAnswerError('');
    await fetchQuestions(topicId, nextPage, PAGE_SIZE);
  }, [fetchQuestions]);

  const selectTopic = (topicId: number) => {
    setActiveTopicId(topicId);
    setAnswers({});
    setEvaluations({});
    void loadQuestions(topicId, 0);
  };

  const onPage = (nextPage: number) => {
    if (activeTopicId !== null) void loadQuestions(activeTopicId, nextPage);
  };

  const handleSubmit = async (topicId: number, question: QuestionResponse) => {
    const answer = (answers[question.id] ?? '').trim();
    if (!answer || submittingId !== null) return;
    setSubmittingId(question.id);
    setAnswerError('');
    const result = await submitAnswer(topicId, question.id, answer);
    setSubmittingId(null);
    if (result) {
      setEvaluations((prev) => ({ ...prev, [question.id]: result }));
    } else {
      setAnswerError('Không đánh giá được câu trả lời — thử lại sau.');
    }
  };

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
                    onClick={() => selectTopic(topic.id)}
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
              {answerError && (
                <p role="alert" aria-live="assertive" className="m-0 flex items-center gap-2 rounded-lg bg-red-100 px-4 py-3 text-ds-body-md text-red-700">
                  <span className={`${ICON} text-[18px]`} aria-hidden="true">error</span>
                  {answerError}
                </p>
              )}
              {questions?.content.map((q) => {
                const evaluation = evaluations[q.id];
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

                    {q.questionType === 'MCQ' && q.options.length > 0 ? (
                      <div className="flex flex-col gap-space-xs" role="radiogroup" aria-label={`Đáp án câu ${q.id}`}>
                        {q.options.map((opt) => (
                          <label
                            key={opt.key}
                            className={`flex min-h-11 cursor-pointer items-center gap-space-sm rounded-lg border p-space-sm text-ds-body-md ${
                              answers[q.id] === opt.key
                                ? 'border-primary bg-primary/5 text-slate-900'
                                : 'border-surface-container-high text-slate-600'
                            }`}
                          >
                            <input
                              type="radio"
                              name={`question-${q.id}`}
                              value={opt.key}
                              checked={answers[q.id] === opt.key}
                              onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: opt.key }))}
                              className="h-4 w-4 accent-[#3525cd]"
                            />
                            <span>
                              <span className="font-semibold">{opt.key}.</span> {opt.text}
                            </span>
                          </label>
                        ))}
                      </div>
                    ) : (
                      <label className="flex flex-col gap-space-xs" htmlFor={`answer-${q.id}`}>
                        <span className="text-ds-label-md font-semibold text-slate-900">Câu trả lời</span>
                        <textarea
                          id={`answer-${q.id}`}
                          className={`${adminInputClass} h-auto min-h-[96px] resize-y py-space-sm leading-relaxed`}
                          value={answers[q.id] ?? ''}
                          onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                          placeholder="Nhập câu trả lời của bạn..."
                        />
                      </label>
                    )}

                    {!evaluation && (
                      <button
                        type="button"
                        className={adminButton('primary', 'h-11 self-start')}
                        disabled={!((answers[q.id] ?? '').trim()) || submittingId !== null || loading}
                        onClick={() => void handleSubmit(activeTopicId as number, q)}
                      >
                        <span className={`${ICON} text-[18px]`} aria-hidden="true">
                          {submittingId === q.id ? 'progress_activity' : 'send'}
                        </span>
                        {submittingId === q.id ? 'Đang chấm...' : 'Nộp câu trả lời'}
                      </button>
                    )}

                    {evaluation && (
                      <div className="flex flex-col gap-space-sm rounded-lg bg-slate-50 p-space-md">
                        <div className="flex flex-wrap items-center gap-space-sm">
                          <span className="text-ds-headline-sm font-bold text-primary tabular-nums">Điểm: {evaluation.score == null ? '—' : evaluation.score.toFixed(1)}</span>
                          {evaluation.isCorrect != null && (
                            <span className={`rounded-full px-2.5 py-0.5 text-ds-label-sm font-bold ${
                              evaluation.isCorrect ? 'bg-teal-100/40 text-teal-700' : 'bg-red-100/50 text-error'
                            }`}>
                              {evaluation.isCorrect ? 'Đúng' : 'Sai'}
                            </span>
                          )}
                        </div>
                        {(evaluation.criteria ?? []).length > 0 && <div className="flex flex-col gap-1">
                          <span className="text-ds-label-sm font-semibold uppercase tracking-wider text-slate-600">Điểm theo tiêu chí</span>
                          {(evaluation.criteria ?? []).map((criterion, index) => <div key={`${criterion.name}-${index}`} className="flex flex-wrap items-baseline gap-2 text-ds-body-sm">
                            <span className="font-semibold text-slate-900">{criterion.name}</span>
                            {criterion.score != null && <span className="font-semibold text-primary">{criterion.score.toFixed(1)}{criterion.maxScore != null ? `/${criterion.maxScore.toFixed(1)}` : ''}</span>}
                            {criterion.comment && <span className="basis-full text-slate-600">{criterion.comment}</span>}
                          </div>)}
                        </div>}
                        {evaluation.feedback && <span className="text-ds-body-md text-slate-900">{evaluation.feedback}</span>}
                        {evaluation.modelAnswer && (
                          <div className="flex flex-col gap-1">
                            <span className="text-ds-label-sm font-semibold uppercase tracking-wider text-slate-600">Đáp án mẫu</span>
                            <span className="whitespace-pre-wrap text-ds-body-sm leading-relaxed text-slate-600">{evaluation.modelAnswer}</span>
                          </div>
                        )}
                        {evaluation.explanation && (
                          <div className="flex flex-col gap-1">
                            <span className="text-ds-label-sm font-semibold uppercase tracking-wider text-slate-600">Giải thích</span>
                            <span className="whitespace-pre-wrap text-ds-body-sm leading-relaxed text-slate-600">{evaluation.explanation}</span>
                          </div>
                        )}
                        {(evaluation.strengths ?? []).length > 0 && (
                          <div className="flex flex-col gap-1">
                            <span className="text-ds-label-sm font-semibold uppercase tracking-wider text-teal-700">Điểm mạnh</span>
                            <ul className="m-0 list-disc pl-5 text-ds-body-sm text-slate-600">
                            {(evaluation.strengths ?? []).map((s, i) => (
                                <li key={i} className="mb-0.5">{s}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {(evaluation.improvements ?? []).length > 0 && (
                          <div className="flex flex-col gap-1">
                            <span className="text-ds-label-sm font-semibold uppercase tracking-wider text-error">Cần cải thiện</span>
                            <ul className="m-0 list-disc pl-5 text-ds-body-sm text-slate-600">
                            {(evaluation.improvements ?? []).map((s, i) => (
                                <li key={i} className="mb-0.5">{s}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}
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
            <span className="text-ds-label-sm text-slate-500">{item.attemptCount ?? 0} lần thử{item.archetype ? ` · ${ARCHETYPE_LABELS[item.archetype]}` : ''}</span>
          </div>)}
        </div>)}
      </section>
    </div>
  );
};

export default StudyProgramDetailPage;
