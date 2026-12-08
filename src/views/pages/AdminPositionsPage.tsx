import React, { useEffect, useState } from 'react';
import AdminService from '../../services/admin.service';
import { AdminPosition, PositionRequest } from '../../models/AdminConsole.model';
import {
  AdminCard, AdminPageHeader, EmptyBlock, ErrorBlock, FieldLabel, LoadingBlock, Pagination, Pill,
  Toggle, adminButton, adminInputClass, adminTableClass, adminTdClass, adminThClass, fmtServer,
} from '../components/adminKit';

const PAGE_SIZE = 10;

const emptyForm: PositionRequest = {
  title: '',
  level: '',
  description: '',
  jdText: '',
  skills: [],
};

/** Quản lý danh mục vị trí (ADMIN-only) — CRUD + AI trích xuất kỹ năng từ JD. */
const AdminPositionsPage: React.FC = () => {
  const [positions, setPositions] = useState<AdminPosition[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<PositionRequest>(emptyForm);
  const [skillsText, setSkillsText] = useState('');
  const [saving, setSaving] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [showForm, setShowForm] = useState(false);

  const load = async (nextPage = page) => {
    setLoading(true);
    setError('');
    try {
      const res = await AdminService.getPositions({
        page: nextPage,
        size: PAGE_SIZE,
        search: search.trim() || undefined,
        active: activeFilter === '' ? undefined : activeFilter === 'true',
      });
      const paged = res.data.data;
      setPositions(paged?.content ?? []);
      setTotal(paged?.totalElements ?? 0);
      setPage(paged?.number ?? nextPage);
    } catch (e: any) {
      setError(e?.response?.data?.message || 'Không tải được danh mục vị trí.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(0); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const resetForm = () => {
    setEditingId(null);
    setForm(emptyForm);
    setSkillsText('');
    setShowForm(false);
  };

  const startEdit = (position: AdminPosition) => {
    setEditingId(position.id);
    setForm({
      title: position.title,
      level: position.level ?? '',
      description: position.description ?? '',
      jdText: position.jdText ?? '',
      skills: position.requiredSkills,
    });
    setSkillsText(position.requiredSkills.join(', '));
    setShowForm(true);
    setSuccess('');
    setError('');
  };

  const extractSkills = async () => {
    if (!form.jdText?.trim()) {
      setError('Nhập JD trước khi trích xuất kỹ năng.');
      return;
    }
    setExtracting(true);
    setError('');
    try {
      const res = await AdminService.extractPositionSkills(form.jdText);
      const skills = res.data.data ?? [];
      setSkillsText(skills.join(', '));
      setSuccess(`AI đã trích xuất ${skills.length} kỹ năng.`);
    } catch (e: any) {
      setError(e?.response?.data?.message || 'Không trích xuất được kỹ năng từ JD.');
    } finally {
      setExtracting(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const skills = skillsText.split(/[\n,]/).map((s) => s.trim()).filter(Boolean);
    const body: PositionRequest = {
      title: form.title.trim(),
      level: form.level?.trim() || undefined,
      description: form.description?.trim() || undefined,
      jdText: form.jdText?.trim() || undefined,
      /** Chỉ gửi khi admin đã có danh sách; để trống thì BE tự trích xuất từ JD. */
      skills: skills.length ? skills : undefined,
    };
    if (!body.title) {
      setError('Tên vị trí không được để trống.');
      return;
    }
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      if (editingId == null) {
        await AdminService.createPosition(body);
        setSuccess('Đã tạo vị trí.');
      } else {
        await AdminService.updatePosition(editingId, body);
        setSuccess('Đã cập nhật vị trí.');
      }
      resetForm();
      await load(editingId == null ? 0 : page);
    } catch (e: any) {
      setError(e?.response?.data?.message || 'Không lưu được vị trí.');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (position: AdminPosition) => {
    setError('');
    setSuccess('');
    try {
      await AdminService.changePositionStatus(position.id, !position.active);
      setSuccess(position.active ? 'Đã ngừng kích hoạt vị trí.' : 'Đã kích hoạt vị trí.');
      await load(page);
    } catch (e: any) {
      setError(e?.response?.data?.message || 'Không đổi được trạng thái vị trí.');
    }
  };

  return (
    <div className="flex flex-col gap-space-lg">
      <AdminPageHeader
        crumbs={[{ label: 'Quản trị', to: '/admin/dashboard' }, { label: 'Danh mục vị trí' }]}
        title="Danh mục vị trí & Kỹ năng"
        subtitle="Quản lý vị trí dùng cho gợi ý việc làm và phân tích CV."
        actions={(
          <button
            type="button"
            className={adminButton('primary')}
            onClick={() => { resetForm(); setShowForm(true); }}
          >
            <span className="material-symbols-outlined text-[18px]">add</span>
            Thêm vị trí
          </button>
        )}
      />

      {success && <div className="rounded-xl bg-secondary-container px-4 py-3 text-ds-body-md text-on-secondary-container">{success}</div>}
      {error && <ErrorBlock message={error} />}

      {showForm && (
        <AdminCard
          title={editingId == null ? 'Thêm vị trí mới' : `Sửa vị trí #${editingId}`}
          actions={(
            <button type="button" className={adminButton('ghost', 'h-8 px-2')} onClick={resetForm}>
              Đóng
            </button>
          )}
        >
          <form onSubmit={submit} className="flex flex-col gap-space-md">
            <div className="grid grid-cols-1 gap-space-md sm:grid-cols-2">
              <div>
                <FieldLabel>Tên vị trí</FieldLabel>
                <input
                  className={adminInputClass}
                  required
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="VD: Backend Engineer"
                />
              </div>
              <div>
                <FieldLabel>Level</FieldLabel>
                <input
                  className={adminInputClass}
                  value={form.level ?? ''}
                  onChange={(e) => setForm((f) => ({ ...f, level: e.target.value }))}
                  placeholder="VD: Senior"
                />
              </div>
            </div>
            <div>
              <FieldLabel>Mô tả ngắn</FieldLabel>
              <input
                className={adminInputClass}
                value={form.description ?? ''}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="Mô tả vai trò"
              />
            </div>
            <div>
              <FieldLabel hint="AI sẽ trích xuất kỹ năng từ JD nếu danh sách kỹ năng để trống.">JD gốc</FieldLabel>
              <textarea
                className={`${adminInputClass} h-auto min-h-[120px] resize-y py-2`}
                value={form.jdText ?? ''}
                onChange={(e) => setForm((f) => ({ ...f, jdText: e.target.value }))}
                placeholder="Dán mô tả công việc..."
              />
            </div>
            <div>
              <FieldLabel hint="Phân tách bằng dấu phẩy hoặc xuống dòng.">Kỹ năng yêu cầu</FieldLabel>
              <textarea
                className={`${adminInputClass} h-auto min-h-[80px] resize-y py-2`}
                value={skillsText}
                onChange={(e) => setSkillsText(e.target.value)}
                placeholder="Java, Spring Boot, MySQL"
              />
            </div>
            <div className="flex flex-wrap items-center gap-space-sm">
              <button type="submit" disabled={saving} className={adminButton('primary', 'disabled:opacity-50')}>
                <span className="material-symbols-outlined text-[18px]">{editingId == null ? 'add' : 'save'}</span>
                {saving ? 'Đang lưu...' : editingId == null ? 'Tạo vị trí' : 'Lưu thay đổi'}
              </button>
              <button
                type="button"
                disabled={extracting}
                onClick={() => void extractSkills()}
                className={adminButton('ghost', 'disabled:opacity-50')}
              >
                <span className="material-symbols-outlined text-[18px]">auto_awesome</span>
                {extracting ? 'Đang trích xuất...' : 'AI trích xuất kỹ năng'}
              </button>
              <button type="button" className={adminButton('soft')} onClick={resetForm}>Huỷ</button>
            </div>
          </form>
        </AdminCard>
      )}

      <AdminCard bodyClass="flex flex-col gap-space-md">
        <div className="grid grid-cols-1 gap-space-sm sm:grid-cols-3">
          <form
            className="contents"
            onSubmit={(e) => { e.preventDefault(); void load(0); }}
          >
            <input
              className={adminInputClass}
              placeholder="Tìm theo tên vị trí..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select
              className={adminInputClass}
              value={activeFilter}
              onChange={(e) => setActiveFilter(e.target.value)}
            >
              <option value="">Tất cả trạng thái</option>
              <option value="true">Đang kích hoạt</option>
              <option value="false">Đã ngừng</option>
            </select>
            <div className="flex items-center justify-end gap-2">
              <button type="submit" className={adminButton('ghost')}>Tìm</button>
            </div>
          </form>
        </div>

        {loading ? (
          <LoadingBlock label="Đang tải vị trí..." />
        ) : positions.length === 0 ? (
          <EmptyBlock icon="work" title="Chưa có vị trí" description="Thêm vị trí đầu tiên để bắt đầu gợi ý việc làm." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className={adminTableClass}>
                <thead>
                  <tr>
                    <th className={adminThClass}>Vị trí</th>
                    <th className={adminThClass}>Level</th>
                    <th className={adminThClass}>Kỹ năng</th>
                    <th className={adminThClass}>Trạng thái</th>
                    <th className={adminThClass}>Cập nhật</th>
                    <th className={adminThClass} />
                  </tr>
                </thead>
                <tbody>
                  {positions.map((p) => (
                    <tr key={p.id} className="hover:bg-surface-container-low/60">
                      <td className={adminTdClass}>
                        <span className="block font-semibold text-on-surface">{p.title}</span>
                        <span className="text-ds-body-sm text-on-surface-variant">{p.slug}</span>
                      </td>
                      <td className={adminTdClass}>{p.level || '—'}</td>
                      <td className={adminTdClass}>
                        <div className="flex max-w-md flex-wrap gap-1">
                          {p.requiredSkills.length === 0 ? (
                            <span className="text-on-surface-variant">—</span>
                          ) : p.requiredSkills.slice(0, 6).map((s) => (
                            <Pill key={s} tone="info">{s}</Pill>
                          ))}
                          {p.requiredSkills.length > 6 && <Pill>+{p.requiredSkills.length - 6}</Pill>}
                        </div>
                      </td>
                      <td className={adminTdClass}>
                        <div className="flex items-center gap-2">
                          <Toggle
                            checked={p.active}
                            label={`Kích hoạt ${p.title}`}
                            onChange={() => void toggleActive(p)}
                          />
                          <span className="text-ds-body-sm text-on-surface-variant">{p.active ? 'Kích hoạt' : 'Ngừng'}</span>
                        </div>
                      </td>
                      <td className={adminTdClass}>{fmtServer(p.updatedAt ?? p.createdAt)}</td>
                      <td className={adminTdClass}>
                        <button type="button" className={adminButton('ghost', 'h-8 px-2 text-ds-label-sm')} onClick={() => startEdit(p)}>
                          Sửa
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPage={(p) => void load(p)} />
          </>
        )}
      </AdminCard>
    </div>
  );
};

export default AdminPositionsPage;
