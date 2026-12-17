import React, { useCallback, useEffect, useState } from 'react';
import AdminService from '../../services/admin.service';
import {
  AdminQuestionSetResponse,
  DifficultyLevel,
  QuestionArchetype,
  QuestionReviewStatus,
  QuestionSetScope,
  QuestionType,
  SubtopicSuggestionResponse,
  SubtopicCoverageResponse,
} from '../../models/Study.model';
import {
  AdminCard, AdminPageHeader, ErrorBlock, ICON, LoadingBlock, Pill,
  adminButton, adminInputClass, fmtServer,
} from '../components/adminKit';

const LEVELS: DifficultyLevel[] = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'MIXED'];
const TYPES: QuestionType[] = ['ESSAY', 'MCQ'];
const ARCHETYPES: Array<{ value: QuestionArchetype; label: string }> = [
  { value: 'DEFINITION', label: 'Lý thuyết / định nghĩa' },
  { value: 'APPLICATION', label: 'Ứng dụng' },
  { value: 'DEBUGGING', label: 'Debugging' },
  { value: 'COMPARISON', label: 'So sánh' },
  { value: 'TRADE_OFF', label: 'Trade-off' },
  { value: 'SCENARIO', label: 'Tình huống' },
];

const AdminStudyContentPage: React.FC = () => {
  const [skillKey, setSkillKey] = useState('');
  const [appliedSkillKey, setAppliedSkillKey] = useState('');
  const [sets, setSets] = useState<AdminQuestionSetResponse[]>([]);
  const [selected, setSelected] = useState<AdminQuestionSetResponse | null>(null);
  const [generatedSets, setGeneratedSets] = useState<AdminQuestionSetResponse[]>([]);
  const [setDraft, setSetDraft] = useState({ setName: '', theme: '' });
  const [questionDrafts, setQuestionDrafts] = useState<Record<number, { questionText: string; correctAnswer: string; explanation: string; archetype?: QuestionArchetype }>>({});
  const [coverage, setCoverage] = useState<SubtopicCoverageResponse | null>(null);
  const [duplicates, setDuplicates] = useState<Array<{ contentKey: string; setCount: number; questionCount: number }>>([]);
  const [difficulty, setDifficulty] = useState<DifficultyLevel | ''>('');
  const [scope, setScope] = useState<QuestionSetScope | ''>('STUDY');
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [newSet, setNewSet] = useState({ skillKey: '', targetSize: '10', language: 'en' });
  const [suggestions, setSuggestions] = useState<SubtopicSuggestionResponse[]>([]);
  const [selectedSubtopics, setSelectedSubtopics] = useState<string[]>([]);
  const [createDifficulties, setCreateDifficulties] = useState<DifficultyLevel[]>(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']);
  const [createTypes, setCreateTypes] = useState<QuestionType[]>(['ESSAY']);
  const [createArchetypes, setCreateArchetypes] = useState<QuestionArchetype[]>(['DEFINITION', 'APPLICATION']);
  const [generating, setGenerating] = useState(false);
  const [newQuestion, setNewQuestion] = useState({ questionText: '', correctAnswer: '', explanation: '' });
  const [taxonomyText, setTaxonomyText] = useState('');

  const loadSets = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const response = await AdminService.getStudyQuestionSets({
        skillKey: appliedSkillKey || undefined,
        difficulty: difficulty || undefined,
        scope: scope || undefined,
        page,
        size: 20,
      });
      const data = response.data.data;
      setSets(data?.content ?? []);
      setTotalPages(data?.totalPages ?? 0);
      if (selected && !data?.content.some((item) => item.id === selected.id)) setSelected(null);
    } catch (e: any) {
      setError(e.response?.data?.message || 'Không tải được ngân hàng câu hỏi.');
    } finally { setLoading(false); }
  }, [appliedSkillKey, difficulty, page, scope, selected]);

  useEffect(() => { void loadSets(); }, [loadSets]);

  useEffect(() => {
    if (!selected) return undefined;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelected(null);
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [selected]);

  const inspectSet = async (id: number) => {
    setError('');
    try {
      const response = await AdminService.getStudyQuestionSet(id);
      const data = response.data.data ?? null;
      setSelected(data);
      if (data) {
        setSetDraft({ setName: data.setName, theme: data.theme ?? '' });
        setQuestionDrafts(Object.fromEntries((data.questions ?? []).map((question) => [question.id, {
          questionText: question.questionText,
          correctAnswer: question.correctAnswer ?? '',
          explanation: question.explanation ?? '',
          archetype: question.archetype ?? undefined,
        }])));
      }
    } catch (e: any) { setError(e.response?.data?.message || 'Không tải được chi tiết bộ câu hỏi.'); }
  };

  const saveSetDetails = async () => {
    if (!selected) return;
    setGenerating(true); setError(''); setMessage('');
    try {
      const setResponse = await AdminService.updateStudyQuestionSet(selected.id, setDraft);
      const questionEntries = Object.entries(questionDrafts);
      const questionResponses = await Promise.all(questionEntries.map(([questionId, draft]) =>
        AdminService.updateStudyQuestion(selected.id, Number(questionId), draft)));
      const updatedQuestions = questionResponses.map((response) => response.data.data).filter(Boolean) as NonNullable<AdminQuestionSetResponse['questions']>;
      const updated = { ...(setResponse.data.data ?? selected), questions: updatedQuestions };
      setSelected(updated);
      setGeneratedSets((current) => current.map((set) => set.id === updated.id ? updated : set));
      setMessage('Đã lưu thông tin question set và các câu hỏi.');
    } catch (e: any) { setError(e.response?.data?.message || 'Không lưu được thông tin question set.'); }
    finally { setGenerating(false); }
  };

  const deleteSelectedSet = async () => {
    if (!selected || !window.confirm(`Bạn chắc chắn muốn xóa bộ "${selected.setName}"?`)) return;
    try {
      await AdminService.deleteStudyQuestionSet(selected.id);
      setGeneratedSets((current) => current.filter((set) => set.id !== selected.id));
      setSelected(null); setMessage('Đã xóa question set.'); await loadSets();
    } catch (e: any) { setError(e.response?.data?.message || 'Không thể xóa question set.'); }
  };

  const suggestSubtopics = async () => {
    if (!newSet.skillKey.trim()) { setError('Nhập skill key trước khi yêu cầu AI đề xuất subtopic.'); return; }
    setError(''); setMessage(''); setGenerating(true);
    try {
      const response = await AdminService.suggestStudySubtopics({ skillKey: newSet.skillKey.trim(), language: newSet.language || 'en' });
      const nextSuggestions = response.data.data ?? [];
      setSuggestions(nextSuggestions);
      // Chọn sẵn toàn bộ suggestion để nút sinh hoạt động ngay sau bước đề xuất.
      setSelectedSubtopics(nextSuggestions.map((item) => item.key));
      setMessage('AI đã đề xuất subtopic và đã chọn sẵn. Bạn có thể bỏ chọn mục không cần sinh.');
    } catch (e: any) { setError(e.response?.data?.message || 'Không đề xuất được subtopic.'); }
    finally { setGenerating(false); }
  };

  const createSet = async (event: React.FormEvent) => {
    event.preventDefault(); setError(''); setMessage('');
    if (!newSet.skillKey.trim()) { setError('Vui lòng nhập skill key.'); return; }
    if (selectedSubtopics.length === 0) { setError('Hãy yêu cầu AI và chọn ít nhất một subtopic.'); return; }
    if (createDifficulties.length === 0 || createTypes.length === 0 || createArchetypes.length === 0) { setError('Chọn ít nhất một difficulty, loại câu hỏi và dạng câu hỏi.'); return; }
    const jobs = selectedSubtopics.flatMap((subtopicKey) => createDifficulties.flatMap((level) => createTypes.map((type) => ({ subtopicKey, level, type }))));
    setGenerating(true);
    let created = 0;
    const newlyGenerated: AdminQuestionSetResponse[] = [];
    try {
      for (const job of jobs) {
        setMessage(`Đang sinh question set (${created + 1}/${jobs.length})...`);
        const response = await AdminService.createStudyQuestionSet({
          scope: scope || 'STUDY', skillName: newSet.skillKey.trim(), difficulty: job.level,
          questionType: job.type, language: newSet.language || 'en',
          targetSize: Math.max(1, Math.min(50, Number(newSet.targetSize) || 10)),
          subtopicKey: job.subtopicKey, archetypes: createArchetypes,
        });
        if (response.data.data) newlyGenerated.push(response.data.data);
        created++;
      }
      setAppliedSkillKey(newSet.skillKey.trim()); setPage(0);
      setGeneratedSets(newlyGenerated);
      setMessage(`Đã sinh ${created}/${jobs.length} question set theo ma trận subtopic × difficulty × loại câu hỏi.`);
    } catch (e: any) {
      setError(e.response?.data?.message || `Đã tạo ${created}/${jobs.length} set trước khi gặp lỗi.`);
    } finally { setGenerating(false); }
  };

  const toggleCreateValue = <T,>(values: T[], value: T, setter: React.Dispatch<React.SetStateAction<T[]>>) => {
    setter(values.includes(value) ? values.filter((item) => item !== value) : [...values, value]);
  };

  const addQuestion = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selected || !newQuestion.questionText.trim()) { setError('Chọn một set và nhập nội dung câu hỏi.'); return; }
    try {
      await AdminService.addStudyQuestion(selected.id, {
        questionText: newQuestion.questionText.trim(),
        correctAnswer: newQuestion.correctAnswer.trim() || undefined,
        explanation: newQuestion.explanation.trim() || undefined,
      });
      setMessage('Đã thêm câu hỏi.'); setNewQuestion({ questionText: '', correctAnswer: '', explanation: '' }); await inspectSet(selected.id);
    } catch (e: any) { setError(e.response?.data?.message || 'Không thêm được câu hỏi.'); }
  };

  const reviewQuestion = async (questionId: number, reviewStatus: QuestionReviewStatus) => {
    if (!selected) return;
    try { await AdminService.reviewStudyQuestion(selected.id, questionId, reviewStatus); setMessage('Đã cập nhật trạng thái câu hỏi.'); await inspectSet(selected.id); }
    catch (e: any) { setError(e.response?.data?.message || 'Không cập nhật được trạng thái câu hỏi.'); }
  };

  const reviewGeneratedQuestion = async (setId: number, questionId: number, reviewStatus: QuestionReviewStatus) => {
    try {
      const response = await AdminService.reviewStudyQuestion(setId, questionId, reviewStatus);
      const updated = response.data.data;
      if (updated) {
        setGeneratedSets((current) => current.map((set) => set.id !== setId ? set : {
          ...set,
          questions: (set.questions ?? []).map((question) => question.id === questionId ? updated : question),
        }));
      }
      setMessage('Đã cập nhật trạng thái câu hỏi trong đúng question set.');
    } catch (e: any) { setError(e.response?.data?.message || 'Không cập nhật được trạng thái câu hỏi.'); }
  };

  const loadCoverage = async () => {
    if (!skillKey.trim()) { setError('Nhập skill key để xem coverage.'); return; }
    try { const response = await AdminService.getStudyCoverage(skillKey.trim()); setCoverage(response.data.data ?? null); }
    catch (e: any) { setError(e.response?.data?.message || 'Không tải được coverage.'); }
  };

  const loadDuplicates = async () => {
    if (!skillKey.trim()) { setError('Nhập skill key để kiểm tra duplicate.'); return; }
    try { const response = await AdminService.getStudyDuplicates(skillKey.trim()); setDuplicates(response.data.data ?? []); }
    catch (e: any) { setError(e.response?.data?.message || 'Không kiểm tra được duplicate.'); }
  };

  const saveTaxonomy = async () => {
    if (!skillKey.trim()) { setError('Nhập skill key trước khi lưu taxonomy.'); return; }
    const subtopics = taxonomyText.split('\n').map((line) => line.split('|').map((value) => value.trim())).filter(([key, name]) => key && name).map(([key, name]) => ({ key, name }));
    if (subtopics.length === 0) { setError('Nhập mỗi subtopic một dòng theo định dạng key | tên.'); return; }
    try { await AdminService.saveStudySubtopics(skillKey.trim(), subtopics); setMessage('Đã cập nhật taxonomy.'); await loadCoverage(); }
    catch (e: any) { setError(e.response?.data?.message || 'Không cập nhật được taxonomy.'); }
  };

  const renameSubtopic = async (id: number, currentName: string) => {
    const name = window.prompt('Tên mới của subtopic', currentName)?.trim();
    if (!name) return;
    try { await AdminService.renameStudySubtopic(id, name); setMessage('Đã đổi tên subtopic.'); await loadCoverage(); }
    catch (e: any) { setError(e.response?.data?.message || 'Không đổi tên được subtopic.'); }
  };

  const promoteSubtopic = async (id: number) => {
    try { await AdminService.promoteStudySubtopic(id); setMessage('Đã promote subtopic.'); await loadCoverage(); }
    catch (e: any) { setError(e.response?.data?.message || 'Không promote được subtopic.'); }
  };

  const mergeSubtopic = async (id: number) => {
    const target = window.prompt('Nhập ID subtopic đích');
    const targetId = Number(target);
    if (!target || !Number.isInteger(targetId) || targetId <= 0) return;
    try { await AdminService.mergeStudySubtopic(id, targetId); setMessage('Đã merge subtopic.'); await loadCoverage(); }
    catch (e: any) { setError(e.response?.data?.message || 'Không merge được subtopic.'); }
  };

  if (loading && sets.length === 0) return <div className="px-space-xl py-space-xl"><LoadingBlock label="Đang tải ngân hàng câu hỏi..." /></div>;

  return (
    <div className="min-h-screen bg-background px-space-xl py-space-xl">
      <AdminPageHeader
        crumbs={[{ label: 'Hệ thống Quản trị', icon: 'shield' }, { label: 'Study Program' }]}
        title="Question Bank & Taxonomy"
        subtitle="Quản lý question set, hậu kiểm câu hỏi và coverage subtopic cho Study Program."
      />
      {error && <div className="mb-space-md"><ErrorBlock message={error} /></div>}
      {message && <div className="mb-space-md rounded-xl bg-teal-100/50 px-space-md py-space-sm text-ds-body-md text-teal-700">{message}</div>}

      <div className="grid grid-cols-1 gap-space-lg xl:grid-cols-3">
        <AdminCard className="xl:col-span-2" title="Question Bank" description="Lọc, xem chi tiết, tạo set và duyệt câu hỏi" icon="quiz" bodyClass="pt-space-md">
          <div className="grid grid-cols-1 gap-space-sm md:grid-cols-4">
            <input className={adminInputClass} placeholder="Skill key" value={skillKey} onChange={(e) => { setSkillKey(e.target.value); setPage(0); }} />
            <select className={adminInputClass} value={difficulty} onChange={(e) => { setDifficulty(e.target.value as DifficultyLevel | ''); setPage(0); }}><option value="">Mọi độ khó</option>{LEVELS.map((item) => <option key={item}>{item}</option>)}</select>
            <select className={adminInputClass} value={scope} onChange={(e) => { setScope(e.target.value as QuestionSetScope | ''); setPage(0); }}><option value="">Mọi scope</option><option value="STUDY">STUDY</option><option value="INTERVIEW">INTERVIEW</option></select>
            <button className={adminButton('primary', 'h-10')} type="button" onClick={() => { setAppliedSkillKey(skillKey.trim()); setPage(0); }}><span className={`${ICON} text-[17px]`}>refresh</span>Lọc</button>
          </div>
          <div className="mt-space-md overflow-x-auto rounded-xl border border-outline-variant/40">
            <table className="w-full text-left text-ds-body-sm"><thead><tr className="bg-surface-container-low text-ds-label-sm uppercase"><th className="p-3">Set</th><th className="p-3">Skill</th><th className="p-3">Difficulty</th><th className="p-3">Câu</th><th className="p-3">Thao tác</th></tr></thead>
              <tbody>{sets.map((item) => <tr key={item.id} className="border-t border-outline-variant/30"><td className="p-3"><button className="font-semibold text-primary hover:underline" type="button" onClick={() => void inspectSet(item.id)}>{item.setName}</button><div className="text-slate-500">{item.subtopicName || item.theme || 'Chưa gắn subtopic'}</div></td><td className="p-3">{item.skillName}</td><td className="p-3"><Pill>{item.difficulty}</Pill></td><td className="p-3">{item.questionCount}</td><td className="p-3">{fmtServer(item.createdAt, 'date')}</td></tr>)}</tbody>
            </table>
          </div>
          <div className="mt-space-sm flex items-center justify-between text-ds-body-sm text-slate-600"><span>Trang {page + 1}/{Math.max(totalPages, 1)}</span><div className="flex gap-space-xs"><button className={adminButton('ghost', 'h-9')} disabled={page === 0} onClick={() => setPage((value) => value - 1)}>Trước</button><button className={adminButton('ghost', 'h-9')} disabled={page + 1 >= totalPages} onClick={() => setPage((value) => value + 1)}>Sau</button></div></div>
        </AdminCard>

        <AdminCard title="Sinh question set bằng AI" description="Skill key → AI đề xuất subtopic → sinh theo ma trận" icon="auto_awesome" bodyClass="pt-space-md">
          <form className="flex flex-col gap-space-sm" onSubmit={createSet}>
            <input className={adminInputClass} placeholder="Skill key, ví dụ: spring-boot" value={newSet.skillKey} onChange={(e) => setNewSet({ ...newSet, skillKey: e.target.value })} required />
            <div className="grid grid-cols-2 gap-space-sm"><select className={adminInputClass} value={newSet.language} onChange={(e) => setNewSet({ ...newSet, language: e.target.value })}><option value="en">English</option><option value="vi">Tiếng Việt</option></select><input className={adminInputClass} type="number" min={1} max={50} placeholder="Số câu / set" value={newSet.targetSize} onChange={(e) => setNewSet({ ...newSet, targetSize: e.target.value })} /></div>
            <button className={adminButton('soft', 'h-10')} type="button" onClick={() => void suggestSubtopics()} disabled={generating}><span className={`${ICON} text-[17px]`}>{generating ? 'progress_activity' : 'auto_awesome'}</span>{generating ? 'Đang đề xuất...' : 'AI đề xuất subtopic'}</button>
            {suggestions.length > 0 && <div className="flex max-h-52 flex-col gap-2 overflow-y-auto rounded-lg bg-surface-container-low p-space-sm">{suggestions.map((item) => <label key={item.key} className="flex cursor-pointer items-start gap-2 rounded-lg bg-white p-2 text-ds-body-sm"><input type="checkbox" checked={selectedSubtopics.includes(item.key)} onChange={() => toggleCreateValue(selectedSubtopics, item.key, setSelectedSubtopics)} /><span><b>{item.name}</b><span className="block text-slate-500">{item.key} · {item.reason}</span></span></label>)}</div>}
            <div><p className="mb-1 text-ds-label-md font-semibold">Difficulty cần sinh</p><div className="flex flex-wrap gap-2">{LEVELS.map((item) => <label key={item} className="flex items-center gap-1 text-ds-body-sm"><input type="checkbox" checked={createDifficulties.includes(item)} onChange={() => toggleCreateValue(createDifficulties, item, setCreateDifficulties)} />{item}</label>)}</div></div>
            <div><p className="mb-1 text-ds-label-md font-semibold">Loại bộ câu hỏi</p><div className="flex flex-wrap gap-2">{TYPES.map((item) => <label key={item} className="flex items-center gap-1 text-ds-body-sm"><input type="checkbox" checked={createTypes.includes(item)} onChange={() => toggleCreateValue(createTypes, item, setCreateTypes)} />{item === 'ESSAY' ? 'Tự luận' : 'Trắc nghiệm'}</label>)}</div></div>
            <div><p className="mb-1 text-ds-label-md font-semibold">Dạng câu hỏi trong mỗi bộ</p><div className="grid grid-cols-2 gap-1">{ARCHETYPES.map((item) => <label key={item.value} className="flex items-center gap-1 text-ds-body-sm"><input type="checkbox" checked={createArchetypes.includes(item.value)} onChange={() => toggleCreateValue(createArchetypes, item.value, setCreateArchetypes)} />{item.label}</label>)}</div></div>
            <p className="m-0 text-ds-body-sm text-slate-500">Số bộ dự kiến: {selectedSubtopics.length * createDifficulties.length * createTypes.length}. Mỗi combination sẽ gọi AI một lần.</p>
            <button className={adminButton('primary', 'h-10')} disabled={generating || suggestions.length === 0 || selectedSubtopics.length === 0}><span className={`${ICON} text-[17px]`}>{generating ? 'progress_activity' : 'auto_awesome'}</span>{generating ? 'Đang sinh các bộ...' : 'Sinh question set theo ma trận'}</button>
          </form>
        </AdminCard>

        {generatedSets.length > 0 && <AdminCard className="xl:col-span-3" title="Các bộ vừa sinh — hậu kiểm theo từng bộ" description="Mỗi khối bên dưới là một question set độc lập; câu hỏi không bị gộp giữa các bộ." icon="fact_check" bodyClass="pt-space-md">
          <div className="grid grid-cols-1 gap-space-md lg:grid-cols-2">
            {generatedSets.map((set) => <div key={set.id} className="rounded-xl border-2 border-primary/20 bg-surface-container-lowest p-space-md">
              <div className="mb-space-sm flex flex-wrap items-start justify-between gap-space-sm border-b border-outline-variant/30 pb-space-sm">
                <div><h3 className="m-0 text-ds-headline-sm font-bold text-slate-900">{set.setName}</h3><p className="m-0 text-ds-body-sm text-slate-600">{set.skillName} · {set.subtopicName || set.subtopicKey || 'Chưa gắn subtopic'}</p></div>
                <Pill>{set.difficulty} · {set.questionType}</Pill>
              </div>
              <div className="flex flex-col gap-space-sm">{(set.questions ?? []).map((question, index) => <div key={question.id} className="rounded-lg bg-surface-container-low p-space-sm"><div className="flex items-start gap-2"><span className="text-ds-label-md font-bold text-primary">#{index + 1}</span><p className="m-0 flex-1 text-ds-body-sm text-slate-900">{question.questionText}</p><Pill>{question.reviewStatus}</Pill></div><div className="mt-2 flex gap-2"><button className={adminButton('soft', 'h-8')} type="button" onClick={() => void reviewGeneratedQuestion(set.id, question.id, 'APPROVED')}>Duyệt</button><button className={adminButton('ghost', 'h-8')} type="button" onClick={() => void reviewGeneratedQuestion(set.id, question.id, 'REJECTED')}>Từ chối</button></div></div>)}</div>
            </div>)}
          </div>
        </AdminCard>}

        {selected && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="study-set-modal-title">
          <div className="absolute inset-0" aria-hidden="true" onClick={() => setSelected(null)} />
          <div className="relative z-10 flex max-h-[90vh] w-full max-w-5xl flex-col overflow-y-auto rounded-2xl bg-background shadow-2xl">
            <div className="sticky top-0 z-10 flex items-start justify-between gap-space-md border-b border-outline-variant/40 bg-background px-space-lg py-space-md">
              <div><h2 id="study-set-modal-title" className="m-0 text-ds-title-lg font-bold">Thông tin question set</h2><p className="mt-1 mb-0 text-ds-body-sm text-slate-500">{selected.questions?.length ?? 0} câu hỏi · {selected.rejectedCount} bị từ chối</p></div>
              <button className={adminButton('ghost', 'h-11 w-11 px-0')} type="button" aria-label="Đóng cửa sổ chỉnh sửa" onClick={() => setSelected(null)}><span className={ICON}>close</span></button>
            </div>
            <div className="p-space-lg">
          <div className="mb-space-md grid grid-cols-2 gap-space-sm rounded-xl bg-surface-container-low p-space-md text-ds-body-sm md:grid-cols-5"><span>Scope: <b>{selected.scope}</b></span><span>Skill: <b>{selected.skillName}</b></span><span>Subtopic: <b>{selected.subtopicName || 'Chưa gắn'}</b></span><span>Đã dùng: <b>{selected.timesUsed}</b></span><span>Ngày tạo: <b>{fmtServer(selected.createdAt, 'date')}</b></span></div>
          <div className="grid gap-space-sm md:grid-cols-2"><label className="text-ds-label-md font-semibold">Tên bộ<input className={`${adminInputClass} mt-1`} value={setDraft.setName} onChange={(e) => setSetDraft({ ...setDraft, setName: e.target.value })} /></label><label className="text-ds-label-md font-semibold">Chủ đề / theme<textarea className={`${adminInputClass} mt-1 h-auto min-h-11 py-2`} rows={2} value={setDraft.theme} onChange={(e) => setSetDraft({ ...setDraft, theme: e.target.value })} /></label></div>
          <div className="mt-space-md flex flex-col gap-space-sm">{(selected.questions ?? []).map((question, index) => { const draft = questionDrafts[question.id] ?? { questionText: question.questionText, correctAnswer: question.correctAnswer ?? '', explanation: question.explanation ?? '', archetype: question.archetype ?? undefined }; return <div key={question.id} className="rounded-xl border border-outline-variant/40 p-space-md"><div className="mb-2 flex items-center justify-between gap-space-sm"><span className="text-ds-label-md font-bold text-primary">Câu {index + 1}</span><Pill>{question.reviewStatus}</Pill></div><textarea className={`${adminInputClass} h-auto py-2`} rows={3} value={draft.questionText} onChange={(e) => setQuestionDrafts({ ...questionDrafts, [question.id]: { ...draft, questionText: e.target.value } })} /><div className="mt-2 grid gap-space-sm md:grid-cols-2"><input className={adminInputClass} placeholder="Đáp án đúng" value={draft.correctAnswer} onChange={(e) => setQuestionDrafts({ ...questionDrafts, [question.id]: { ...draft, correctAnswer: e.target.value } })} /><select className={adminInputClass} value={draft.archetype ?? ''} onChange={(e) => setQuestionDrafts({ ...questionDrafts, [question.id]: { ...draft, archetype: e.target.value as QuestionArchetype || undefined } })}><option value="">Dạng câu hỏi</option>{ARCHETYPES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></div><textarea className={`${adminInputClass} mt-2 h-auto py-2`} rows={2} placeholder="Giải thích" value={draft.explanation} onChange={(e) => setQuestionDrafts({ ...questionDrafts, [question.id]: { ...draft, explanation: e.target.value } })} /><div className="mt-2 flex flex-wrap gap-space-xs"><button className={adminButton('soft', 'h-11')} type="button" onClick={() => void reviewQuestion(question.id, 'APPROVED')}>Duyệt</button><button className={adminButton('ghost', 'h-11')} type="button" onClick={() => void reviewQuestion(question.id, 'REJECTED')}>Từ chối</button></div></div>; })}</div>
          <form className="mt-space-md grid gap-space-sm" onSubmit={addQuestion}><textarea className={`${adminInputClass} h-auto py-2`} rows={3} placeholder="Thêm câu hỏi thủ công" value={newQuestion.questionText} onChange={(e) => setNewQuestion({ ...newQuestion, questionText: e.target.value })} required /><div className="grid gap-space-sm md:grid-cols-2"><input className={adminInputClass} placeholder="Đáp án đúng" value={newQuestion.correctAnswer} onChange={(e) => setNewQuestion({ ...newQuestion, correctAnswer: e.target.value })} /><input className={adminInputClass} placeholder="Giải thích" value={newQuestion.explanation} onChange={(e) => setNewQuestion({ ...newQuestion, explanation: e.target.value })} /></div><button className={adminButton('soft', 'h-11 w-fit')}>Thêm câu hỏi</button></form>
          <div className="mt-space-lg flex flex-wrap justify-between gap-space-sm border-t border-outline-variant/40 pt-space-md"><button className={adminButton('ghost', 'h-10')} type="button" onClick={() => void deleteSelectedSet()}>Xóa question set</button><button className={adminButton('primary', 'h-10')} type="button" onClick={() => void saveSetDetails()} disabled={generating}><span className={`${ICON} text-[17px]`}>{generating ? 'progress_activity' : 'save'}</span>{generating ? 'Đang lưu...' : 'Lưu thay đổi'}</button></div>
            </div>
          </div>
        </div>}

        <AdminCard title="Taxonomy & Coverage" description="Quản lý subtopic của skill" icon="account_tree" bodyClass="pt-space-md">
          <div className="flex flex-col gap-space-sm"><div className="flex gap-space-xs"><button className={adminButton('soft', 'h-9')} type="button" onClick={() => void loadCoverage()}>Coverage</button><button className={adminButton('ghost', 'h-9')} type="button" onClick={() => void loadDuplicates()}>Duplicate</button></div><textarea className={adminInputClass} rows={5} placeholder={'docker-networking | Docker Networking\ndocker-volumes | Docker Volumes'} value={taxonomyText} onChange={(e) => setTaxonomyText(e.target.value)} /><button className={adminButton('primary', 'h-9')} type="button" onClick={() => void saveTaxonomy()}>Lưu taxonomy</button></div>
          {coverage && <div className="mt-space-md flex flex-col gap-space-xs">{coverage.subtopics.map((item) => <div key={item.subtopicId} className="rounded-lg bg-surface-container-low p-space-sm text-ds-body-sm"><div className="flex items-center justify-between gap-space-xs"><b>{item.subtopicName}</b><Pill>{item.state}</Pill></div><div className="text-slate-500">#{item.subtopicId} · {item.setCount} set · {item.questionCount} câu · {item.source}</div><div className="mt-1 flex flex-wrap gap-2"><button className="text-ds-label-sm font-semibold text-primary" type="button" onClick={() => void renameSubtopic(item.subtopicId, item.subtopicName)}>Đổi tên</button><button className="text-ds-label-sm font-semibold text-primary" type="button" onClick={() => void promoteSubtopic(item.subtopicId)}>Promote</button><button className="text-ds-label-sm font-semibold text-primary" type="button" onClick={() => void mergeSubtopic(item.subtopicId)}>Merge</button></div></div>)}</div>}
          {duplicates.length > 0 && <div className="mt-space-md flex flex-col gap-space-xs"><p className="m-0 text-ds-label-md font-semibold">Duplicate warnings</p>{duplicates.map((item) => <div key={item.contentKey} className="rounded-lg bg-red-50 p-space-sm text-ds-body-sm">{item.contentKey} · {item.setCount} set · {item.questionCount} câu</div>)}</div>}
        </AdminCard>
      </div>
    </div>
  );
};

export default AdminStudyContentPage;
