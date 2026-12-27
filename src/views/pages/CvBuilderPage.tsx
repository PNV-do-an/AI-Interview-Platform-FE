import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useCvController } from '../../controllers/useCvController';
import {
  CvBuilderData, CvBuilderEducation, CvBuilderExperience, CvTemplate, GeneratedCv, GeneratedCvSavePayload,
} from '../../models/Cv.model';
import { adminButton, adminInputClass, fmtServer } from '../components/adminKit';
import { CARD, CandidatePageHeader, ICON } from '../components/candidateKit';
import './CvBuilderPage.css';

const createId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

const CV_STORAGE_KEY = 'cvBuilderData';

/** Dùng khi API template lỗi/chưa migrate để builder vẫn chạy được. */
const FALLBACK_TEMPLATES: CvTemplate[] = [
  { id: 'classic', name: 'Classic', description: 'Truyền thống, chuyên nghiệp', layoutKey: 'classic', active: true, sortOrder: 10 },
  { id: 'modern', name: 'Modern', description: 'Hiện đại, năng động', layoutKey: 'modern', active: true, sortOrder: 20 },
  { id: 'minimal', name: 'Minimal', description: 'Tối giản, thanh lịch', layoutKey: 'minimal', active: true, sortOrder: 30 },
  { id: 'editorial', name: 'Editorial', description: 'Tiêu đề nổi bật, phong cách tạp chí', layoutKey: 'editorial', active: true, sortOrder: 40 },
  { id: 'sidebar', name: 'Sidebar', description: 'Hai cột với thanh thông tin xanh đậm', layoutKey: 'sidebar', active: true, sortOrder: 50 },
  { id: 'executive', name: 'Executive', description: 'Trang nhã với điểm nhấn vàng đồng', layoutKey: 'executive', active: true, sortOrder: 60 },
];

/** Bản thu nhỏ dùng nội dung minh họa; CV thật luôn lấy dữ liệu của ứng viên. */
const TemplateThumbnail: React.FC<{ layout: string }> = ({ layout }) => (
  <div className={`cv-template-thumbnail cv-template-thumbnail--${layout}`} aria-hidden="true">
    <div className="cv-thumb-header">
      <span className="cv-thumb-kicker">PROFILE / 2026</span>
      <strong className="cv-thumb-name">LINH NGUYỄN</strong>
      <span className="cv-thumb-role">PRODUCT DESIGNER</span>
      <span className="cv-thumb-contact">linh@email.com · Hà Nội</span>
    </div>
    <div className="cv-thumb-body">
      <div className="cv-thumb-aside">
        <strong className="cv-thumb-heading">HỌC VẤN</strong>
        <b>Cử nhân Thiết kế</b>
        <span>ĐH Kiến trúc Hà Nội</span>
        <strong className="cv-thumb-heading">KỸ NĂNG</strong>
        <p>UX Research<br />Figma<br />Design System</p>
      </div>
      <div className="cv-thumb-main">
        <strong className="cv-thumb-heading">GIỚI THIỆU</strong>
        <p>Thiết kế sản phẩm số tập trung vào trải nghiệm người dùng.</p>
        <strong className="cv-thumb-heading">KINH NGHIỆM</strong>
        <b>Senior Product Designer</b>
        <span>Studio North · 2022–2026</span>
        <p>Xây dựng sản phẩm và hệ thống thiết kế.</p>
      </div>
    </div>
  </div>
);

const Field: React.FC<{
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
}> = ({ id, label, value, onChange, placeholder, type = 'text' }) => (
  <label className="flex min-w-0 flex-col gap-2 text-xs font-semibold text-[#514957]" htmlFor={id}>
    {label}
    <input
      id={id}
      type={type}
      className={`${adminInputClass} min-h-11 bg-[#fffdf7]`}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
    />
  </label>
);

const SectionTitle: React.FC<{ number: string; title: string; description: string }> = ({ number, title, description }) => (
  <div className="flex items-start gap-3 border-b border-[#d9d0c3] pb-4">
    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#e9dff0] font-mono text-xs font-bold text-[#604273]">{number}</span>
    <div>
      <h2 className="m-0 text-sm font-bold text-[#28212e]">{title}</h2>
      <p className="m-0 mt-1 text-xs leading-5 text-[#6f6675]">{description}</p>
    </div>
  </div>
);

const Notice: React.FC<{ tone: 'error' | 'success' | 'info'; children: React.ReactNode }> = ({ tone, children }) => {
  const tones = {
    error: 'border-[#ad493b]/25 bg-[#f9d9d0]/50 text-[#ad493b]',
    success: 'border-[#39431b]/20 bg-[#e7f4b7]/60 text-[#39431b]',
    info: 'border-[#604273]/20 bg-[#e9dff0]/60 text-[#514957]',
  };
  const icons = { error: 'error', success: 'check_circle', info: 'info' };
  return (
    <div className={`flex items-start gap-2 rounded-xl border px-4 py-3 text-xs leading-5 ${tones[tone]}`} role="status">
      <span className={`${ICON} text-base`} aria-hidden="true">{icons[tone]}</span>
      <div>{children}</div>
    </div>
  );
};

