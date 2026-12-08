/**
 * Màn "Lộ trình ôn tập" cho ứng viên (route /study, shell CandidateLayout).
 *
 * Nối thật API Study Program: POST /study/generate (cần đã có CV, BE 400 nếu chưa),
 * GET /study/programs (danh sách chương trình của user). Chi tiết chương trình + chủ đề +
 * câu hỏi nằm ở StudyProgramDetailPage (/study/:id).
 */
import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useStudyController } from '../../controllers/useStudyController';
import { useAuth } from '../../context/AuthContext';
import {
  DIFFICULTY_LABELS,
  DifficultyLevel,
  PROGRAM_STATUS_LABELS,
  PROGRAM_TYPE_LABELS,
  ProgramType,
  SkillOptionResponse,
  SkillSelection,
  StudyQuestionSetResponse,
} from '../../models/Study.model';
import { adminButton, adminInputClass, fmtServer, Pagination } from '../components/adminKit';
import { CARD, CandidatePageHeader, ICON, SOFT } from '../components/candidateKit';

const label2 = 'text-ds-label-md text-slate-900';
const note = 'text-ds-body-sm text-slate-400';
const SKILL_LIMIT = 1;
const DIFFICULTIES: DifficultyLevel[] = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'MIXED'];
const sameSkill = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

const STATUS_TONE: Record<string, string> = {
  ACTIVE: 'bg-teal-100/40 text-teal-600',
  COMPLETED: 'bg-indigo-600 text-on-primary',
  ARCHIVED: 'bg-slate-200 text-slate-600',
};

const StudyProgramsPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const {
    programs, skillOptions, subtopics, questionSets, history, loading, error, successMsg,
    generateProgram, fetchPrograms, fetchSkillOptions, fetchSubtopics, fetchQuestionSets, createQuestionSet, fetchHistory, clearMessages,
  } =
    useStudyController();

  const [programType, setProgramType] = useState<ProgramType>('STUDY');
  const [targetPosition, setTargetPosition] = useState('');
  const [questionsPerTopic, setQuestionsPerTopic] = useState('10');
  const [gapSkills, setGapSkills] = useState('');
  const [selectedSkills, setSelectedSkills] = useState<SkillSelection[]>([]);
  const [manualSkill, setManualSkill] = useState('');
  const [manualDifficulty, setManualDifficulty] = useState<DifficultyLevel>('INTERMEDIATE');
  const [formError, setFormError] = useState('');
  const [selectedSetId, setSelectedSetId] = useState<number | undefined>();
  const [showCreateSet, setShowCreateSet] = useState(false);
  const [setTargetSize, setSetTargetSize] = useState('10');
  const [setSubtopicKey, setSetSubtopicKey] = useState('');
  const [setFocus, setSetFocus] = useState('');
  const [historyPage, setHistoryPage] = useState(0);
  const [questionSetsLoading, setQuestionSetsLoading] = useState(false);

  useEffect(() => {
    if (user?.role === 'ROLE_USER') {
      void fetchPrograms();
      void fetchSkillOptions();
      void fetchHistory(historyPage, 10);
    }
  }, [fetchHistory, fetchPrograms, fetchSkillOptions, historyPage, user]);

  const selectedSkill = selectedSkills[0];
  const selectedSkillName = selectedSkill?.skillName;
  const selectedSkillDifficulty = selectedSkill?.difficulty;
  const selectedSkillSetId = selectedSkill?.setId;
  useEffect(() => {
    setSelectedSetId(selectedSkillSetId);
    if (selectedSkillName && selectedSkillDifficulty) {
      setQuestionSetsLoading(true);
      void Promise.all([
        fetchSubtopics(selectedSkillName),
        fetchQuestionSets({ skillName: selectedSkillName, difficulty: selectedSkillDifficulty, type: 'ESSAY' }),
      ]).finally(() => setQuestionSetsLoading(false));
    } else {
      setQuestionSetsLoading(false);
    }
  }, [fetchQuestionSets, fetchSubtopics, selectedSkillDifficulty, selectedSkillName, selectedSkillSetId]);

  const toggleSkill = (skill: SkillOptionResponse) => {
    setFormError('');
    setSelectedSkills((current) => {
      if (current.some((s) => sameSkill(s.skillName, skill.skillName))) {
        setSelectedSetId(undefined);
        return current.filter((s) => !sameSkill(s.skillName, skill.skillName));
      }
      if (current.length >= SKILL_LIMIT) {
        setFormError('Mỗi lần chỉ được chọn một chủ đề.');
        return current;
      }
      setSelectedSetId(undefined);
      return [...current, { skillName: skill.skillName, difficulty: skill.suggestedDifficulty ?? 'INTERMEDIATE' }];
    });
  };

  const addManualSkill = () => {
    const name = manualSkill.trim();
    if (!name) return;
    if (selectedSkills.some((s) => sameSkill(s.skillName, name))) {
      setFormError('Chủ đề này đã có trong danh sách.');
      return;
    }
    if (selectedSkills.length >= SKILL_LIMIT) {
      setFormError('Mỗi lần chỉ được chọn một chủ đề.');
      return;
    }
    setSelectedSkills((current) => [...current, { skillName: name, difficulty: manualDifficulty }]);
    setSelectedSetId(undefined);
    setManualSkill('');
    setFormError('');
  };

  const changeDifficulty = (skillName: string, difficulty: DifficultyLevel) => {
    setSelectedSetId(undefined);
    setSelectedSkills((current) => current.map((skill) =>
      sameSkill(skill.skillName, skillName) ? { ...skill, difficulty, setId: undefined } : skill));
  };

  const chooseQuestionSet = (set: StudyQuestionSetResponse | undefined) => {
    setSelectedSetId(set?.setId);
    setSelectedSkills((current) => current.map((skill) => ({ ...skill, setId: set?.setId })));
  };

  const handleCreateQuestionSet = async () => {
    if (!selectedSkill) return;
    const created = await createQuestionSet({
      skillName: selectedSkill.skillName,
      difficulty: selectedSkill.difficulty,
      questionType: 'ESSAY',
      targetSize: Math.max(5, Math.min(20, Number(setTargetSize) || 10)),
      subtopicKey: setSubtopicKey.trim() || undefined,
      focus: setFocus.trim() || undefined,
    });
    if (created) {
      chooseQuestionSet(created);
      setShowCreateSet(false);
      setSetSubtopicKey('');
      setSetFocus('');
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const count = Math.max(1, Math.min(50, Number(questionsPerTopic) || 10));
    clearMessages();
    if (selectedSkills.length === 0) {
      setFormError('Vui lòng chọn một chủ đề trước khi tạo chương trình.');
      return;
    }
    setFormError('');
    const created = await generateProgram({
      programType,
      targetPosition: targetPosition.trim() || undefined,
      questionsPerTopic: count,
      skills: selectedSkills,
      gapSkills: gapSkills.split(',').map((item) => item.trim()).filter(Boolean),
    });
    if (created) navigate(`/study/${created.id}`);
  };

  if (!user || user.role !== 'ROLE_USER') {
    return (
      <div className={`${CARD} p-space-lg text-ds-body-md text-slate-600`}>
        Vui lòng đăng nhập bằng tài khoản ứng viên.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-space-xl">
      <CandidatePageHeader
        crumbs={[{ label: 'Trang chủ', to: '/dashboard' }, { label: 'Lộ trình ôn tập' }]}
        title="Lộ trình ôn tập"
        subtitle="Tạo chương trình ôn tập kiến thức hoặc luyện phỏng vấn dựa trên CV — hệ thống chia chủ đề theo lỗ hổng kỹ năng và chấm từng câu trả lời."
        actions={
          <Link to="/cv-analyzer" className={adminButton('ghost', 'h-10 no-underline')}>
            <span className={`${ICON} text-[18px] text-primary`} aria-hidden="true">document_scanner</span>
            Phân tích CV
          </Link>
        }
      />

      {successMsg && (
        <p role="status" className="m-0 flex items-center gap-2 rounded-lg bg-teal-100/50 px-4 py-3 text-ds-body-md text-teal-700">
          <span className={`${ICON} text-[18px]`} aria-hidden="true">check_circle</span>
          {successMsg}
        </p>
      )}
      {error && (
        <p role="alert" className="m-0 flex items-center gap-2 rounded-lg bg-red-100 px-4 py-3 text-ds-body-md text-red-700">
          <span className={`${ICON} text-[18px]`} aria-hidden="true">error</span>
          {error}
        </p>
      )}

      <section className={`${CARD} flex flex-col gap-space-lg p-space-lg`}>
        <div className="flex flex-wrap items-center justify-between gap-space-sm border-b border-surface-container-high pb-space-sm">
          <div className="flex items-center gap-space-sm">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <span className={`${ICON} text-[18px]`} aria-hidden="true">auto_stories</span>
            </span>
            <h2 className="text-ds-headline-md text-slate-900">Tạo chương trình mới</h2>
          </div>
        </div>

        <form onSubmit={handleGenerate} className="flex flex-col gap-space-lg" aria-describedby={formError ? 'study-program-form-error' : undefined}>
          <div className="flex flex-col gap-space-xs md:col-span-2">
            <label className={label2} htmlFor="program-type">Loại chương trình</label>
            <select
              id="program-type"
              className={adminInputClass}
              value={programType}
              onChange={(e) => setProgramType(e.target.value as ProgramType)}
            >
              <option value="STUDY">{PROGRAM_TYPE_LABELS.STUDY}</option>
              <option value="INTERVIEW_PREP">{PROGRAM_TYPE_LABELS.INTERVIEW_PREP}</option>
            </select>
            <span className={note}>Chương trình dựa trên CV đã phân tích; chưa có CV thì hệ thống sẽ báo lỗi.</span>
          </div>
          <div className="flex flex-col gap-space-xs">
            <label className={label2} htmlFor="target-position">Vị trí mục tiêu (tùy chọn)</label>
            <input
              id="target-position"
              className={adminInputClass}
              value={targetPosition}
              onChange={(e) => setTargetPosition(e.target.value)}
              placeholder="VD: Backend Developer"
            />
          </div>
          <div className="flex flex-col gap-space-xs">
            <label className={label2} htmlFor="questions-count">Số câu mỗi chủ đề</label>
            <input
              id="questions-count"
              className={adminInputClass}
              type="number"
              min={1}
              max={50}
              value={questionsPerTopic}
              onChange={(e) => setQuestionsPerTopic(e.target.value)}
            />
            <span className={note}>Từ 1 đến 50, mặc định 10.</span>
          </div>
          <div className="flex flex-col gap-space-xs md:col-span-2">
            <label className={label2} htmlFor="gap-skills">Gap skill cần ưu tiên (tùy chọn)</label>
            <input
              id="gap-skills"
              className={adminInputClass}
              value={gapSkills}
              onChange={(e) => setGapSkills(e.target.value)}
              placeholder="VD: Docker networking, authentication, caching"
            />
            <span className={note}>Nhập nhiều gap bằng dấu phẩy. Hệ thống sẽ truyền các gap này vào focus khi AI sinh bộ câu hỏi mới.</span>
          </div>
          <div className="flex flex-col gap-space-sm border-t border-surface-container-high pt-space-md">
            <div className="flex flex-wrap items-baseline justify-between gap-space-sm">
              <label className={label2}>Chủ đề muốn luyện ({selectedSkills.length}/{SKILL_LIMIT})</label>
              <span className={note}>Chọn một chủ đề từ CV hoặc thêm thủ công, sau đó chọn độ khó.</span>
            </div>
            <div className="flex flex-wrap gap-space-xs">
              {skillOptions.map((skill) => {
                const selected = selectedSkills.find((s) => sameSkill(s.skillName, skill.skillName));
                return (
                  <button key={skill.skillKey} type="button" onClick={() => toggleSkill(skill)}
                    className={`min-h-11 cursor-pointer rounded-full border px-3 py-2 text-ds-label-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${selected ? 'border-primary bg-primary/10 text-primary' : 'border-surface-container-high text-slate-600 hover:bg-slate-100'}`}>
                    {selected ? '✓ ' : '+ '}{skill.skillName}{skill.recommended && !selected ? ' · Gợi ý' : ''}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-end gap-space-sm">
              <input aria-label="Chủ đề nhập thủ công" className={`${adminInputClass} min-w-[200px] flex-1`} value={manualSkill}
                onChange={(e) => setManualSkill(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addManualSkill(); } }} placeholder="VD: Docker" />
              <select aria-label="Độ khó chủ đề nhập thủ công" className={`${adminInputClass} max-w-[170px]`} value={manualDifficulty}
                onChange={(e) => setManualDifficulty(e.target.value as DifficultyLevel)}>
                {DIFFICULTIES.map((level) => <option key={level} value={level}>{DIFFICULTY_LABELS[level]}</option>)}
              </select>
              <button type="button" className={adminButton('soft', 'h-10')} onClick={addManualSkill} disabled={!manualSkill.trim()}>Thêm chủ đề</button>
            </div>
            {selectedSkills.length > 0 && <div className="flex flex-wrap gap-space-xs">
              {selectedSkills.map((skill) => <span key={skill.skillName} className="flex items-center gap-1 rounded-full bg-slate-200 px-2.5 py-0.5 text-ds-label-sm text-slate-900">
                {skill.skillName}
                <select aria-label={`Độ khó cho ${skill.skillName}`} className="rounded border-0 bg-transparent p-0 text-ds-label-sm" value={skill.difficulty}
                  onChange={(e) => changeDifficulty(skill.skillName, e.target.value as DifficultyLevel)}>
                  {DIFFICULTIES.map((level) => <option key={level} value={level}>{DIFFICULTY_LABELS[level]}</option>)}
                </select>
              </span>)}
            </div>}
            {selectedSkill && (
              <div className="flex flex-col gap-space-sm rounded-lg border border-primary/20 bg-primary/5 p-space-md">
                <div className="flex flex-wrap items-center justify-between gap-space-xs">
                  <div>
                    <p className="m-0 text-ds-label-md font-semibold text-slate-900">Bộ câu hỏi</p>
                    <p className="m-0 text-ds-body-sm text-slate-500">Có thể chọn bộ có sẵn hoặc để hệ thống tự chọn theo rotation.</p>
                  </div>
                  <button type="button" className={adminButton('soft', 'h-9')} onClick={() => setShowCreateSet((value) => !value)}>
                    <span className={`${ICON} text-[17px]`} aria-hidden="true">add</span>{showCreateSet ? 'Đóng form' : 'Tạo bộ mới'}
                  </button>
                </div>
                <div className="flex flex-col gap-space-xs">
                  <label className={label2} htmlFor="question-set">Bộ muốn luyện (tùy chọn)</label>
                  <select id="question-set" className={adminInputClass} value={selectedSetId ?? ''} onChange={(e) => chooseQuestionSet(e.target.value ? questionSets.find((item) => item.setId === Number(e.target.value)) : undefined)}>
                    <option value="">Để hệ thống tự chọn</option>
                    {questionSets.map((set) => <option key={set.setId} value={set.setId}>{set.setName} · {set.topic || set.theme || 'Chưa có chủ đề'} · {set.subtopicName || 'Chưa có subtopic'} · {set.remainingQuestions}/{set.totalQuestions} câu còn lại · {set.status}</option>)}
                  </select>
                  {questionSetsLoading ? <span className={note} role="status" aria-live="polite">Đang tải các bộ phù hợp...</span> : questionSets.length === 0 && <span className={note}>Chưa có bộ phù hợp. Bạn có thể tạo bộ mới bằng AI.</span>}
                </div>
                {showCreateSet && (
                  <div className="grid grid-cols-1 gap-space-sm rounded-lg bg-white p-space-sm md:grid-cols-2">
                    <div className="flex flex-col gap-space-xs">
                      <label className={label2} htmlFor="set-target-size">Số câu trong bộ</label>
                      <input id="set-target-size" className={adminInputClass} type="number" min={5} max={20} value={setTargetSize} onChange={(e) => setSetTargetSize(e.target.value)} />
                    </div>
                    <div className="flex flex-col gap-space-xs">
                      <label className={label2} htmlFor="set-subtopic">Subtopic (tùy chọn)</label>
                      <select id="set-subtopic" className={adminInputClass} value={setSubtopicKey} onChange={(e) => setSetSubtopicKey(e.target.value)}>
                        <option value="">Để AI tự chọn subtopic</option>
                        {subtopics.map((subtopic) => <option key={subtopic.id} value={subtopic.subtopicKey}>{subtopic.subtopicName} · {subtopic.setCount} bộ</option>)}
                      </select>
                    </div>
                    <div className="flex flex-col gap-space-xs md:col-span-2">
                      <label className={label2} htmlFor="set-focus">Nội dung muốn tập trung (tùy chọn)</label>
                      <input id="set-focus" className={adminInputClass} value={setFocus} onChange={(e) => setSetFocus(e.target.value)} placeholder="VD: Bean lifecycle và constructor injection" />
                    </div>
                    <div className="md:col-span-2">
                      <button type="button" className={adminButton('primary', 'h-10')} onClick={() => void handleCreateQuestionSet()} disabled={loading}>
                      <span className={`${ICON} text-[17px]`} aria-hidden="true">{loading ? 'progress_activity' : 'auto_awesome'}</span>{loading ? 'Đang tạo bộ...' : 'Tạo bộ bằng AI'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
            {formError && <p id="study-program-form-error" role="alert" aria-live="assertive" className="m-0 rounded-lg bg-red-100 px-4 py-3 text-ds-body-md text-red-700">{formError}</p>}
          </div>
          <div>
            <button type="submit" className={adminButton('primary', 'h-10')} disabled={loading}>
              <span className={`${ICON} text-[18px]`} aria-hidden="true">{loading ? 'progress_activity' : 'add'}</span>
              {loading ? 'Đang tạo...' : 'Tạo chương trình'}
            </button>
          </div>
        </form>
      </section>

      <section className={`${CARD} flex flex-col gap-space-md p-space-lg`}>
        <div className="flex items-center justify-between gap-space-sm border-b border-surface-container-high pb-space-sm">
          <h2 className="text-ds-headline-md text-slate-900">Lịch sử ôn tập</h2>
          <span className={note}>{history?.totalElements ?? 0} chương trình</span>
        </div>
        {!history || history.content.length === 0 ? <span className={note}>Chưa có lịch sử ôn tập.</span> : (
          <div className="flex flex-col gap-space-xs">
            {history.content.map((item) => <Link key={item.id} to={`/study/${item.id}`} className={`${SOFT} flex flex-wrap items-center justify-between gap-space-sm rounded-lg p-space-sm no-underline`}>
              <span className="font-semibold text-slate-900">{item.title}</span>
              <span className="text-ds-body-sm text-slate-600">{item.answered ?? 0}/{item.totalQuestions ?? 0} câu · Điểm TB: {item.avgScore == null ? '—' : item.avgScore.toFixed(1)}</span>
            </Link>)}
          </div>
        )}
        {history && <Pagination page={history.number} pageSize={history.size} total={history.totalElements} onPage={setHistoryPage} />}
      </section>

      <section className={`${CARD} flex flex-col gap-space-md p-space-lg`}>
        <div className="flex flex-wrap items-center justify-between gap-space-sm border-b border-surface-container-high pb-space-sm">
          <div className="flex items-center gap-space-sm">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-600/10 text-teal-600">
              <span className={`${ICON} text-[18px]`}>list_alt</span>
            </span>
            <h2 className="text-ds-headline-md text-slate-900">Chương trình của bạn</h2>
          </div>
          <span className="rounded-full bg-slate-200 px-2.5 py-1 text-ds-label-sm font-semibold text-slate-900 tabular-nums">
            {programs.length} chương trình
          </span>
        </div>

        {programs.length === 0 ? (
          <div className="flex flex-col items-center gap-space-md py-space-lg text-center">
            <span className={`${ICON} text-[32px] text-slate-400`}>menu_book</span>
            <div className="flex flex-col gap-1">
              <span className="text-ds-headline-sm font-semibold text-slate-900">Chưa có chương trình nào</span>
              <span className={note}>
                Phân tích CV trước rồi quay lại tạo chương trình ôn tập.
              </span>
            </div>
            <Link to="/cv-analyzer" className={adminButton('soft', 'h-9 no-underline')}>
              <span className={`${ICON} text-[18px] text-primary`}>document_scanner</span>
              Đi phân tích CV
            </Link>
          </div>
        ) : (
          <div className="flex flex-col gap-space-sm">
            {programs.map((p) => {
              const done = Math.max(0, Math.min(100, p.totalTopics > 0 ? Math.round((p.completedTopics / p.totalTopics) * 100) : 0));
              return (
                <Link
                  key={p.id}
                  to={`/study/${p.id}`}
                  className={`${SOFT} flex flex-col gap-space-sm rounded-xl p-space-md no-underline transition-colors hover:bg-slate-200`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-space-xs">
                    <span className="min-w-0 flex-1 truncate text-ds-headline-sm font-semibold text-slate-900">{p.title}</span>
                    <span className={`rounded-full px-2.5 py-0.5 text-ds-label-sm font-bold ${STATUS_TONE[p.status] ?? STATUS_TONE.ACTIVE}`}>
                      {PROGRAM_STATUS_LABELS[p.status] ?? p.status}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-space-xs text-ds-label-md text-slate-600">
                    <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-ds-label-sm text-slate-900">
                      {PROGRAM_TYPE_LABELS[p.programType] ?? p.programType}
                    </span>
                    {p.targetPosition && <span>Vị trí: {p.targetPosition}</span>}
                    {p.difficultyLevel && <span>Độ khó: {DIFFICULTY_LABELS[p.difficultyLevel] ?? p.difficultyLevel}</span>}
                    <span className="ml-auto">{fmtServer(p.createdAt, 'date')}</span>
                  </div>
                  {p.description && <p className="m-0 line-clamp-2 text-ds-body-sm text-slate-600">{p.description}</p>}
                  <div className="flex items-center gap-space-sm">
                    <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-teal-600" style={{ width: `${done}%` }} />
                    </div>
                    <span className="text-ds-body-sm text-slate-600 tabular-nums">
                      {p.completedTopics}/{p.totalTopics} chủ đề
                    </span>
                  </div>
                  {p.completedAt && <span className="text-ds-label-sm text-slate-500">Hoàn thành: {fmtServer(p.completedAt, 'date')}</span>}
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

export default StudyProgramsPage;
