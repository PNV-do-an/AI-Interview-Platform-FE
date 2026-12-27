import React, { useEffect, useState } from 'react';
import { useOrderController } from '../../controllers/useOrderController';
import { formatVnd, ServicePackage, ServicePackageRequest } from '../../models/Order.model';
import ConfirmDialog from '../components/ConfirmDialog';
import {
  Badge, EmptyState, ErrorBanner, LoadingState, PageHeader, buttonClass, inputClass, labelClass,
} from '../components/ui';

const emptyForm: ServicePackageRequest = {
  name: '',
  description: '',
  price: 0,
  durationDays: 30,
  features: [],
};

interface CountFeatureDef {
  key: string;
  label: string;
  unit: string;
  format: (count: number) => string;
  parse: (feature: string) => number | null;
}

const COUNT_FEATURES: CountFeatureDef[] = [
  {
    key: 'aiInterviews',
    label: 'Số lần phỏng vấn AI',
    unit: 'lượt',
    format: (count) => `${count} lượt phỏng vấn AI`,
    parse: (feature) => {
      const match = /^(\d+)\s+lượt phỏng vấn AI(?: miễn phí)?$/.exec(feature);
      return match ? Number(match[1]) : null;
    },
  },
  {
    key: 'liveMinutes',
    label: 'Phút phỏng vấn AI Live',
    unit: 'phút',
    format: (count) => `${count} phút phỏng vấn AI Live`,
    parse: (feature) => {
      const match = /^(\d+)\s*phút(?:\s+phỏng vấn)?\s+AI\s*Live$/i.exec(feature);
      return match ? Number(match[1]) : null;
    },
  },
  {
    key: 'mentorDiscount',
    label: 'Ưu đãi đặt lịch mentor tối đa',
    unit: '%',
    format: (count) => `Ưu đãi đặt lịch mentor tối đa ${count}%`,
    parse: (feature) => {
      const match = /^Ưu đãi đặt lịch mentor tối đa (\d+)%$/.exec(feature);
      return match ? Number(match[1]) : null;
    },
  },
  {
    key: 'durationDays',
    label: 'Hạn sử dụng',
    unit: 'ngày',
    format: (count) => `Hạn sử dụng ${count} ngày`,
    parse: (feature) => {
      const match = /^Hạn sử dụng (\d+) ngày$/.exec(feature);
      return match ? Number(match[1]) : null;
    },
  },
];

const CHECKBOX_FEATURES: { key: string; label: string }[] = [
  { key: 'easyQuestionsOnly', label: 'Chỉ sử dụng câu hỏi dễ' },
  { key: 'allQuestionLevels', label: 'Câu hỏi dễ, trung bình và khó' },
  { key: 'fullQuestionLevels', label: 'Toàn bộ cấp độ câu hỏi' },
  { key: 'basicReport', label: 'Báo cáo kết quả cơ bản' },
  { key: 'detailedReport', label: 'Báo cáo phân tích chi tiết' },
  { key: 'deepReport', label: 'Báo cáo phân tích chuyên sâu' },
  { key: 'mentorList', label: 'Xem danh sách mentor' },
  { key: 'noFreeMentorBooking', label: 'Không bao gồm đặt lịch mentor miễn phí' },
  { key: 'saveHistory', label: 'Lưu lịch sử phỏng vấn' },
  { key: 'saveHistoryProgress', label: 'Lưu lịch sử và theo dõi tiến độ' },
  { key: 'answerImprovement', label: 'Gợi ý cải thiện câu trả lời' },
  { key: 'prioritySpecialty', label: 'Ưu tiên mở khóa bộ câu hỏi chuyên ngành' },
];

const parseFeatures = (features: string[]) => {
  const checked: Record<string, boolean> = {};
  const counts: Record<string, string> = {};
  const custom: string[] = [];

  features.forEach((raw) => {
    const feature = raw.trim();
    if (!feature) return;

    const countDef = COUNT_FEATURES.find((def) => def.parse(feature) !== null);
    if (countDef) {
      counts[countDef.key] = String(countDef.parse(feature));
      return;
    }

    const checkboxDef = CHECKBOX_FEATURES.find((def) => def.label === feature);
    if (checkboxDef) {
      checked[checkboxDef.key] = true;
      return;
    }

    if (!custom.includes(feature)) custom.push(feature);
  });

  return { checked, counts, custom };
};