const CvBuilderPage: React.FC = () => {
  const { user, isAuthenticated } = useAuth();
  const {
    templates, generatedCvs, currentGeneratedCv, loading, error, successMsg,
    fetchTemplates, fetchGeneratedCvs, saveGeneratedCv, deleteGeneratedCv,
    loadGeneratedCv, generateCv, updateGeneratedCvContent,
    setCurrentGeneratedCv, clearMessages,
  } = useCvController();
  // Endpoint lưu CV chỉ dành cho ROLE_USER; employer/admin vẫn dùng builder + in PDF.
  const canSave = isAuthenticated && user?.role === 'ROLE_USER';

  const [name, setName] = useState(user?.fullName ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [phone, setPhone] = useState('');
  const [location, setLocation] = useState('');
  const [title, setTitle] = useState('');
  const [portfolio, setPortfolio] = useState('');
  const [summary, setSummary] = useState('');
  const [skills, setSkills] = useState('');
  const [experiences, setExperiences] = useState<CvBuilderExperience[]>([]);
  const [education, setEducation] = useState<CvBuilderEducation[]>([]);
  const [templateId, setTemplateId] = useState('classic');
  const [step, setStep] = useState<'template' | 'builder'>('template');
  const [authNotice, setAuthNotice] = useState(false);
  const [localError, setLocalError] = useState('');
  const [aiContent, setAiContent] = useState('');
  const [aiCvId, setAiCvId] = useState<number | null>(null);
  const [aiBusy, setAiBusy] = useState(false);

  // Khôi phục bản nháp từ localStorage khi tải trang.
  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(CV_STORAGE_KEY);
      if (!stored) return;
      const parsed = JSON.parse(stored);
      if (parsed.name !== undefined) setName(parsed.name);
      if (parsed.email !== undefined) setEmail(parsed.email);
      if (parsed.phone !== undefined) setPhone(parsed.phone);
      if (parsed.location !== undefined) setLocation(parsed.location);
      if (parsed.title !== undefined) setTitle(parsed.title);
      if (parsed.portfolio !== undefined) setPortfolio(parsed.portfolio);
      if (parsed.summary !== undefined) setSummary(parsed.summary);
      if (parsed.skills !== undefined) setSkills(parsed.skills);
      if (Array.isArray(parsed.experiences)) setExperiences(parsed.experiences);
      if (Array.isArray(parsed.education)) setEducation(parsed.education);
      // `template` là khóa cũ trước khi template do admin quản lý.
      if (parsed.templateId) setTemplateId(parsed.templateId);
      else if (parsed.template) setTemplateId(parsed.template);
    } catch {
      // Bỏ qua dữ liệu hỏng.
    }
  }, []);

  // Tự động lưu bản nháp vào localStorage khi có thay đổi.
  useEffect(() => {
    const data = { name, email, phone, location, title, portfolio, summary, skills, experiences, education, templateId };
    try {
      window.localStorage.setItem(CV_STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Bỏ qua nếu localStorage bị chặn.
    }
  }, [name, email, phone, location, title, portfolio, summary, skills, experiences, education, templateId]);

  // Template là API public; lỗi thì controller trả [] và builder dùng fallback tĩnh.
  useEffect(() => {
    let alive = true;
    fetchTemplates().then((list) => {
      if (!alive || list.length === 0) return;
      setTemplateId((current) => (list.some((item) => item.id === current) ? current : list[0].id));
    });
    return () => { alive = false; };
  }, [fetchTemplates]);

  // Chỉ gọi khi đã đăng nhập bằng tài khoản ứng viên để tránh 401/403 trên builder public.
  useEffect(() => {
    if (!canSave) return;
    fetchGeneratedCvs();
  }, [canSave, fetchGeneratedCvs]);

  const templateOptions = templates.length > 0 ? templates : FALLBACK_TEMPLATES;
  const selectedTemplate = templateOptions.find((item) => item.id === templateId) ?? templateOptions[0] ?? FALLBACK_TEMPLATES[0];
  const effectiveTemplateId = selectedTemplate.id;
  const layoutKey = selectedTemplate.layoutKey || 'classic';

  const completion = useMemo(() => {
    const checks = [name, email, title, summary, skills, experiences.some((item) => item.role || item.company), education.some((item) => item.degree || item.school)];
    return Math.round((checks.filter(Boolean).length / checks.length) * 100);
  }, [education, email, experiences, name, skills, summary, title]);

  const updateExperience = (id: string, field: keyof Omit<CvBuilderExperience, 'id'>, value: string) => {
    setExperiences((current) => current.map((item) => item.id === id ? { ...item, [field]: value } : item));
  };

  const updateEducation = (id: string, field: keyof Omit<CvBuilderEducation, 'id'>, value: string) => {
    setEducation((current) => current.map((item) => item.id === id ? { ...item, [field]: value } : item));
  };

  const addExperience = () => setExperiences((current) => [...current, { id: createId(), role: '', company: '', period: '', details: '' }]);
  const addEducation = () => setEducation((current) => [...current, { id: createId(), degree: '', school: '', period: '' }]);
  const printCv = () => window.print();

  const suggestSummary = () => {
    const parts: string[] = [];
    if (title.trim()) parts.push(`Chuyên gia ${title.trim()} với kinh nghiệm thực tiễn trong lĩnh vực.`);
    if (skills.trim()) {
      const skillList = skills.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 5);
      if (skillList.length) parts.push(`Thành thạo ${skillList.join(', ')}.`);
    }
    if (experiences.length > 0) {
      const companies = experiences.map((e) => e.company).filter(Boolean).slice(0, 2);
      if (companies.length) parts.push(`Đã làm việc tại ${companies.join(' và ')}.`);
    }
    if (parts.length === 0) parts.push('Nhập thông tin cá nhân, kỹ năng và kinh nghiệm để nhận gợi ý tóm tắt.');
    setSummary(parts.join(' '));
  };

  const buildData = (): CvBuilderData => ({
    name, email, phone, location, title, portfolio, summary, skills, experiences, education,
  });

  const applyData = (data: CvBuilderData) => {
    setName(data.name ?? '');
    setEmail(data.email ?? '');
    setPhone(data.phone ?? '');
    setLocation(data.location ?? '');
    setTitle(data.title ?? '');
    setPortfolio(data.portfolio ?? '');
    setSummary(data.summary ?? '');
    setSkills(data.skills ?? '');
    setExperiences((Array.isArray(data.experiences) ? data.experiences : []).map((item) => ({ ...item, id: item.id || createId() })));
    setEducation((Array.isArray(data.education) ? data.education : []).map((item) => ({ ...item, id: item.id || createId() })));
  };

  const resetCv = () => {
    if (!window.confirm('Xóa toàn bộ nội dung CV hiện tại?')) return;
    setName(user?.fullName ?? '');
    setEmail(user?.email ?? '');
    setPhone('');
    setLocation('');
    setTitle('');
    setPortfolio('');
    setSummary('');
    setSkills('');
    setExperiences([]);
    setEducation([]);
    setTemplateId('classic');
    setCurrentGeneratedCv(null);
    setAiContent('');
    setAiCvId(null);
    setAuthNotice(false);
    setLocalError('');
    clearMessages();
    try { window.localStorage.removeItem(CV_STORAGE_KEY); } catch { /* ignore */ }
  };

  const handleGenerateAi = async () => {
    setLocalError('');
    clearMessages();
    if (!canSave) {
      if (!isAuthenticated) setAuthNotice(true);
      else setLocalError('Chỉ tài khoản ứng viên mới có thể tạo CV bằng AI. Vui lòng đăng nhập bằng tài khoản ứng viên.');
      return;
    }
    setAuthNotice(false);
    setAiBusy(true);
    const created = await generateCv({
      templateId: effectiveTemplateId,
      title: name.trim() ? `CV - ${name.trim()}` : undefined,
    });
    setAiBusy(false);
    if (created) {
      setCurrentGeneratedCv(created);
      setAiContent(created.content ?? '');
      setAiCvId(created.id);
      setTemplateId(created.templateId);
      setStep('builder');
      await fetchGeneratedCvs();
    }
  };

  const handleSaveAiContent = async () => {
    if (!aiCvId) return;
    setLocalError('');
    clearMessages();
    const ok = await updateGeneratedCvContent(aiCvId, aiContent);
    if (ok) await fetchGeneratedCvs();
  };

  const handleSave = async () => {
    setLocalError('');
    clearMessages();
    if (aiCvId) {
      await handleSaveAiContent();
      return;
    }
    if (!canSave) {
      if (!isAuthenticated) setAuthNotice(true);
      else setLocalError('Chỉ tài khoản ứng viên mới có thể lưu CV. Bạn vẫn có thể dùng trình tạo và in CV.');
      return;
    }
    setAuthNotice(false);
    const payload: GeneratedCvSavePayload = {
      templateId: effectiveTemplateId,
      title: name.trim() ? `CV - ${name.trim()}` : undefined,
      data: buildData(),
    };
    await saveGeneratedCv(payload, currentGeneratedCv?.id);
  };

  const openSavedCv = async (saved: GeneratedCv) => {
    clearMessages();
    setAuthNotice(false);
    setLocalError('');
    if (saved.data) {
      setCurrentGeneratedCv(saved);
      setTemplateId(saved.templateId);
      applyData(saved.data);
      setAiContent('');
      setAiCvId(null);
      setStep('builder');
      return;
    }
    // CV tạo bằng AI: tải chi tiết và mở trình sửa nội dung.
    const detail = await loadGeneratedCv(saved.id);
    const target = detail ?? saved;
    setCurrentGeneratedCv(target);
    setTemplateId(target.templateId);
    setAiContent(target.content ?? '');
    setAiCvId(target.id);
    setStep('builder');
  };

  const removeSavedCv = async (saved: GeneratedCv) => {
    const label = saved.title?.trim() || 'CV này';
    if (!window.confirm(`Xóa "${label}"? Hành động không thể hoàn tác.`)) return;
    setLocalError('');
    clearMessages();
    await deleteGeneratedCv(saved.id);
  };

  const templateLabel = (id: string) => templateOptions.find((item) => item.id === id)?.name ?? id;

  const messages = (
    <>
      {(error || localError) && <Notice tone="error">{error || localError}</Notice>}
      {successMsg && <Notice tone="success">{successMsg}</Notice>}
      {authNotice && (
        <Notice tone="info">
          Bạn cần đăng nhập để lưu CV.{' '}
          <Link to="/login" className="font-bold text-[#604273] underline">Đăng nhập</Link>
          {' '}hoặc{' '}
          <Link to="/register" className="font-bold text-[#604273] underline">tạo tài khoản</Link>.
        </Notice>
      )}
    </>
  );

  if (step === 'template') {
    return (
      <div className="cv-builder-page flex flex-col gap-7">
        <CandidatePageHeader
          crumbs={[{ label: 'Trang chủ', to: isAuthenticated ? '/dashboard' : '/' }, { label: 'Tạo CV' }]}
          title="Chọn mẫu CV của bạn"
          subtitle="Chọn một mẫu CV phù hợp với phong cách và ngành nghề của bạn, sau đó điền thông tin để hoàn thiện."
        />
        {messages}
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {templateOptions.map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => { setTemplateId(option.id); setStep('builder'); clearMessages(); setLocalError(''); setAuthNotice(false); }}
              className="group flex flex-col gap-3 rounded-2xl border border-[#d9d0c3] bg-[#fffdf7] p-5 text-left transition hover:border-[#604273] hover:shadow-lg"
            >
              <div className="relative flex h-64 items-center justify-center overflow-hidden rounded-xl border border-[#d9d0c3] bg-[#eee8de] p-4">
                <TemplateThumbnail layout={option.layoutKey || 'classic'} />
                <div className="absolute inset-0 flex items-center justify-center bg-[#604273]/0 opacity-0 transition group-hover:bg-[#604273]/5 group-hover:opacity-100">
                  <span className="rounded-full bg-[#604273] px-4 py-2 text-xs font-bold text-[#fffdf7] shadow-lg">Chọn mẫu này</span>
                </div>
              </div>
              <div>
                <h3 className="m-0 text-sm font-bold text-[#28212e]">{option.name}</h3>
                <p className="m-0 mt-1 text-xs text-[#6f6675]">{option.description || `Bố cục ${option.layoutKey}`}</p>
              </div>
            </button>
          ))}
        </div>

        <section className={`${CARD} flex flex-col gap-4 border border-[#28212e]/10 p-5 sm:p-6`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="m-0 text-sm font-bold text-[#28212e]">CV của tôi</h2>
              <p className="m-0 mt-1 text-xs leading-5 text-[#6f6675]">Các CV bạn đã lưu trên tài khoản. Mở để chỉnh sửa hoặc xóa khi không cần nữa.</p>
            </div>
            {canSave && (
              <button type="button" onClick={() => { clearMessages(); void fetchGeneratedCvs(); }} className={adminButton('ghost', 'h-9')}>
                <span className={`${ICON} text-[18px]`} aria-hidden="true">refresh</span>Làm mới
              </button>
            )}
          </div>

          {!canSave ? (
            <p className="m-0 rounded-xl bg-[#f3efe6] p-4 text-xs leading-5 text-[#6f6675]">
              {isAuthenticated ? (
                'Chỉ tài khoản ứng viên mới có thể lưu CV. Bạn vẫn có thể dùng trình tạo và in CV.'
              ) : (
                <>
                  <Link to="/login" className="font-bold text-[#604273] underline">Đăng nhập</Link> để lưu CV và xem lại danh sách CV của bạn.
                </>
              )}
            </p>
          ) : loading ? (
            <p className="m-0 text-xs text-[#6f6675]">Đang tải danh sách CV...</p>
          ) : generatedCvs.length === 0 ? (
            <p className="m-0 rounded-xl bg-[#f3efe6] p-4 text-xs leading-5 text-[#6f6675]">Chưa có CV nào được lưu. Chọn một mẫu bên trên để bắt đầu.</p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {generatedCvs.map((saved) => (
                <li key={saved.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#d9d0c3] bg-[#fffdf7] p-3">
                  <div className="min-w-0">
                    <p className="m-0 truncate text-xs font-bold text-[#28212e]">{saved.title || `CV #${saved.id}`}</p>
                    <p className="m-0 mt-1 text-[11px] text-[#6f6675]">
                      {templateLabel(saved.templateId)} · Cập nhật {fmtServer(saved.updatedAt, 'datetime')}
                      {!saved.data && ' · CV tạo bằng AI'}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => { void openSavedCv(saved); }}
                      className={adminButton('soft', 'h-9')}
                    >
                      <span className={`${ICON} text-[18px]`} aria-hidden="true">edit</span>Mở
                    </button>
                    <button
                      type="button"
                      onClick={() => { void removeSavedCv(saved); }}
                      className="inline-flex h-9 items-center gap-1 rounded-lg border-0 bg-transparent px-2 text-xs font-semibold text-[#ad493b] transition hover:bg-[#f9d9d0]"
                    >
                      <span className={`${ICON} text-[18px]`} aria-hidden="true">delete</span>Xóa
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#604273]/15 bg-[#e9dff0]/55 p-4 text-xs leading-5 text-[#514957]">
          <p className="m-0"><span className="font-bold text-[#604273]">Mẹo:</span> Bạn có thể thay đổi mẫu CV bất kỳ lúc nào trong quá trình tạo. Đăng nhập để lưu CV hoặc tạo CV bằng AI từ mẫu đã chọn.</p>
          <button type="button" onClick={() => { void handleGenerateAi(); }} disabled={loading || aiBusy} className={adminButton('primary', 'h-9 disabled:opacity-50')}>
            <span className={`${ICON} text-[16px]`} aria-hidden="true">auto_awesome</span>{aiBusy ? 'Đang tạo...' : 'Tạo CV bằng AI'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="cv-builder-page flex flex-col gap-7">
      <CandidatePageHeader
        crumbs={[{ label: 'Trang chủ', to: isAuthenticated ? '/dashboard' : '/' }, { label: 'Tạo CV' }]}
        title="Tạo CV của bạn"
        subtitle="Điền thông tin, xem bản xem trước cập nhật tức thì và in hoặc lưu thành PDF khi đã sẵn sàng."
        status={(
          <span className="inline-flex items-center gap-2 rounded-full bg-[#e7f4b7] px-3 py-2 text-xs font-semibold text-[#39431b]">
            <span className="size-2 rounded-full bg-[#604273]" aria-hidden="true" />
            {currentGeneratedCv ? `Đang sửa · ${currentGeneratedCv.title || 'CV đã lưu'}` : `Bản nháp · hoàn thiện ${completion}%`}
          </span>
        )}
        actions={(
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setStep('template')} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#d9d0c3] bg-[#fffdf7] px-3 text-xs font-bold text-[#514957] transition hover:bg-[#e9dff0]">
              <span className={`${ICON} text-base`} aria-hidden="true">palette</span>Đổi mẫu
            </button>
            <button type="button" onClick={() => { void handleGenerateAi(); }} disabled={loading || aiBusy} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#604273]/20 bg-[#e9dff0]/60 px-3 text-xs font-bold text-[#604273] transition hover:bg-[#e9dff0] disabled:opacity-50">
              <span className={`${ICON} text-base`} aria-hidden="true">auto_awesome</span>{aiBusy ? 'Đang tạo...' : 'Tạo bằng AI'}
            </button>
            <button type="button" onClick={resetCv} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#ad493b]/20 bg-[#f9d9d0]/40 px-3 text-xs font-bold text-[#ad493b] transition hover:bg-[#f9d9d0]">
              <span className={`${ICON} text-base`} aria-hidden="true">delete</span>Xóa CV
            </button>
            <div className="flex items-center gap-1 rounded-xl border border-[#d9d0c3] bg-[#fffdf7] p-1">
              {templateOptions.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setTemplateId(option.id)}
                  title={option.description || option.name}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    effectiveTemplateId === option.id
                      ? 'bg-[#604273] text-[#fffdf7] shadow-sm'
                      : 'text-[#514957] hover:bg-[#e9dff0]'
                  }`}
                >
                  {option.name}
                </button>
              ))}
            </div>
            <button type="button" onClick={() => { void handleSave(); }} disabled={loading} className={adminButton('primary', 'h-11 disabled:opacity-50')}>
              <span className={`${ICON} text-[18px]`} aria-hidden="true">save</span>
              {loading ? 'Đang lưu...' : currentGeneratedCv ? 'Cập nhật CV' : 'Lưu CV'}
            </button>
            <button type="button" onClick={printCv} className={adminButton('primary', 'h-11')}>
              <span className={`${ICON} text-[18px]`} aria-hidden="true">print</span>
              In / lưu PDF
            </button>
          </div>
        )}
      />
      {messages}

      <div className="cv-builder-layout grid items-start gap-6 xl:grid-cols-[minmax(0,0.9fr)_minmax(500px,1.1fr)]">
        <div className="cv-builder-form flex min-w-0 flex-col gap-4">
          {aiCvId && (
            <section className={`${CARD} flex flex-col gap-4 border border-[#604273]/20 p-5 sm:p-6`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="m-0 text-sm font-bold text-[#28212e]">Nội dung CV (AI tạo)</h2>
                  <p className="m-0 mt-1 text-xs leading-5 text-[#6f6675]">CV này được AI tạo từ mẫu. Bạn có thể chỉnh nội dung và lưu lại.</p>
                </div>
                <button type="button" onClick={() => { void handleSaveAiContent(); }} disabled={loading} className={adminButton('primary', 'h-9 disabled:opacity-50')}>
                  <span className={`${ICON} text-[16px]`} aria-hidden="true">save</span>{loading ? 'Đang lưu...' : 'Lưu nội dung'}
                </button>
              </div>
              <textarea
                className={`${adminInputClass} min-h-[360px] resize-y bg-[#fffdf7] font-mono text-xs leading-6`}
                value={aiContent}
                onChange={(e) => setAiContent(e.target.value)}
                placeholder="Nội dung CV do AI tạo sẽ hiển thị ở đây..."
              />
            </section>
          )}
          <section className={`${CARD} flex flex-col gap-5 border border-[#28212e]/10 p-5 sm:p-6`}>
            <SectionTitle number="01" title="Thông tin liên hệ" description="Giúp nhà tuyển dụng biết cách kết nối với bạn." />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="cv-name" label="Họ và tên" value={name} onChange={setName} placeholder="Nguyễn Minh An" />
              <Field id="cv-title" label="Vị trí mong muốn" value={title} onChange={setTitle} placeholder="Product Designer" />
              <Field id="cv-email" label="Email" value={email} onChange={setEmail} placeholder="ban@email.com" type="email" />
              <Field id="cv-phone" label="Số điện thoại" value={phone} onChange={setPhone} placeholder="090 123 4567" type="tel" />
              <Field id="cv-location" label="Thành phố" value={location} onChange={setLocation} placeholder="TP. Hồ Chí Minh" />
              <Field id="cv-portfolio" label="Portfolio / LinkedIn" value={portfolio} onChange={setPortfolio} placeholder="linkedin.com/in/ten-ban" />
            </div>
          </section>

          <section className={`${CARD} flex flex-col gap-5 border border-[#28212e]/10 p-5 sm:p-6`}>
            <SectionTitle number="02" title="Giới thiệu" description="Tóm tắt thế mạnh và hướng đi nghề nghiệp trong vài câu." />
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="cv-summary" className="flex flex-col gap-2 text-xs font-semibold text-[#514957]">
                Tóm tắt chuyên môn
              </label>
              <button type="button" onClick={suggestSummary} className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-[#604273]/20 bg-[#e9dff0]/60 px-2.5 text-[11px] font-bold text-[#604273] transition hover:bg-[#e9dff0]">
                <span className={`${ICON} text-sm`} aria-hidden="true">auto_awesome</span>Gợi ý
              </button>
            </div>
            <textarea
              id="cv-summary"
              className={`${adminInputClass} min-h-32 resize-y bg-[#fffdf7]`}
              value={summary}
              onChange={(event) => setSummary(event.target.value)}
              placeholder="Ví dụ: Nhà thiết kế sản phẩm với 4 năm biến những quy trình phức tạp thành trải nghiệm số rõ ràng, dễ dùng..."
            />
          </section>

          <section className={`${CARD} flex flex-col gap-5 border border-[#28212e]/10 p-5 sm:p-6`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <SectionTitle number="03" title="Kinh nghiệm" description="Ưu tiên thành tựu và tác động thay vì chỉ liệt kê nhiệm vụ." />
              <button type="button" onClick={addExperience} className={adminButton('ghost', 'h-10 shrink-0')}>
                <span className={`${ICON} text-[18px]`} aria-hidden="true">add</span>Thêm
              </button>
            </div>
            {experiences.length === 0 && <p className="m-0 rounded-xl bg-[#f3efe6] p-4 text-xs leading-5 text-[#6f6675]">Chưa có mục kinh nghiệm. Nhấn “Thêm” để bắt đầu, hoặc bỏ qua nếu bạn mới vào nghề.</p>}
            {experiences.map((item, index) => (
              <fieldset key={item.id} className="flex min-w-0 flex-col gap-4 rounded-xl border border-[#d9d0c3] p-4">
                <legend className="px-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#604273]">Kinh nghiệm {index + 1}</legend>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field id={`experience-role-${item.id}`} label="Chức danh" value={item.role} onChange={(value) => updateExperience(item.id, 'role', value)} placeholder="Senior Product Designer" />
                  <Field id={`experience-company-${item.id}`} label="Công ty" value={item.company} onChange={(value) => updateExperience(item.id, 'company', value)} placeholder="Công ty / tổ chức" />
                  <Field id={`experience-period-${item.id}`} label="Thời gian" value={item.period} onChange={(value) => updateExperience(item.id, 'period', value)} placeholder="2022 — Hiện tại" />
                </div>
                <label htmlFor={`experience-details-${item.id}`} className="flex flex-col gap-2 text-xs font-semibold text-[#514957]">
                  Thành tựu / mô tả
                  <textarea id={`experience-details-${item.id}`} className={`${adminInputClass} min-h-24 resize-y bg-[#fffdf7]`} value={item.details} onChange={(event) => updateExperience(item.id, 'details', event.target.value)} placeholder="Mô tả kết quả nổi bật, mỗi ý một dòng." />
                </label>
                <button type="button" aria-label={`Xóa kinh nghiệm ${index + 1}`} onClick={() => setExperiences((current) => current.filter((entry) => entry.id !== item.id))} className="self-start rounded-lg border-0 bg-transparent px-2 py-1 text-xs font-semibold text-[#ad493b] hover:bg-[#f9d9d0]">Xóa mục</button>
              </fieldset>
            ))}
          </section>

          <section className={`${CARD} flex flex-col gap-5 border border-[#28212e]/10 p-5 sm:p-6`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <SectionTitle number="04" title="Học vấn" description="Bằng cấp, chuyên ngành hoặc chương trình đào tạo liên quan." />
              <button type="button" onClick={addEducation} className={adminButton('ghost', 'h-10 shrink-0')}>
                <span className={`${ICON} text-[18px]`} aria-hidden="true">add</span>Thêm
              </button>
            </div>
            {education.length === 0 && <p className="m-0 rounded-xl bg-[#f3efe6] p-4 text-xs leading-5 text-[#6f6675]">Thêm học vấn nếu phù hợp với vị trí bạn đang ứng tuyển.</p>}
            {education.map((item, index) => (
              <fieldset key={item.id} className="flex min-w-0 flex-col gap-4 rounded-xl border border-[#d9d0c3] p-4">
                <legend className="px-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#604273]">Học vấn {index + 1}</legend>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field id={`education-degree-${item.id}`} label="Bằng cấp / chuyên ngành" value={item.degree} onChange={(value) => updateEducation(item.id, 'degree', value)} placeholder="Cử nhân Thiết kế đồ họa" />
                  <Field id={`education-school-${item.id}`} label="Trường / đơn vị" value={item.school} onChange={(value) => updateEducation(item.id, 'school', value)} placeholder="Đại học Kiến trúc" />
                  <Field id={`education-period-${item.id}`} label="Thời gian" value={item.period} onChange={(value) => updateEducation(item.id, 'period', value)} placeholder="2018 — 2022" />
                </div>
                <button type="button" aria-label={`Xóa học vấn ${index + 1}`} onClick={() => setEducation((current) => current.filter((entry) => entry.id !== item.id))} className="self-start rounded-lg border-0 bg-transparent px-2 py-1 text-xs font-semibold text-[#ad493b] hover:bg-[#f9d9d0]">Xóa mục</button>
              </fieldset>
            ))}
          </section>

          <section className={`${CARD} flex flex-col gap-5 border border-[#28212e]/10 p-5 sm:p-6`}>
            <SectionTitle number="05" title="Kỹ năng" description="Tách từng kỹ năng bằng dấu phẩy để trình bày thành danh sách gọn gàng." />
            <label htmlFor="cv-skills" className="flex flex-col gap-2 text-xs font-semibold text-[#514957]">
              Kỹ năng chuyên môn
              <textarea id="cv-skills" className={`${adminInputClass} min-h-24 resize-y bg-[#fffdf7]`} value={skills} onChange={(event) => setSkills(event.target.value)} placeholder="Figma, Nghiên cứu người dùng, Prototyping, Design systems" />
            </label>
          </section>

          <div className="rounded-xl border border-[#604273]/15 bg-[#e9dff0]/55 p-4 text-xs leading-5 text-[#514957]">
            <span className="font-bold text-[#604273]">Mẹo nhỏ:</span> Dùng số liệu cụ thể để làm nổi bật kết quả. Bản nháp được tự động lưu trong trình duyệt; đăng nhập để lưu CV vào tài khoản. Hãy in hoặc lưu PDF trước khi chia sẻ.
          </div>
        </div>

        <aside className="cv-builder-preview-wrap min-w-0 xl:sticky xl:top-24">
          <section className={`${CARD} cv-builder-preview overflow-hidden border border-[#28212e]/10 shadow-[0_14px_45px_rgba(40,33,46,0.09)]`} aria-label="Bản xem trước CV">
            <div className="cv-builder-preview-toolbar flex flex-wrap items-center justify-between gap-3 border-b border-[#28212e]/10 bg-[#fffdf7] px-5 py-4">
              <div>
                <p className="m-0 font-mono text-[9px] font-bold uppercase tracking-[0.16em] text-[#ee795f]">Live preview / A4</p>
                <h2 className="m-0 mt-1 text-sm font-bold text-[#28212e]">Bản xem trước</h2>
              </div>
              <button type="button" onClick={printCv} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#604273]/20 bg-[#e9dff0]/60 px-3 text-xs font-bold text-[#604273] transition hover:bg-[#e9dff0]">
                <span className={`${ICON} text-base`} aria-hidden="true">picture_as_pdf</span>Tạo PDF
              </button>
            </div>

            <article className={`cv-builder-preview-sheet mx-auto min-h-[700px] max-w-[760px] bg-[#fffdf7] p-6 sm:p-9 lg:p-10 cv-template-${layoutKey}`} aria-label="Bản xem trước CV được cập nhật theo nội dung biểu mẫu">
              {aiCvId ? (
                <div className="whitespace-pre-wrap text-xs leading-6 text-[#514957]">{aiContent || 'Nội dung CV do AI tạo sẽ hiển thị ở đây.'}</div>
              ) : (<>
              <header className="cv-resume-header border-b-2 border-[#604273] pb-5">
                <p className="m-0 font-mono text-[9px] font-bold uppercase tracking-[0.2em] text-[#ee795f]">Career profile / Vietnam</p>
                <h1 className="mt-3 break-words text-3xl font-bold leading-tight tracking-[-0.045em] text-[#28212e] sm:text-4xl">{name.trim() || 'Tên của bạn'}</h1>
                <p className="mt-2 text-base font-semibold text-[#604273]">{title.trim() || 'Vị trí nghề nghiệp'}</p>
                <div className="cv-resume-contact mt-4 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[10px] leading-5 text-[#6f6675]">
                  {email && <span>{email}</span>}
                  {phone && <span>{phone}</span>}
                  {location && <span>{location}</span>}
                  {portfolio && <span className="break-all">{portfolio}</span>}
                  {!email && !phone && !location && !portfolio && <span>Thông tin liên hệ sẽ hiển thị tại đây</span>}
                </div>
              </header>

              <div className="cv-resume-body">
                <div className="cv-resume-main">
              {summary.trim() && (
                <section className="cv-builder-print-section cv-section-summary mt-6">
                  <h2 className="mb-2 font-mono text-[10px] font-bold uppercase tracking-[0.17em] text-[#604273]">Hồ sơ</h2>
                  <p className="m-0 whitespace-pre-line text-xs leading-6 text-[#514957]">{summary}</p>
                </section>
              )}
              {!summary.trim() && (
                <section className="cv-resume-placeholder mt-6">
                  <h2>Giới thiệu</h2>
                  <p>Tóm tắt ngắn về chuyên môn và điểm mạnh của bạn.</p>
                </section>
              )}

              {experiences.some((item) => item.role || item.company || item.details) && (
                <section className="cv-builder-print-section cv-section-experience mt-6">
                  <h2 className="mb-3 font-mono text-[10px] font-bold uppercase tracking-[0.17em] text-[#604273]">Kinh nghiệm</h2>
                  <div className="flex flex-col gap-4">
                    {experiences.filter((item) => item.role || item.company || item.details).map((item) => (
                      <div key={item.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                        <div>
                          <h3 className="m-0 text-sm font-bold text-[#28212e]">{item.role || 'Vị trí'}</h3>
                          <p className="m-0 mt-1 text-xs font-semibold text-[#6f6675]">{item.company}</p>
                          {item.details && <p className="m-0 mt-2 whitespace-pre-line text-xs leading-5 text-[#514957]">{item.details}</p>}
                        </div>
                        {item.period && <span className="text-right font-mono text-[9px] text-[#6f6675]">{item.period}</span>}
                      </div>
                    ))}
                  </div>
                </section>
              )}
              {!experiences.some((item) => item.role || item.company || item.details) && (
                <section className="cv-resume-placeholder mt-6">
                  <h2>Kinh nghiệm</h2>
                  <p>Vị trí · Công ty · Thành tựu nổi bật</p>
                </section>
              )}

                </div>
                <div className="cv-resume-side">
              {education.some((item) => item.degree || item.school) && (
                <section className="cv-builder-print-section cv-section-education mt-6">
                  <h2 className="mb-3 font-mono text-[10px] font-bold uppercase tracking-[0.17em] text-[#604273]">Học vấn</h2>
                  <div className="flex flex-col gap-3">
                    {education.filter((item) => item.degree || item.school).map((item) => (
                      <div key={item.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                        <div>
                          <h3 className="m-0 text-xs font-bold text-[#28212e]">{item.degree}</h3>
                          <p className="m-0 mt-1 text-xs text-[#6f6675]">{item.school}</p>
                        </div>
                        {item.period && <span className="text-right font-mono text-[9px] text-[#6f6675]">{item.period}</span>}
                      </div>
                    ))}
                  </div>
                </section>
              )}
              {!education.some((item) => item.degree || item.school) && (
                <section className="cv-resume-placeholder mt-6">
                  <h2>Học vấn</h2>
                  <p>Bằng cấp · Trường học</p>
                </section>
              )}

              {skills.split(',').map((skill) => skill.trim()).filter(Boolean).length > 0 && (
                <section className="cv-builder-print-section cv-section-skills mt-6">
                  <h2 className="mb-3 font-mono text-[10px] font-bold uppercase tracking-[0.17em] text-[#604273]">Kỹ năng</h2>
                  <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
                    {skills.split(',').map((skill) => skill.trim()).filter(Boolean).map((skill, index) => (
                      <li key={`${skill}-${index}`} className="rounded-full bg-[#f3efe6] px-2.5 py-1 text-[10px] font-semibold text-[#514957]">{skill}</li>
                    ))}
                  </ul>
                </section>
              )}
              {!skills.split(',').some((skill) => skill.trim()) && (
                <section className="cv-resume-placeholder mt-6">
                  <h2>Kỹ năng</h2>
                  <p>Liệt kê các kỹ năng phù hợp với công việc.</p>
                </section>
              )}

                </div>
              </div>
              {completion === 0 && (
                <div className="cv-resume-empty mt-8 rounded-xl border border-dashed border-[#d9d0c3] p-5 text-center text-xs leading-5 text-[#6f6675]">
                  Điền thông tin ở bên trái để bắt đầu dựng CV của bạn.
                </div>
              )}
              </>)}
              <footer className="mt-8 border-t border-[#d9d0c3] pt-3 font-mono text-[8px] uppercase tracking-[0.14em] text-[#9a919f]">AI Interview · Career Lab</footer>
            </article>
          </section>
        </aside>
      </div>

      <div className="cv-builder-page-links flex flex-wrap items-center justify-between gap-3 border-t border-[#28212e]/10 pt-5 text-xs text-[#6f6675]">
        <Link to="/cv-analyzer" className="inline-flex items-center gap-2 font-semibold text-[#604273] no-underline hover:underline">
          <span className={`${ICON} text-base`} aria-hidden="true">fact_check</span>Đã có CV? Phân tích với AI
        </Link>
        <span>Hãy kiểm tra thông tin trước khi chia sẻ với nhà tuyển dụng.</span>
      </div>
    </div>
  );
};

export default CvBuilderPage;
