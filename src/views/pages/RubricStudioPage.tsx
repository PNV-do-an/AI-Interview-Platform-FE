import React from 'react';
import { QuestionArchetype } from '../../models/Study.model';
import { newCriterion, RubricCriterion } from '../../models/Rubric.model';
import { useRubricController } from '../../controllers/useRubricController';
import { AdminCard, AdminPageHeader, adminButton, adminInputClass, fmtServer } from '../components/adminKit';

const button = (tone: 'primary' | 'ghost' | 'danger' = 'ghost') =>
  adminButton(tone, 'disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary');
const archetypeLabel = (archetype: QuestionArchetype, title?: string) => title?.trim() || archetype;

export default function RubricStudioPage() {
  const c = useRubricController();
  const { draft } = c;
  const updateCriterion = (index: number, patch: Partial<RubricCriterion>) => c.edit({ ...draft, criteria: draft.criteria.map((item, i) => i === index ? { ...item, ...patch } : item) });
  const updateClassification = (index: number, patch: Partial<typeof draft.classifications[number]>) => c.edit({ ...draft, classifications: draft.classifications.map((item, i) => i === index ? { ...item, ...patch } : item) });
  const move = (index: number, offset: number) => { const items = [...draft.criteria]; [items[index], items[index + offset]] = [items[index + offset], items[index]]; c.edit({ ...draft, criteria: items }); };
  const totalWeight = draft.criteria.reduce((sum, item) => sum + (Number.isFinite(item.weight) ? item.weight : 0), 0);
  const savedLabel = c.saved ? archetypeLabel(c.saved.archetype, c.saved.title) : archetypeLabel(c.archetype);
  const contributionEntries = c.preview?.contributions && typeof c.preview.contributions === 'object' ? Object.entries(c.preview.contributions as Record<string, unknown>) : [];

  return <div className="space-y-5 text-on-surface text-ds-body-md">
    <AdminPageHeader crumbs={[{ label: 'Quản trị', to: '/admin/dashboard' }, { label: 'Bộ tiêu chí chấm điểm' }]} title="Bộ tiêu chí chấm điểm" subtitle="Quản lý rubric theo dạng câu hỏi. Mỗi lần lưu tạo một phiên bản bất biến và áp dụng cho lần chấm tiếp theo." />
    <AdminCard title="Chọn rubric từ dữ liệu máy chủ" description="Danh sách và tên rubric được tải từ API quản trị rubric.">
      <label className="block font-semibold">Dạng câu hỏi<select className={adminInputClass} value={c.archetype} disabled={c.busy || c.loading} onChange={e => c.select(e.target.value as QuestionArchetype)}>
        {c.definitions.map(definition => <option key={definition.archetype} value={definition.archetype}>{archetypeLabel(definition.archetype, definition.title)}</option>)}
        {!c.definitions.length && <option value={c.archetype}>{archetypeLabel(c.archetype)}</option>}
      </select></label>
    </AdminCard>
    {c.error && <div role="alert" className="rounded-lg bg-error-container p-4 text-on-surface"><p>{c.error}</p>{!c.busy && <button className={button()} onClick={() => { if (!c.dirty || window.confirm('Tải lại sẽ bỏ các thay đổi chưa lưu. Tiếp tục?')) void c.load(); }}>Tải lại dữ liệu</button>}</div>}
    {c.message && <p role="status">{c.message}</p>}
    {c.loading ? <p role="status">Đang tải bộ tiêu chí…</p> : !c.loaded ? <p>Chưa tải được cấu hình. Vui lòng thử lại trước khi chỉnh sửa.</p> : <>
      <AdminCard title={`Phiên bản đang chỉnh sửa · ${savedLabel}`}>
        <div className="grid gap-3 sm:grid-cols-3">
          <div><p className="text-ds-label-sm text-on-surface-variant">Archetype</p><p className="font-semibold">{c.archetype}</p></div>
          <div><p className="text-ds-label-sm text-on-surface-variant">Phiên bản API</p><p className="font-semibold">{c.saved ? c.saved.revision : 'Chưa khởi tạo'}</p></div>
          <div><p className="text-ds-label-sm text-on-surface-variant">Cập nhật API</p><p className="font-semibold">{c.saved ? fmtServer(c.saved.updatedAt) : '—'}</p></div>
        </div>
        {c.dirty && <p role="status" className="mt-3 text-warning">Có thay đổi chưa lưu.</p>}
      </AdminCard>
      <form onSubmit={e => { e.preventDefault(); void c.save(); }}>
        <fieldset disabled={c.busy} className="space-y-5 min-w-0">
          <AdminCard title="Thông tin rubric" description="Các trường dưới đây được lưu thành phiên bản mới qua API.">
            <label className="block">Tên bộ tiêu chí<input className={adminInputClass} value={draft.title} onChange={e => c.edit({ ...draft, title: e.target.value })} /></label>
          </AdminCard>
          <AdminCard title="Tiêu chí và trọng số" description="Mỗi tiêu chí có mô tả, trọng số và năm mức mô tả điểm từ 0 đến 4.">
            <div className="space-y-4">{draft.criteria.map((item, index) => <section key={item.id} className="rounded-xl border border-outline-variant p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">Tiêu chí {index + 1}</h3><span className="rounded-full bg-surface-container px-3 py-1 text-ds-label-sm">ID: {item.id}</span></div>
              <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_10rem]"><label className="block">Tên tiêu chí<input className={adminInputClass} value={item.name} onChange={e => updateCriterion(index, { name: e.target.value })} /></label><label className="block">Trọng số (%)<input type="number" min="0" max="100" step="any" className={adminInputClass} value={Number.isFinite(item.weight) ? item.weight : ''} onChange={e => updateCriterion(index, { weight: e.target.value === '' ? NaN : Number(e.target.value) })} /></label></div>
              <label className="block">Mô tả tiêu chí<textarea className={`${adminInputClass} h-20 py-2`} value={item.description} onChange={e => updateCriterion(index, { description: e.target.value })} /></label>
              <div className="grid gap-3 md:grid-cols-2">{item.descriptors.map((text, score) => <label className="block" key={score}>Mô tả mức điểm {score}<textarea className={`${adminInputClass} h-24 py-2`} value={text} onChange={e => updateCriterion(index, { descriptors: item.descriptors.map((d, i) => i === score ? e.target.value : d) })} /></label>)}</div>
              <div className="flex flex-wrap gap-2"><button type="button" className={button()} disabled={index === 0} onClick={() => move(index, -1)}>Đưa lên</button><button type="button" className={button()} disabled={index === draft.criteria.length - 1} onClick={() => move(index, 1)}>Đưa xuống</button><button type="button" className={button('danger')} onClick={() => c.edit({ ...draft, criteria: draft.criteria.filter((_, i) => i !== index) })}>Xóa tiêu chí</button></div>
            </section>)}</div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><p className={totalWeight === 100 ? 'text-success' : 'text-warning'}>Tổng trọng số: {totalWeight}% / 100%</p><button type="button" className={button()} onClick={() => c.edit({ ...draft, criteria: [...draft.criteria, newCriterion()] })}>Thêm tiêu chí</button></div>
          </AdminCard>
          <AdminCard title="Ngưỡng phân loại" description="Các ngưỡng được gửi lên API và áp dụng theo thứ tự tăng dần trên thang 0–10.">
            <div className="space-y-3">{draft.classifications.map((item, index) => <div key={index} className="grid gap-3 items-end md:grid-cols-[minmax(0,1fr)_12rem_auto]"><label>Nhãn xếp loại {index + 1}<input className={adminInputClass} value={item.label} onChange={e => updateClassification(index, { label: e.target.value })} /></label><label>Điểm tối thiểu {index + 1}<input type="number" min="0" max="10" step="any" className={adminInputClass} value={Number.isFinite(item.minScore) ? item.minScore : ''} onChange={e => updateClassification(index, { minScore: e.target.value === '' ? NaN : Number(e.target.value) })} /></label><button type="button" className={button('danger')} onClick={() => c.edit({ ...draft, classifications: draft.classifications.filter((_, i) => i !== index) })}>Xóa</button></div>)}</div>
            <button type="button" className={`${button()} mt-4`} onClick={() => c.edit({ ...draft, classifications: [...draft.classifications, { label: '', minScore: NaN }] })}>Thêm ngưỡng</button>
          </AdminCard>
          {c.errors.length > 0 && <div id="rubric-validation" className="rounded-lg bg-surface-container p-4"><p className="font-semibold">Cần hoàn tất trước khi lưu:</p><ul className="list-disc pl-5">{c.errors.map(error => <li key={error}>{error}</li>)}</ul></div>}
          <div className="sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-outline-variant bg-surface p-3 shadow-lg"><p>Lưu sẽ tạo phiên bản mới từ dữ liệu hiện tại.</p><button type="submit" className={button('primary')} disabled={!!c.errors.length || (!c.dirty && !!c.saved)} aria-describedby={c.errors.length ? 'rubric-validation' : undefined}>{c.busy ? 'Đang xử lý…' : 'Lưu và áp dụng'}</button></div>
        </fieldset>
      </form>
      <AdminCard title="Preview từ API" description="Kết quả dưới đây chỉ xuất hiện sau khi rubric đã lưu và được tính bởi endpoint preview của máy chủ.">
        {!c.saved ? <p>Chưa có rubric đã lưu để preview.</p> : c.dirty ? <p>Hãy lưu thay đổi trước khi preview.</p> : <fieldset disabled={c.busy} className="space-y-3">{c.saved.criteria.map(item => <label className="block" key={item.id}>{item.name} (0–{item.descriptors.length - 1})<select className={adminInputClass} value={c.scores[item.id] ?? 0} onChange={e => c.setScores({ ...c.scores, [item.id]: Number(e.target.value) })}>{item.descriptors.map((descriptor, score) => <option key={score} value={score}>{score} — {descriptor}</option>)}</select></label>)}<button type="button" className={button('primary')} onClick={() => void c.runPreview()}>Tính preview trên máy chủ</button>{c.preview && <div role="status" className="rounded-lg bg-surface-container p-4 space-y-2"><p className="font-semibold">Điểm: {c.preview.score}/10 · {c.preview.classification} · Phiên bản {c.preview.revision}</p>{contributionEntries.length > 0 && <ul className="list-disc pl-5">{contributionEntries.map(([id, value]) => <li key={id}>{id}: {String(value)}</li>)}</ul>}</div>}</fieldset>}
      </AdminCard>
    </>}
  </div>;
}