const PackageManagementPage: React.FC = () => {
  const {
    allPackages, loading, error, successMsg,
    fetchAllPackages, createPackage, updatePackage,
    togglePackageActive, deletePackage, clearMessages,
  } = useOrderController();

  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<ServicePackageRequest>(emptyForm);
  const [checkedFeatures, setCheckedFeatures] = useState<Record<string, boolean>>({});
  const [countFeatures, setCountFeatures] = useState<Record<string, string>>({});
  const [customFeatures, setCustomFeatures] = useState<string[]>([]);
  const [checkedCustom, setCheckedCustom] = useState<Record<string, boolean>>({});
  const [pendingDel, setPendingDel] = useState<ServicePackage | null>(null);

  useEffect(() => { fetchAllPackages(); }, [fetchAllPackages]);

  const startEdit = (pkg: ServicePackage) => {
    setEditingId(pkg.id);
    setForm({
      name: pkg.name,
      description: pkg.description || '',
      price: pkg.price,
      durationDays: pkg.durationDays,
      features: pkg.features,
    });
    const parsed = parseFeatures(pkg.features);
    setCheckedFeatures(parsed.checked);
    setCountFeatures(parsed.counts);
    setCustomFeatures(parsed.custom);
    setCheckedCustom(Object.fromEntries(parsed.custom.map((feature) => [feature, true])));
  };

  const resetForm = () => {
    setEditingId(null);
    setForm(emptyForm);
    setCheckedFeatures({});
    setCountFeatures({});
    setCustomFeatures([]);
    setCheckedCustom({});
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearMessages();
    const features: string[] = [];
    COUNT_FEATURES.forEach((def) => {
      const raw = countFeatures[def.key];
      const count = Number(raw);
      if (raw !== undefined && raw !== '' && Number.isFinite(count) && count > 0) {
        features.push(def.format(count));
      }
    });
    CHECKBOX_FEATURES.forEach((def) => {
      if (checkedFeatures[def.key]) features.push(def.label);
    });
    customFeatures.forEach((feature) => {
      if (checkedCustom[feature]) features.push(feature);
    });
    const body: ServicePackageRequest = {
      ...form,
      price: Number(form.price),
      durationDays: Number(form.durationDays),
      features,
    };
    const ok = editingId
      ? await updatePackage(editingId, body)
      : await createPackage(body);
    if (ok) {
      resetForm();
      fetchAllPackages();
    }
  };

  const handleToggle = async (id: number) => {
    clearMessages();
    if (await togglePackageActive(id)) fetchAllPackages();
  };

  const runDelete = async () => {
    if (!pendingDel) return;
    const id = pendingDel.id;
    setPendingDel(null);
    clearMessages();
    if (await deletePackage(id)) fetchAllPackages();
  };

  return (
    <div>
      <PageHeader title="Gói dịch vụ ứng viên" />

      <ErrorBanner message={error} />
      {successMsg && (
        <div className="mb-4 flex items-start gap-2 rounded-lg bg-success-bg px-3 py-2.5 text-body-sm text-success-text" role="status">
          <span className="material-symbols-outlined shrink-0 text-[18px]">check_circle</span>
          <span>{successMsg}</span>
        </div>
      )}

      <div className="mb-6 rounded-lg border border-[#e2e8f0] bg-surface-low p-4">
        <h2 className="m-0 mb-3 text-headline-sm text-ink">
          {editingId ? `Sửa gói #${editingId}` : 'Tạo gói ứng viên mới'}
        </h2>
        <form className="flex flex-col gap-3" onSubmit={handleSubmit}>
          <div>
            <label className={labelClass} htmlFor="pkg-name">Tên gói *</label>
            <input
              id="pkg-name"
              className={inputClass} required value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="VD: Gói 2 – Pro"
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="pkg-desc">Mô tả</label>
            <input
              id="pkg-desc"
              className={inputClass} value={form.description || ''}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className={labelClass} htmlFor="pkg-price">Giá (VND) *</label>
              <input
                id="pkg-price"
                className={`${inputClass} tabular-nums`} type="number" min={0} required value={form.price}
                onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="pkg-duration">Thời hạn (ngày) *</label>
              <input
                id="pkg-duration"
                className={`${inputClass} tabular-nums`} type="number" min={1} required value={form.durationDays}
                onChange={(e) => setForm({ ...form, durationDays: Number(e.target.value) })}
              />
            </div>
          </div>
          <div>
            <span className={labelClass}>Tính năng định lượng</span>
            <p className="mt-1 text-body-sm text-ink-variant">Nhập số lượng cho từng tính năng. Để trống nếu gói không có giới hạn này.</p>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {COUNT_FEATURES.map((def) => (
                <div key={def.key}>
                  <label className={labelClass} htmlFor={`pkg-feature-${def.key}`}>{def.label}</label>
                  <div className="flex items-center gap-2">
                    <input
                      id={`pkg-feature-${def.key}`}
                      className={`${inputClass} tabular-nums`}
                      type="number"
                      min={0}
                      placeholder="0"
                      value={countFeatures[def.key] ?? ''}
                      onChange={(e) => setCountFeatures({ ...countFeatures, [def.key]: e.target.value })}
                    />
                    <span className="shrink-0 text-body-sm text-ink-variant">{def.unit}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <fieldset className="m-0 border-0 p-0">
            <legend className="mb-2 p-0 text-body-sm font-medium text-ink">Quyền lợi</legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {CHECKBOX_FEATURES.map((def) => (
                <label key={def.key} className="flex cursor-pointer items-center gap-2 text-body-sm text-ink">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-[#cbd5e1] accent-[#6366f1]"
                    checked={!!checkedFeatures[def.key]}
                    onChange={(e) => setCheckedFeatures({ ...checkedFeatures, [def.key]: e.target.checked })}
                  />
                  {def.label}
                </label>
              ))}
            </div>
          </fieldset>
          {customFeatures.length > 0 && (
            <fieldset className="m-0 border-0 p-0">
              <legend className="mb-2 p-0 text-body-sm font-medium text-ink">Tính năng khác</legend>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {customFeatures.map((feature) => (
                  <label key={feature} className="flex cursor-pointer items-center gap-2 text-body-sm text-ink">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-[#cbd5e1] accent-[#6366f1]"
                      checked={!!checkedCustom[feature]}
                      onChange={(e) => setCheckedCustom({ ...checkedCustom, [feature]: e.target.checked })}
                    />
                    {feature}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={buttonClass('primary')}>
              <span className="material-symbols-outlined text-[18px]">{editingId ? 'save' : 'add'}</span>
              {editingId ? 'Lưu thay đổi' : 'Tạo gói'}
            </button>
            {editingId && (
              <button type="button" onClick={resetForm} className={buttonClass('secondary')}>
                Huỷ
              </button>
            )}
          </div>
        </form>
      </div>

      {loading && <LoadingState />}
      {!loading && allPackages.length === 0 && (
        <EmptyState icon="inventory_2" title="Chưa có gói dịch vụ nào." />
      )}
      <div className="flex flex-col gap-3">
        {allPackages.map((pkg) => (
          <div
            key={pkg.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#e2e8f0] bg-card p-4 transition-colors hover:bg-surface-low"
          >
            <div className="min-w-0">
              <span className="text-headline-sm text-ink">{pkg.name}</span>
              <span className="text-body-sm tabular-nums text-ink-variant"> · #{pkg.id}</span>
              <div className="text-body-sm tabular-nums text-ink-variant">
                {formatVnd(pkg.price)} · {pkg.durationDays} ngày
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {pkg.active
                ? <Badge tone="success">Đang bật</Badge>
                : <Badge tone="neutral">Đã tắt</Badge>}
              <button type="button" onClick={() => startEdit(pkg)} className={buttonClass('secondary')}>
                <span className="material-symbols-outlined text-[16px]">edit</span>
                Sửa
              </button>
              <button type="button" onClick={() => handleToggle(pkg.id)} className={buttonClass('secondary')}>
                {pkg.active ? 'Tắt' : 'Bật'}
              </button>
              <button type="button" onClick={() => setPendingDel(pkg)} className={buttonClass('danger')}>
                <span className="material-symbols-outlined text-[16px]">delete</span>
                Xoá
              </button>
            </div>
          </div>
        ))}
      </div>

      <ConfirmDialog
        open={pendingDel !== null}
        title="Xoá gói này?"
        message={pendingDel ? `"${pendingDel.name}" sẽ bị gỡ khỏi hệ thống. Gói đã có đơn hàng thì không xoá được.` : ''}
        confirmLabel="Xoá"
        cancelLabel="Huỷ"
        danger
        onConfirm={() => void runDelete()}
        onCancel={() => setPendingDel(null)}
      />
    </div>
  );
};

export default PackageManagementPage;
