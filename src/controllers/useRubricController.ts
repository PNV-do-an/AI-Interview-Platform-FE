import { useCallback, useEffect, useRef, useState } from 'react';
import { QuestionArchetype } from '../models/Study.model';
import { emptyRubric, RubricDefinition, RubricInput, RubricPreview, toRubricInput, validateRubric } from '../models/Rubric.model';
import RubricService from '../services/rubric.service';
import { readApiErrorMessage } from '../utils/apiError';
export function useRubricController() {
 const [archetype, setArchetype] = useState<QuestionArchetype>('DEFINITION');
 const [definitions, setDefinitions] = useState<RubricDefinition[]>([]);
 const [draft, setDraft] = useState<RubricInput>(emptyRubric);
 const [baseline, setBaseline] = useState(draft);
 const [loading, setLoading] = useState(true);
 const [loaded, setLoaded] = useState(false);
 const request = useRef(0);
 const [busy, setBusy] = useState(false);
 const [error, setError] = useState('');
 const [message, setMessage] = useState('');
 const [preview, setPreview] = useState<RubricPreview | null>(null);
 const [scores, setScores] = useState<Record<string, number>>({});
 const mounted = useRef(true);
 useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
 const dirty = JSON.stringify(draft) !== JSON.stringify(baseline);
 const saved = definitions.find(r => r.archetype === archetype);
 const adopt = useCallback((input: RubricInput) => { setDraft(input); setBaseline(input); setScores({}); setPreview(null); }, []);
 const load = useCallback(async (targetArchetype: QuestionArchetype = archetype) => {
  const requestId = ++request.current;
  setLoading(true); setLoaded(false); setError('');
  try {
   const response = await RubricService.list();
   if (!response.data.success || !response.data.data) throw new Error('Missing rubric data');
   if (!mounted.current || requestId !== request.current) return;
   setLoaded(true); setDefinitions(response.data.data);
   const found = response.data.data.find(r => r.archetype === targetArchetype);
   adopt(found ? toRubricInput(found) : emptyRubric());
  } catch (e) { if (mounted.current && requestId === request.current) setError(readApiErrorMessage(e, 'Không tải được bộ tiêu chí. Vui lòng thử lại.')); }
  finally { if (mounted.current && requestId === request.current) setLoading(false); }
 }, [adopt, archetype]);
 useEffect(() => { void load(); }, [load]);
 useEffect(() => {
  const handler = (e: BeforeUnloadEvent) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } };
  window.addEventListener('beforeunload', handler); return () => window.removeEventListener('beforeunload', handler);
 }, [dirty]);
 const select = (next: QuestionArchetype) => {
  if (busy || next === archetype || (dirty && !window.confirm('Bỏ các thay đổi chưa lưu để chuyển dạng câu hỏi?'))) return;
  setLoading(true); setLoaded(false); setMessage(''); setError(''); setPreview(null); setScores({}); setArchetype(next);
 };
 const edit = (next: RubricInput) => { setDraft(next); setMessage(''); setPreview(null); };
 const save = async () => {
  if (busy || !loaded || validateRubric(draft).length) return;
  setBusy(true); setError(''); setMessage(''); setPreview(null);
  try {
   const response = await RubricService.save(archetype, draft);
   const result = response.data.data;
   if (!response.data.success || !result) throw new Error('Missing saved rubric');
   if (!mounted.current) return;
   setDefinitions(old => [...old.filter(r => r.archetype !== archetype), result]); adopt(toRubricInput(result));
   setMessage(`Đã lưu phiên bản ${result.revision}. Phiên bản này có hiệu lực ngay.`);
  } catch (e) { if (mounted.current) setError(readApiErrorMessage(e, 'Không lưu được. Các thay đổi vẫn được giữ nguyên.')); }
  finally { if (mounted.current) setBusy(false); }
 };
 const runPreview = async () => {
  if (busy || dirty || !saved) return;
  setBusy(true); setError(''); setPreview(null);
  try {
   const values = Object.fromEntries(saved.criteria.map(c => [c.id, scores[c.id] ?? 0]));
   const response = await RubricService.preview(archetype, values);
   if (!response.data.success || !response.data.data) throw new Error('Missing preview');
   if (mounted.current) setPreview(response.data.data);
  } catch (e) { if (mounted.current) setError(readApiErrorMessage(e, 'Không chấm thử được. Vui lòng thử lại.')); }
  finally { if (mounted.current) setBusy(false); }
 };
 return { archetype, definitions, draft, saved, dirty, loading, loaded, busy, error, message, preview, scores, setScores: (next: Record<string, number>) => { setScores(next); setPreview(null); }, select, edit, save, runPreview, load, errors: validateRubric(draft) };
}
