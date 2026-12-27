import React, { useCallback, useEffect, useMemo, useState } from 'react';
import AdminService from '../../services/admin.service';
import { CvLayoutKey, CvTemplate, CvTemplateSavePayload } from '../../models/Cv.model';
import {
  AdminCard, AdminPageHeader, EmptyBlock, ErrorBlock, FieldLabel, ICON, LoadingBlock, ModalBackdrop, Pill, Toggle,
  adminButton, adminInputClass, adminTableClass, adminTdClass, adminThClass, errorText, fmtServer,
  modalCancelClass, modalPrimaryClass,
} from '../components/adminKit';

const LAYOUT_OPTIONS: { value: CvLayoutKey; label: string; description: string }[] = [
  { value: 'classic', label: 'Classic', description: 'Bố cục cổ điển, trang trọng' },
  { value: 'modern', label: 'Modern', description: 'Hiện đại, phù hợp IT / startup' },
  { value: 'minimal', label: 'Minimal', description: 'Tối giản, tập trung nội dung' },
  { value: 'editorial', label: 'Editorial', description: 'Phong cách tạp chí, điểm nhấn đỏ gạch' },
  { value: 'sidebar', label: 'Sidebar', description: 'Hai cột, thông tin phụ bên trái' },
  { value: 'executive', label: 'Executive', description: 'Trang nhã với điểm nhấn vàng đồng' },
];

const LAYOUT_LABEL: Record<string, string> = {
  classic: 'Classic',
  modern: 'Modern',
  minimal: 'Minimal',
  editorial: 'Editorial',
  sidebar: 'Sidebar',
  executive: 'Executive',
};

const toLayoutKey = (value: string): CvLayoutKey => (
  LAYOUT_OPTIONS.some((option) => option.value === value) ? value as CvLayoutKey : 'classic'
);

const textareaClass =
  'w-full min-h-24 p-3 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface text-ds-body-sm placeholder:text-on-surface-variant focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none transition-all resize-y';

interface FormState {
  id: string;
  name: string;
  description: string;
  layoutKey: CvLayoutKey;
  active: boolean;
  sortOrder: string;
}

const EMPTY_FORM: FormState = {
  id: '',
  name: '',
  description: '',
  layoutKey: 'modern',
  active: true,
  sortOrder: '0',
};

