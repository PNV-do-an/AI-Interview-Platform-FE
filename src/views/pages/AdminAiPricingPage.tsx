import React, { useCallback, useEffect, useState } from 'react';
import AdminService from '../../services/admin.service';
import { AiPrice } from '../../models/Payment.model';
import { AdminCard, AdminPageHeader, adminButton, adminInputClass, adminSelectClass, ICON } from '../components/adminKit';

const UNITS = ['TEXT_INPUT', 'TEXT_OUTPUT', 'AUDIO_SECOND', 'FIXED_REQUEST'] as const;
type FormState = Omit<AiPrice, 'id'>;
const EMPTY: FormState = {
  provider: '', model: '', unit: 'TEXT_INPUT', priceMicroPerUnit: 0,
  providerPriceUsdPerMillion: null, currency: 'USD', pricingSource: '', pricingNotes: '',
  effectiveFrom: new Date().toISOString(),
};

const AdminAiPricingPage: React.FC = () => {
  const [items, setItems] = useState<AiPrice[]>([]);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => { setLoading(true); setError(''); try { const response = await AdminService.getAiPricing(); setItems(response.data?.data ?? []); } catch (e: any) { setError(e?.response?.data?.message || 'Không tải được bảng giá AI.'); } finally { setLoading(false); } }, []);
  useEffect(() => { void load(); }, [load]);

  const submit = async (event: React.FormEvent) => { event.preventDefault(); setSaving(true); setError(''); setNotice(''); try { if (editingId === null) await AdminService.createAiPricing(form); else await AdminService.updateAiPricing(editingId, form); setNotice(editingId === null ? 'Đã thêm dòng giá AI.' : 'Đã cập nhật dòng giá AI.'); setForm(EMPTY); setEditingId(null); await load(); } catch (e: any) { setError(e?.response?.data?.message || 'Không thể lưu bảng giá AI.'); } finally { setSaving(false); } };
  const remove = async (item: AiPrice) => { if (!window.confirm(`Xóa giá ${item.provider}/${item.model}/${item.unit}?`)) return; try { await AdminService.deleteAiPricing(item.id); setNotice('Đã xóa dòng giá AI.'); await load(); } catch (e: any) { setError(e?.response?.data?.message || 'Không thể xóa dòng giá AI.'); } };
  const edit = (item: AiPrice) => {
    setEditingId(item.id);
    setForm({
      provider: item.provider, model: item.model, unit: item.unit,
      priceMicroPerUnit: item.priceMicroPerUnit,
      providerPriceUsdPerMillion: item.providerPriceUsdPerMillion ?? null,
      currency: item.currency ?? 'USD', pricingSource: item.pricingSource ?? '',
      pricingNotes: item.pricingNotes ?? '', effectiveFrom: item.effectiveFrom,
    });
  };

  return <div className="mx-auto w-full max-w-7xl p-space-lg lg:p-space-xl"><AdminPageHeader crumbs={[{ label: 'Hệ thống & Thiết lập' }, { label: 'AI Pricing' }]} title="Bảng giá AI" subtitle="Quản lý đơn giá dùng để meter chi phí theo provider, model và đơn vị tính." actions={<button type="button" className={adminButton('ghost')} onClick={() => { setEditingId(null); setForm(EMPTY); }}><span className={`${ICON} text-[18px]`}>add</span>Dòng mới</button>} />
    {error && <div role="alert" className="mb-space-md rounded-xl border border-error/30 bg-error-container px-space-md py-3 text-ds-body-md text-on-error-container">{error}</div>}{notice && <div role="status" className="mb-space-md rounded-xl border border-secondary-teal/30 bg-secondary-container px-space-md py-3 text-ds-body-md text-on-secondary-container">{notice}</div>}
    <div className="grid gap-space-lg xl:grid-cols-[minmax(0,1fr)_380px]"><AdminCard title="Các dòng giá hiện tại" description="Tách rõ giá provider thực tế và đơn vị credit nội bộ." icon="price_check"><div className="overflow-x-auto">{loading ? <p className="text-ds-body-md text-on-surface-variant">Đang tải...</p> : <table className="w-full min-w-[1020px] text-left"><thead><tr className="border-b border-outline-variant/50 text-ds-label-sm uppercase tracking-wider text-on-surface-variant"><th className="px-3 py-3">Provider / model</th><th className="px-3 py-3">Unit</th><th className="px-3 py-3">Giá thực tế</th><th className="px-3 py-3">Credit nội bộ</th><th className="px-3 py-3">Hiệu lực</th><th className="px-3 py-3 text-right">Thao tác</th></tr></thead><tbody>{items.map((item) => <tr key={item.id} className="border-b border-outline-variant/30"><td className="px-3 py-3"><div className="font-semibold text-on-surface">{item.provider}</div><div className="text-ds-body-sm text-on-surface-variant">{item.model}</div>{item.pricingNotes && <div className="mt-1 max-w-[260px] text-ds-label-sm text-on-surface-variant">{item.pricingNotes}</div>}{item.pricingSource && <a className="mt-1 inline-block text-ds-label-sm text-primary hover:underline" href={item.pricingSource} target="_blank" rel="noreferrer">Xem nguồn giá</a>}</td><td className="px-3 py-3 text-ds-body-sm text-on-surface-variant">{item.unit}</td><td className="px-3 py-3 tabular-nums text-on-surface">{item.providerPriceUsdPerMillion == null ? 'N/A' : `$${item.providerPriceUsdPerMillion.toFixed(2)} / 1M`}<div className="text-ds-label-sm text-on-surface-variant">{item.currency ?? 'USD'}</div></td><td className="px-3 py-3 tabular-nums text-on-surface">{item.priceMicroPerUnit.toLocaleString('vi-VN')} µc</td><td className="px-3 py-3 text-ds-body-sm text-on-surface-variant">{new Date(item.effectiveFrom).toLocaleString('vi-VN')}</td><td className="px-3 py-3 text-right"><button type="button" className={adminButton('soft', 'mr-2')} onClick={() => edit(item)}>Sửa</button><button type="button" className={adminButton('danger')} onClick={() => void remove(item)}>Xóa</button></td></tr>)}</tbody></table>}</div></AdminCard>
      <AdminCard title={editingId === null ? 'Thêm dòng giá' : 'Chỉnh sửa dòng giá'} description="Giá thực tế chỉ để đối soát; meter vẫn dùng micro-credit." icon="edit"><form className="flex flex-col gap-space-md" onSubmit={submit}><label className="text-ds-label-md font-semibold text-on-surface">Provider<input className={`${adminInputClass} mt-1`} value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value })} placeholder="gemini" required /></label><label className="text-ds-label-md font-semibold text-on-surface">Model<input className={`${adminInputClass} mt-1`} value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} placeholder="gemini-3.5-flash" required /></label><label className="text-ds-label-md font-semibold text-on-surface">Unit<select className={`${adminSelectClass} mt-1`} value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })}>{UNITS.map((unit) => <option key={unit} value={unit}>{unit}</option>)}</select></label><div className="grid grid-cols-[1fr_90px] gap-2"><label className="text-ds-label-md font-semibold text-on-surface">Giá provider / 1 triệu đơn vị<input className={`${adminInputClass} mt-1`} type="number" min="0" step="0.000001" value={form.providerPriceUsdPerMillion ?? ''} onChange={(e) => setForm({ ...form, providerPriceUsdPerMillion: e.target.value === '' ? null : Number(e.target.value) })} placeholder="1.50" /></label><label className="text-ds-label-md font-semibold text-on-surface">Tiền tệ<input className={`${adminInputClass} mt-1 uppercase`} maxLength={3} value={form.currency ?? 'USD'} onChange={(e) => setForm({ ...form, currency: e.target.value.toUpperCase() })} required /></label></div><label className="text-ds-label-md font-semibold text-on-surface">Credit nội bộ / đơn vị<input className={`${adminInputClass} mt-1`} type="number" min="0" step="1" value={form.priceMicroPerUnit} onChange={(e) => setForm({ ...form, priceMicroPerUnit: Number(e.target.value) })} required /></label><label className="text-ds-label-md font-semibold text-on-surface">Nguồn giá<input className={`${adminInputClass} mt-1`} type="url" value={form.pricingSource ?? ''} onChange={(e) => setForm({ ...form, pricingSource: e.target.value })} placeholder="https://..." /></label><label className="text-ds-label-md font-semibold text-on-surface">Ghi chú<textarea className={`${adminInputClass} mt-1 h-20 py-2`} value={form.pricingNotes ?? ''} onChange={(e) => setForm({ ...form, pricingNotes: e.target.value })} placeholder="Tier, token type, alias model..." /></label><label className="text-ds-label-md font-semibold text-on-surface">Effective from<input className={`${adminInputClass} mt-1`} type="datetime-local" value={form.effectiveFrom.slice(0, 16)} onChange={(e) => setForm({ ...form, effectiveFrom: new Date(e.target.value).toISOString() })} required /></label><div className="flex gap-2"><button type="submit" className={adminButton('primary', 'flex-1')} disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu thay đổi'}</button>{editingId !== null && <button type="button" className={adminButton('ghost')} onClick={() => { setEditingId(null); setForm(EMPTY); }}>Hủy</button>}</div></form></AdminCard></div>
  </div>;
};
export default AdminAiPricingPage;