const AdminCvTemplatePage: React.FC = () => {
  const [templates, setTemplates] = useState<CvTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await AdminService.getCvTemplates();
      setTemplates(res.data.data ?? []);
    } catch (err) {
      setError(errorText(err, 'Không tải được danh sách template CV.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    return templates.filter((template) => {
      const matchKeyword = !keyword
        || template.id.toLowerCase().includes(keyword)
        || template.name.toLowerCase().includes(keyword)
        || (template.description ?? '').toLowerCase().includes(keyword);
      const isActive = template.active !== false;
      const matchActive = activeFilter === 'all'
        || (activeFilter === 'active' ? isActive : !isActive);
      return matchKeyword && matchActive;
    });
  }, [templates, search, activeFilter]);

  const activeCount = templates.filter((template) => template.active !== false).length;

  const openCreate = () => {
    const lastSort = templates.length > 0 ? (templates[templates.length - 1].sortOrder ?? 0) : 0;
    setEditingId(null);
    setForm({ ...EMPTY_FORM, sortOrder: String(lastSort + 10) });
    setFormError('');
    setFormOpen(true);
  };

  const openEdit = (template: CvTemplate) => {
    setEditingId(template.id);
    setForm({
      id: template.id,
      name: template.name,
      description: template.description ?? '',
      layoutKey: toLayoutKey(template.layoutKey),
      active: template.active !== false,
      sortOrder: String(template.sortOrder ?? 0),
    });
    setFormError('');
    setFormOpen(true);
  };

  const closeForm = () => {
    if (saving) return;
    setFormOpen(false);
    setFormError('');
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError('');
    const name = form.name.trim();
    if (!name) {
      setFormError('Tên template không được để trống.');
      return;
    }
    const id = form.id.trim().toLowerCase();
    if (!editingId && !id) {
      setFormError('Mã template không được để trống.');
      return;
    }
    if (!editingId && !/^[a-z0-9-]+$/.test(id)) {
      setFormError('Mã template chỉ gồm chữ thường, số và dấu gạch ngang (ví dụ: my-template).');
      return;
    }

    const payload: CvTemplateSavePayload = {
      name,
      description: form.description.trim() || undefined,
      layoutKey: form.layoutKey,
      active: form.active,
      sortOrder: Number.parseInt(form.sortOrder, 10) || 0,
    };
    if (!editingId) payload.id = id;

    setSaving(true);
    try {
      const res = editingId
        ? await AdminService.updateCvTemplate(editingId, payload)
        : await AdminService.createCvTemplate(payload);
      setSuccess(res.data.message || (editingId ? 'Đã cập nhật template CV' : 'Đã tạo template CV'));
      setFormOpen(false);
      await load();
    } catch (err) {
      setFormError(errorText(err, 'Lưu template CV thất bại.'));
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (template: CvTemplate) => {
    setBusyId(template.id);
    setError('');
    setSuccess('');
    try {
      const res = await AdminService.changeCvTemplateStatus(template.id, template.active === false);
      setSuccess(res.data.message || 'Đã cập nhật trạng thái template');
      await load();
    } catch (err) {
      setError(errorText(err, 'Cập nhật trạng thái template thất bại.'));
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (template: CvTemplate) => {
    if (!window.confirm(`Xóa template "${template.name}" (${template.id})? Hành động không thể hoàn tác.`)) return;
    setBusyId(template.id);
    setError('');
    setSuccess('');
    try {
      const res = await AdminService.deleteCvTemplate(template.id);
      setSuccess(res.data.message || 'Đã xóa template CV');
      await load();
    } catch (err) {
      setError(errorText(err, 'Xóa template CV thất bại.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="px-space-xl py-space-xl bg-background min-h-screen">
      <AdminPageHeader
        crumbs={[{ label: 'Hệ thống Quản trị', icon: 'shield' }, { label: 'Mẫu CV' }]}
        title="Mẫu CV"
        subtitle="Quản lý mẫu CV dùng trong trình tạo CV: mã, tên, mô tả, bố cục hiển thị, thứ tự và trạng thái."
        actions={(
          <button type="button" onClick={openCreate} className={adminButton('primary')}>
            <span className={`${ICON} text-[18px]`} aria-hidden="true">add</span>Thêm template
          </button>
        )}
      />

      {error && <div className="mb-space-lg"><ErrorBlock message={error} onRetry={() => { void load(); }} /></div>}
      {success && (
        <div className="mb-space-lg flex items-start justify-between gap-space-md rounded-xl bg-secondary-container px-4 py-3 text-ds-body-md text-on-secondary-container">
          <span className="flex items-start gap-2">
            <span className={`${ICON} text-[20px]`} aria-hidden="true">check_circle</span>
            <span>{success}</span>
          </span>
          <button type="button" aria-label="Đóng thông báo" onClick={() => setSuccess('')} className="border-0 bg-transparent p-0 text-current cursor-pointer">
            <span className={`${ICON} text-[20px]`} aria-hidden="true">close</span>
          </button>
        </div>
      )}

      <AdminCard
        title="Danh sách template"
        description={`${templates.length} template · ${activeCount} đang bật`}
        icon="description"
        bodyClass="pt-space-md"
      >
        <div className="mb-space-md flex flex-col gap-space-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-sm">
            <span className={`${ICON} text-[20px] text-outline-strong absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none`} aria-hidden="true">search</span>
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Tìm template"
              placeholder="Tìm theo mã, tên hoặc mô tả..."
              className={`${adminInputClass} pl-10`}
            />
          </div>
          <select
            value={activeFilter}
            onChange={(event) => setActiveFilter(event.target.value as 'all' | 'active' | 'inactive')}
            aria-label="Lọc trạng thái"
            className={`${adminInputClass} sm:w-48`}
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="active">Đang bật</option>
            <option value="inactive">Đang tắt</option>
          </select>
        </div>

        {loading ? (
          <LoadingBlock label="Đang tải template CV..." />
        ) : filtered.length === 0 ? (
          <EmptyBlock
            icon="description"
            title={templates.length === 0 ? 'Chưa có template nào' : 'Không có template khớp bộ lọc'}
            description={templates.length === 0
              ? 'Thêm template đầu tiên để ứng viên có thể chọn khi tạo CV.'
              : 'Thử đổi từ khóa hoặc bộ lọc trạng thái.'}
            action={templates.length === 0 ? (
              <button type="button" onClick={openCreate} className={adminButton('primary', 'mt-2')}>
                <span className={`${ICON} text-[18px]`} aria-hidden="true">add</span>Thêm template
              </button>
            ) : undefined}
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-outline-variant/40">
            <table className={adminTableClass}>
              <thead>
                <tr>
                  <th className={adminThClass}>Mã</th>
                  <th className={adminThClass}>Tên & mô tả</th>
                  <th className={adminThClass}>Layout</th>
                  <th className={adminThClass}>Thứ tự</th>
                  <th className={adminThClass}>Trạng thái</th>
                  <th className={adminThClass}>Cập nhật</th>
                  <th className={adminThClass}>Hành động</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((template) => {
                  const isActive = template.active !== false;
                  const busy = busyId === template.id;
                  return (
                    <tr key={template.id} className="hover:bg-surface-container-low/60 transition-colors">
                      <td className={adminTdClass}>
                        <span className="font-mono text-ds-body-sm font-semibold text-on-surface">{template.id}</span>
                      </td>
                      <td className={adminTdClass}>
                        <span className="block font-semibold text-on-surface">{template.name}</span>
                        <span className="block max-w-md text-ds-body-sm text-on-surface-variant">
                          {template.description || '—'}
                        </span>
                      </td>
                      <td className={adminTdClass}>
                        <Pill tone="primary" icon="palette">{LAYOUT_LABEL[template.layoutKey] ?? template.layoutKey}</Pill>
                      </td>
                      <td className={adminTdClass}>
                        <span className="font-mono text-ds-body-sm text-on-surface-variant">{template.sortOrder ?? 0}</span>
                      </td>
                      <td className={adminTdClass}>
                        <div className="flex items-center gap-2">
                          <Toggle
                            checked={isActive}
                            disabled={busy}
                            onChange={() => { void toggleActive(template); }}
                            label={`${isActive ? 'Tắt' : 'Bật'} template ${template.name}`}
                          />
                          <span className={`text-ds-label-sm font-semibold ${isActive ? 'text-secondary-teal' : 'text-on-surface-variant'}`}>
                            {isActive ? 'Đang bật' : 'Đang tắt'}
                          </span>
                        </div>
                      </td>
                      <td className={adminTdClass}>
                        <span className="text-ds-body-sm text-on-surface-variant">{fmtServer(template.updatedAt, 'datetime')}</span>
                      </td>
                      <td className={adminTdClass}>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(template)}
                            disabled={busy}
                            title="Sửa template"
                            aria-label={`Sửa template ${template.name}`}
                            className={adminButton('ghost', 'h-9 px-2.5 disabled:opacity-40')}
                          >
                            <span className={`${ICON} text-[18px]`} aria-hidden="true">edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => { void remove(template); }}
                            disabled={busy}
                            title="Xóa template"
                            aria-label={`Xóa template ${template.name}`}
                            className="inline-flex h-9 items-center justify-center rounded-lg border-0 bg-transparent px-2.5 text-error transition hover:bg-error-container/60 disabled:opacity-40"
                          >
                            <span className={`${ICON} text-[18px]`} aria-hidden="true">delete</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <p className="mt-space-md mb-0 flex items-start gap-2 text-ds-body-sm text-on-surface-variant">
          <span className={`${ICON} text-[18px]`} aria-hidden="true">info</span>
          Template đang được CV sử dụng không thể xóa. Hãy tắt template để ẩn khỏi trình tạo CV thay vì xóa.
        </p>
      </AdminCard>

      {formOpen && (
        <ModalBackdrop onClose={closeForm}>
          <form
            onSubmit={(event) => { void submit(event); }}
            className="bg-surface-container-lowest rounded-xl shadow-2xl w-full max-w-2xl overflow-hidden p-space-xl flex flex-col gap-space-lg"
          >
            <div className="flex items-start justify-between gap-space-md">
              <div className="flex items-center gap-space-md min-w-0">
                <div className="w-10 h-10 rounded-xl bg-primary-fixed flex items-center justify-center text-primary shrink-0">
                  <span className={`${ICON} text-[22px]`} aria-hidden="true">description</span>
                </div>
                <div className="min-w-0">
                  <h3 className="m-0 text-ds-headline-sm font-bold text-on-surface">
                    {editingId ? 'Sửa template CV' : 'Thêm template CV'}
                  </h3>
                  <p className="m-0 mt-0.5 text-ds-body-sm text-on-surface-variant">
                    {editingId ? 'Mã template không thể thay đổi sau khi tạo.' : 'Mã template là khóa bất biến, chỉ gồm chữ thường, số và dấu gạch ngang.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Đóng"
                onClick={closeForm}
                className="border-0 bg-transparent p-0 text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                <span className={`${ICON} text-[20px]`} aria-hidden="true">close</span>
              </button>
            </div>

            {formError && <ErrorBlock message={formError} />}

            <div className="grid gap-space-md sm:grid-cols-2">
              <div>
                <FieldLabel hint="Ví dụ: product-designer">Mã template</FieldLabel>
                <input
                  value={form.id}
                  onChange={(event) => setForm((current) => ({ ...current, id: event.target.value }))}
                  disabled={Boolean(editingId)}
                  maxLength={50}
                  placeholder="ma-template"
                  className={`${adminInputClass} font-mono disabled:opacity-60`}
                />
              </div>
              <div>
                <FieldLabel>Tên hiển thị</FieldLabel>
                <input
                  value={form.name}
                  onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                  maxLength={120}
                  required
                  placeholder="Ví dụ: Product Designer"
                  className={adminInputClass}
                />
              </div>
            </div>

            <div>
              <FieldLabel hint="Hiển thị dưới tên template trong trình tạo CV.">Mô tả</FieldLabel>
              <textarea
                value={form.description}
                onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                maxLength={500}
                placeholder="Mô tả ngắn về phong cách của mẫu CV..."
                className={textareaClass}
              />
            </div>

            <div className="grid gap-space-md sm:grid-cols-3">
              <div className="sm:col-span-1">
                <FieldLabel hint="Giao diện render cố định.">Layout</FieldLabel>
                <select
                  value={form.layoutKey}
                  onChange={(event) => setForm((current) => ({ ...current, layoutKey: toLayoutKey(event.target.value) }))}
                  className={adminInputClass}
                >
                  {LAYOUT_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <FieldLabel hint="Số nhỏ hiện trước.">Thứ tự</FieldLabel>
                <input
                  type="number"
                  value={form.sortOrder}
                  onChange={(event) => setForm((current) => ({ ...current, sortOrder: event.target.value }))}
                  className={adminInputClass}
                />
              </div>
              <div>
                <FieldLabel>Trạng thái</FieldLabel>
                <div className="flex h-10 items-center gap-2">
                  <Toggle
                    checked={form.active}
                    onChange={(value) => setForm((current) => ({ ...current, active: value }))}
                    label="Bật template khi lưu"
                  />
                  <span className="text-ds-body-sm text-on-surface-variant">{form.active ? 'Đang bật' : 'Đang tắt'}</span>
                </div>
              </div>
            </div>

            <p className="m-0 rounded-lg bg-surface-container-low px-3 py-2 text-ds-body-sm text-on-surface-variant">
              {LAYOUT_OPTIONS.find((option) => option.value === form.layoutKey)?.description}
            </p>

            <div className="flex items-center justify-end gap-space-sm pt-2">
              <button type="button" className={modalCancelClass} onClick={closeForm} disabled={saving}>Hủy</button>
              <button type="submit" className={modalPrimaryClass} disabled={saving}>
                {saving ? 'Đang lưu...' : editingId ? 'Lưu thay đổi' : 'Tạo template'}
              </button>
            </div>
          </form>
        </ModalBackdrop>
      )}
    </div>
  );
};

export default AdminCvTemplatePage;
