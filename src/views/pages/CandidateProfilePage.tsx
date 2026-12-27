/**
 * Màn "Hồ sơ cá nhân & CV Ứng viên" — route /my-profile, shell CandidateLayout.
 *
 * Luồng dữ liệu thật: GET/PUT hồ sơ ứng viên qua `useCandidateController`
 * (skills CSV, experienceYears, summary, careerGoal, cvFileName, openToWork,
 * workExperiences, educations, certifications) + GET /api/user/profile cho SĐT/avatar
 * + PUT/DELETE /api/user/avatar cho ảnh đại diện.
 *
 * "Độ hoàn thiện" là % đếm trên field thật, không phải điểm AI.
 * Gợi ý kỹ năng lấy từ nhu cầu kỹ năng thật của danh mục vị trí (GET /positions/market).
 * Lượt xem hồ sơ tăng khi nhà tuyển dụng/quản trị viên mở chi tiết đơn ứng tuyển.
 * Mẹo hoàn thiện hồ sơ được suy ra từ các mục còn trống, không dùng số liệu giả.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import AuthService from '../../services/auth.service';
import ProgramService from '../../services/program.service';
import { useCandidateController } from '../../controllers/useCandidateController';
import { useAuth } from '../../context/AuthContext';
import { SelfProfile } from '../../models/Api.model';
import {
  CandidateCertification, CandidateEducation, CandidateWorkExperience, MarketSkillDemand,
} from '../../models/Program.model';
import {
  ICON, adminButton, adminInputClass, errorText, initialsOf, timeAgo,
} from '../components/adminKit';
import { CARD, CandidatePageHeader, SOFT } from '../components/candidateKit';

const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
const AVATAR_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

const readFileAsDataUrl = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result ?? ''));
  reader.onerror = () => reject(new Error('Không đọc được tệp ảnh'));
  reader.readAsDataURL(file);
});

const csvToList = (value: string) => value.split(',').map(s => s.trim()).filter(Boolean);
const listToCsv = (list: string[]) => Array.from(new Set(list)).join(', ');
const normSkill = (value: string) => value.trim().toLowerCase();

const label2 = 'text-ds-label-md text-slate-900';
const boxInput = `${adminInputClass} bg-slate-50 border-transparent`;

type WorkDraft = Required<Pick<CandidateWorkExperience, 'role' | 'company' | 'startDate'>> & {
  endDate: string; description: string;
};
type EducationDraft = { degree: string; school: string; period: string; description: string };
type CertificationDraft = { name: string; issuer: string; issuedAt: string };

const emptyWork = (): WorkDraft => ({ role: '', company: '', startDate: '', endDate: '', description: '' });
const emptyEducation = (): EducationDraft => ({ degree: '', school: '', period: '', description: '' });
const emptyCertification = (): CertificationDraft => ({ name: '', issuer: '', issuedAt: '' });

const SectionHead: React.FC<{
  icon: string; iconClass: string; title: string; description?: string; right?: React.ReactNode;
}> = ({ icon, iconClass, title, description, right }) => (
  <div className="flex flex-wrap items-start justify-between gap-space-sm border-b border-surface-container-high pb-space-sm">
    <div className="flex min-w-0 items-center gap-space-sm">
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${iconClass}`}>
        <span className={`${ICON} text-[18px]`}>{icon}</span>
      </span>
      <div className="min-w-0">
        <h2 className="text-ds-headline-md text-slate-900">{title}</h2>
        {description && <p className="text-ds-body-sm text-slate-600">{description}</p>}
      </div>
    </div>
    {right}
  </div>
);

const ReadonlyBox: React.FC<{ label: string; value: string; hint?: string }> = ({ label, value, hint }) => (
  <div className="flex flex-col gap-space-xs">
    <span className={label2}>{label}</span>
    <div className="flex h-10 items-center gap-2 rounded-lg border border-slate-200/50 bg-slate-50 px-space-md text-ds-body-md text-slate-600">
      <span className="truncate">{value || 'Chưa có'}</span>
      <span className={`${ICON} ml-auto shrink-0 text-[16px]`}>lock</span>
    </div>
    {hint && <span className="text-ds-body-sm text-slate-400">{hint}</span>}
  </div>
);

const EntryActions: React.FC<{ onEdit: () => void; onDelete: () => void; label: string }> = ({ onEdit, onDelete, label }) => (
  <span className="flex shrink-0 items-center gap-1">
    <button
      type="button"
      title="Sửa"
      aria-label={`Sửa ${label}`}
      onClick={onEdit}
      className="rounded-lg p-1.5 text-slate-600 transition-colors hover:bg-slate-200 hover:text-primary"
    >
      <span className={`${ICON} text-[18px]`}>edit</span>
    </button>
    <button
      type="button"
      title="Xóa"
      aria-label={`Xóa ${label}`}
      onClick={onDelete}
      className="rounded-lg p-1.5 text-slate-600 transition-colors hover:bg-red-100 hover:text-error"
    >
      <span className={`${ICON} text-[18px]`}>delete</span>
    </button>
  </span>
);

const EditorActions: React.FC<{ onCancel: () => void; onSave: () => void }> = ({ onCancel, onSave }) => (
  <div className="flex flex-wrap items-center justify-end gap-space-sm">
    <button type="button" onClick={onCancel} className={adminButton('ghost', 'h-9')}>Hủy</button>
    <button type="button" onClick={onSave} className={adminButton('primary', 'h-9')}>
      <span className={`${ICON} text-[18px]`}>check</span>
      Lưu vào danh sách
    </button>
  </div>
);

const CandidateProfilePage = () => {
  const { user } = useAuth();
  const { profile, loading, error, successMsg, fetchProfile, updateProfile, clearMessages } =
    useCandidateController();

  const [skills, setSkills] = useState('');
  const [experienceYears, setExperienceYears] = useState('0');
  const [summary, setSummary] = useState('');
  const [careerGoal, setCareerGoal] = useState('');
  const [cvFileName, setCvFileName] = useState('');
  const [newSkill, setNewSkill] = useState('');
  const [openToWork, setOpenToWork] = useState(true);
  const [saving, setSaving] = useState(false);

  const [workExperiences, setWorkExperiences] = useState<CandidateWorkExperience[]>([]);
  const [educations, setEducations] = useState<CandidateEducation[]>([]);
  const [certifications, setCertifications] = useState<CandidateCertification[]>([]);

  const [workDraft, setWorkDraft] = useState<WorkDraft | null>(null);
  const [workEditIndex, setWorkEditIndex] = useState<number | null>(null);
  const [workError, setWorkError] = useState('');
  const [eduDraft, setEduDraft] = useState<EducationDraft | null>(null);
  const [eduEditIndex, setEduEditIndex] = useState<number | null>(null);
  const [eduError, setEduError] = useState('');
  const [certDraft, setCertDraft] = useState<CertificationDraft | null>(null);
  const [certEditIndex, setCertEditIndex] = useState<number | null>(null);
  const [certError, setCertError] = useState('');

  const [marketSkills, setMarketSkills] = useState<MarketSkillDemand[]>([]);
  const [marketLoading, setMarketLoading] = useState(true);
  const [marketError, setMarketError] = useState('');

  const [self, setSelf] = useState<SelfProfile | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarMsg, setAvatarMsg] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const avatarInput = useRef<HTMLInputElement>(null);

  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  useEffect(() => {
    if (user?.role === 'ROLE_USER') void fetchProfile();
  }, [fetchProfile, user]);

  useEffect(() => {
    if (profile) {
      setSkills(profile.skills || '');
      setExperienceYears(String(profile.experienceYears ?? 0));
      setSummary(profile.summary || '');
      setCareerGoal(profile.careerGoal || '');
      setCvFileName(profile.cvFileName || '');
      setOpenToWork(profile.openToWork !== false);
      setWorkExperiences(profile.workExperiences ?? []);
      setEducations(profile.educations ?? []);
      setCertifications(profile.certifications ?? []);
    }
  }, [profile]);

  useEffect(() => {
    AuthService.getSelfProfile()
      .then(res => {
        if (!alive.current) return;
        setSelf(res.data);
        setAvatarUrl(res.data.avatar ?? null);
      })
      .catch(() => { /* SĐT chỉ đọc: thiếu thì màn vẫn dùng được */ });
  }, []);

  useEffect(() => {
    if (user?.role !== 'ROLE_USER') return;
    let cancelled = false;
    setMarketLoading(true);
    setMarketError('');
    ProgramService.getPositionMarket(50)
      .then(res => {
        if (!cancelled) setMarketSkills(res.data.data?.skills ?? []);
      })
      .catch(() => {
        if (!cancelled) setMarketError('Không tải được gợi ý kỹ năng từ danh mục vị trí.');
      })
      .finally(() => {
        if (!cancelled) setMarketLoading(false);
      });
    return () => { cancelled = true; };
  }, [user]);

  const skillList = useMemo(() => csvToList(skills), [skills]);

  const skillSuggestions = useMemo(() => {
    const owned = new Set(skillList.map(normSkill));
    return marketSkills
      .filter(item => item.skillName && !owned.has(normSkill(item.skillName)))
      .slice(0, 5);
  }, [marketSkills, skillList]);

  const completenessChecks = useMemo(() => [
    summary.trim().length > 0,
    skillList.length >= 3,
    Number(experienceYears) > 0,
    careerGoal.trim().length > 0,
    cvFileName.trim().length > 0,
    (self?.phone ?? '').trim().length > 0,
    workExperiences.length > 0,
    educations.length + certifications.length > 0,
  ], [careerGoal, certifications.length, cvFileName, educations.length, experienceYears, self, skillList.length, summary, workExperiences.length]);

  const completeness = useMemo(() => {
    const done = completenessChecks.filter(Boolean).length;
    return Math.round((done / completenessChecks.length) * 100);
  }, [completenessChecks]);

  const missingProfileItems = useMemo(() => {
    const missing: string[] = [];
    if (!summary.trim()) missing.push('tóm tắt năng lực');
    if (skillList.length < 3) missing.push('ít nhất 3 kỹ năng');
    if (!(Number(experienceYears) > 0)) missing.push('số năm kinh nghiệm');
    if (!careerGoal.trim()) missing.push('mục tiêu nghề nghiệp');
    if (!cvFileName.trim()) missing.push('tên file CV');
    if (workExperiences.length === 0) missing.push('kinh nghiệm làm việc');
    if (educations.length + certifications.length === 0) missing.push('học vấn hoặc chứng chỉ');
    return missing;
  }, [careerGoal, certifications.length, cvFileName, educations.length, experienceYears, skillList.length, summary, workExperiences.length]);

  const addSkills = useCallback((values: string[]) => {
    setSkills(prev => listToCsv([...csvToList(prev), ...values]));
  }, []);

  const addSkill = useCallback(() => {
    const value = newSkill.trim();
    if (!value) return;
    addSkills([value]);
    setNewSkill('');
  }, [addSkills, newSkill]);

  const removeSkill = useCallback((name: string) => {
    setSkills(prev => csvToList(prev).filter(s => s !== name).join(', '));
  }, []);

  const addAllSuggestions = () => addSkills(skillSuggestions.map(item => item.skillName));

  const openNewWork = () => {
    setWorkDraft(emptyWork());
    setWorkEditIndex(null);
    setWorkError('');
  };
  const openEditWork = (index: number) => {
    const item = workExperiences[index];
    setWorkDraft({
      role: item.role ?? '',
      company: item.company ?? '',
      startDate: item.startDate ?? '',
      endDate: item.endDate ?? '',
      description: item.description ?? '',
    });
    setWorkEditIndex(index);
    setWorkError('');
  };
  const closeWorkDraft = () => {
    setWorkDraft(null);
    setWorkEditIndex(null);
    setWorkError('');
  };
  const submitWorkDraft = () => {
    if (!workDraft) return;
    if (!workDraft.role.trim() || !workDraft.company.trim() || !workDraft.startDate.trim()) {
      setWorkError('Nhập đủ vị trí, công ty và thời gian bắt đầu.');
      return;
    }
    const clean: WorkDraft = {
      role: workDraft.role.trim(),
      company: workDraft.company.trim(),
      startDate: workDraft.startDate.trim(),
      endDate: workDraft.endDate.trim(),
      description: workDraft.description.trim(),
    };
    setWorkExperiences(prev => (workEditIndex == null
      ? [...prev, clean]
      : prev.map((item, i) => (i === workEditIndex ? clean : item))));
    closeWorkDraft();
  };

  const openNewEducation = () => {
    setEduDraft(emptyEducation());
    setEduEditIndex(null);
    setEduError('');
  };
  const openEditEducation = (index: number) => {
    const item = educations[index];
    setEduDraft({
      degree: item.degree ?? '',
      school: item.school ?? '',
      period: item.period ?? '',
      description: item.description ?? '',
    });
    setEduEditIndex(index);
    setEduError('');
  };
  const closeEduDraft = () => {
    setEduDraft(null);
    setEduEditIndex(null);
    setEduError('');
  };
  const submitEduDraft = () => {
    if (!eduDraft) return;
    if (!eduDraft.degree.trim() || !eduDraft.school.trim()) {
      setEduError('Nhập đủ tên bằng cấp/chuyên ngành và trường.');
      return;
    }
    const clean: EducationDraft = {
      degree: eduDraft.degree.trim(),
      school: eduDraft.school.trim(),
      period: eduDraft.period.trim(),
      description: eduDraft.description.trim(),
    };
    setEducations(prev => (eduEditIndex == null
      ? [...prev, clean]
      : prev.map((item, i) => (i === eduEditIndex ? clean : item))));
    closeEduDraft();
  };

  const openNewCertification = () => {
    setCertDraft(emptyCertification());
    setCertEditIndex(null);
    setCertError('');
  };
  const openEditCertification = (index: number) => {
    const item = certifications[index];
    setCertDraft({
      name: item.name ?? '',
      issuer: item.issuer ?? '',
      issuedAt: item.issuedAt ?? '',
    });
    setCertEditIndex(index);
    setCertError('');
  };
  const closeCertDraft = () => {
    setCertDraft(null);
    setCertEditIndex(null);
    setCertError('');
  };
  const submitCertDraft = () => {
    if (!certDraft) return;
    if (!certDraft.name.trim()) {
      setCertError('Nhập tên chứng chỉ.');
      return;
    }
    const clean: CertificationDraft = {
      name: certDraft.name.trim(),
      issuer: certDraft.issuer.trim(),
      issuedAt: certDraft.issuedAt.trim(),
    };
    setCertifications(prev => (certEditIndex == null
      ? [...prev, clean]
      : prev.map((item, i) => (i === certEditIndex ? clean : item))));
    closeCertDraft();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    clearMessages();
    setSaving(true);
    const ok = await updateProfile({
      skills: listToCsv(skillList),
      experienceYears: Number(experienceYears) || 0,
      summary,
      careerGoal,
      cvFileName: cvFileName.trim(),
      openToWork,
      workExperiences,
      educations,
      certifications,
    });
    if (alive.current) {
      setSaving(false);
      if (ok) {
        closeWorkDraft();
        closeEduDraft();
        closeCertDraft();
      }
    }
  };

  const onAvatarPick = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!AVATAR_TYPES.includes(file.type)) {
      setAvatarMsg({ kind: 'error', text: 'Chỉ nhận ảnh PNG, JPG hoặc WEBP.' });
      return;
    }
    if (file.size > AVATAR_MAX_BYTES) {
      setAvatarMsg({ kind: 'error', text: `Ảnh vượt giới hạn ${(AVATAR_MAX_BYTES / (1024 * 1024)).toFixed(0)}MB.` });
      return;
    }
    setAvatarBusy(true);
    setAvatarMsg(null);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const res = await AuthService.uploadAvatar(dataUrl);
      if (!alive.current) return;
      setAvatarUrl(dataUrl);
      setAvatarMsg({ kind: 'success', text: res.data.message ?? 'Đã cập nhật ảnh đại diện' });
    } catch (err) {
      if (alive.current) setAvatarMsg({ kind: 'error', text: errorText(err, 'Không tải được ảnh lên.') });
    } finally {
      if (alive.current) setAvatarBusy(false);
    }
  }, []);

  const removeAvatar = useCallback(async () => {
    setAvatarBusy(true);
    setAvatarMsg(null);
    try {
      const res = await AuthService.deleteAvatar();
      if (!alive.current) return;
      setAvatarUrl(null);
      setAvatarMsg({ kind: 'success', text: res.data.message ?? 'Đã xóa ảnh đại diện' });
    } catch (err) {
      if (alive.current) setAvatarMsg({ kind: 'error', text: errorText(err, 'Không xóa được ảnh đại diện.') });
    } finally {
      if (alive.current) setAvatarBusy(false);
    }
  }, []);

  if (!user || user.role !== 'ROLE_USER') {
    return (
      <div className={`${CARD} p-space-lg text-ds-body-md text-slate-600`}>
        Vui lòng đăng nhập bằng tài khoản ứng viên.
      </div>
    );
  }

  return (
    <form className="flex flex-col gap-space-xl" onSubmit={handleSubmit}>
      <CandidatePageHeader
        crumbs={[{ label: 'Trang chủ', to: '/dashboard' }, { label: 'Hồ sơ & CV' }]}
        title="Hồ sơ cá nhân & CV Ứng viên"
        subtitle="Cập nhật hồ sơ đầy đủ để hệ thống phân tích năng lực, khớp vị trí tuyển dụng chính xác và tùy biến kịch bản phỏng vấn theo đúng kinh nghiệm thực tế."
        actions={
          <>
            <Link to="/cv-analyzer" className={adminButton('ghost', 'h-10 no-underline')}>
              <span className={`${ICON} text-[18px] text-primary`}>description</span>
              Phân tích CV
            </Link>
            <button type="submit" disabled={saving || loading} className={adminButton('primary', 'h-10')}>
              <span className={`${ICON} text-[18px]`}>{saving ? 'progress_activity' : 'save'}</span>
              Lưu thay đổi
            </button>
          </>
        }
        status={
          <span className={`flex items-center gap-space-md rounded-xl px-space-md py-space-sm shadow-sm ${SOFT}`}>
            <span className="relative flex h-12 w-12 items-center justify-center">
              <svg className="h-12 w-12 -rotate-90" viewBox="0 0 36 36">
                <path
                  className="text-surface-container-highest"
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3.5"
                />
                <path
                  className="text-primary transition-all duration-700 ease-out"
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  fill="none"
                  stroke="currentColor"
                  strokeDasharray={`${completeness}, 100`}
                  strokeLinecap="round"
                  strokeWidth="3.5"
                />
              </svg>
              <span className="absolute text-ds-label-md text-slate-900 tabular-nums">{completeness}%</span>
            </span>
            <span className="flex flex-col">
              <span className="flex items-center gap-space-xs text-ds-label-lg text-slate-900">
                Độ hoàn thiện
                <span className="h-2 w-2 rounded-full bg-teal-600" />
              </span>
              <span className="text-ds-body-sm text-slate-600">
                Đếm theo {completenessChecks.length} mục đã điền (tóm tắt, kỹ năng, số năm, mục tiêu, CV, SĐT, kinh nghiệm, học vấn/chứng chỉ)
              </span>
            </span>
          </span>
        }
      />

      {successMsg && (
        <p role="status" className="m-0 flex items-center gap-2 rounded-lg bg-teal-100/50 px-4 py-3 text-ds-body-md text-teal-700">
          <span className={`${ICON} text-[18px]`}>check_circle</span>
          {successMsg}
        </p>
      )}
      {error && (
        <p role="alert" className="m-0 flex items-center gap-2 rounded-lg bg-red-100 px-4 py-3 text-ds-body-md text-red-700">
          <span className={`${ICON} text-[18px]`}>error</span>
          {error}
        </p>
      )}

      <div className="grid grid-cols-1 items-start gap-gutter lg:grid-cols-12">
        {/* Cột trái: danh thiếp + quản lý CV */}
        <div className="flex flex-col gap-space-lg lg:col-span-4">
          <div className={`${CARD} flex flex-col gap-space-lg p-space-lg`}>
            <div className="flex flex-col items-center gap-space-md text-center">
              <div className="relative">
                <div className="h-28 w-28 overflow-hidden rounded-full bg-slate-200 shadow-md">
                  {avatarUrl ? (
                    <img src={avatarUrl} alt={user.fullName} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-ds-display-sm font-bold text-primary">
                      {initialsOf(user.fullName)}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  aria-label="Thay đổi ảnh đại diện"
                  disabled={avatarBusy}
                  onClick={() => avatarInput.current?.click()}
                  className="absolute bottom-0 right-0 flex h-9 w-9 items-center justify-center rounded-full bg-primary text-on-primary shadow-md transition-colors hover:bg-indigo-700"
                >
                  <span className={`${ICON} text-[18px]`}>{avatarBusy ? 'progress_activity' : 'photo_camera'}</span>
                </button>
              </div>
              <input ref={avatarInput} type="file" accept={AVATAR_TYPES.join(',')} className="hidden" onChange={onAvatarPick} />
              <div className="flex flex-col items-center">
                {avatarUrl ? (
                  <button type="button" onClick={removeAvatar} className="mb-space-xs text-ds-label-md text-primary hover:underline">
                    Xóa ảnh đại diện
                  </button>
                ) : (
                  <span className="mb-space-xs text-ds-label-md text-slate-400">Chưa có ảnh</span>
                )}
                <span className="text-ds-body-sm text-slate-400">PNG, JPG hoặc WEBP, tối đa 2MB</span>
              </div>
              {avatarMsg && (
                <p className={`m-0 flex items-center gap-1.5 text-ds-body-sm ${avatarMsg.kind === 'success' ? 'text-teal-600' : 'text-error'}`}>
                  <span className={`${ICON} text-[16px]`}>{avatarMsg.kind === 'success' ? 'check_circle' : 'error'}</span>
                  {avatarMsg.text}
                </p>
              )}
              <div className="flex flex-col items-center gap-space-xs pt-space-xs">
                <h2 className="text-ds-headline-md text-slate-900">{user.fullName}</h2>
                <span className="flex items-center gap-space-xs text-ds-label-md text-slate-600">
                  <span className={`${ICON} text-[16px] text-teal-600`}>code</span>
                  {careerGoal.trim() ? careerGoal.trim().slice(0, 48) : 'Chưa đặt mục tiêu nghề nghiệp'}
                </span>
                <span className="text-ds-body-sm text-slate-400">{user.email}</span>
                {profile?.updatedAt && (
                  <span className="text-ds-body-sm text-slate-400">Hồ sơ lưu {timeAgo(profile.updatedAt)}</span>
                )}
              </div>
            </div>

            <div className={`flex items-center justify-between gap-space-md rounded-xl p-space-md ${SOFT}`}>
              <div className="flex flex-col">
                <span className="text-ds-label-lg leading-snug text-slate-900">Sẵn sàng nhận lời mời phỏng vấn</span>
                <span className="text-ds-body-sm text-slate-600">
                  {openToWork ? 'Nhà tuyển dụng thấy bạn trong gợi ý ứng viên.' : 'Đang tạm ẩn khỏi gợi ý ứng viên cho nhà tuyển dụng.'}
                  {' '}Lưu cùng hồ sơ.
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={openToWork}
                aria-label="Sẵn sàng nhận lời mời phỏng vấn"
                onClick={() => setOpenToWork(v => !v)}
                className={`relative h-6 w-11 shrink-0 rounded-full border-0 transition-colors ${openToWork ? 'bg-teal-600' : 'bg-outline-variant'}`}
              >
                <span
                  className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform"
                  style={{ transform: openToWork ? 'translateX(20px)' : 'none' }}
                />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-space-sm pt-space-xs">
              <div
                className={`flex flex-col items-center rounded-lg p-space-sm text-center ${SOFT}`}
                title="Tăng khi nhà tuyển dụng hoặc quản trị viên mở chi tiết đơn ứng tuyển của bạn."
              >
                <span className="text-ds-headline-sm text-primary tabular-nums">
                  {profile ? (profile.profileViews ?? 0).toLocaleString('vi-VN') : '—'}
                </span>
                <span className="text-ds-body-sm text-slate-600">Lượt xem hồ sơ</span>
              </div>
              <div className={`flex flex-col items-center rounded-lg p-space-sm text-center ${SOFT}`}>
                <span className="text-ds-headline-sm text-primary tabular-nums">{completeness}%</span>
                <span className="text-ds-body-sm text-slate-600">Mục hồ sơ đã điền</span>
              </div>
            </div>
          </div>

          <div className={`${CARD} flex flex-col gap-space-md p-space-lg`}>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-space-xs">
                <span className={`${ICON} text-[20px] text-primary`}>description</span>
                <h3 className="text-ds-headline-sm text-slate-900">Quản lý File CV</h3>
              </span>
              {cvFileName.trim() ? (
                <span className="rounded-full bg-teal-100 px-2 py-0.5 text-ds-label-sm uppercase text-teal-700">
                  Đã lưu tên
                </span>
              ) : (
                <span className="rounded-full bg-slate-200 px-2 py-0.5 text-ds-label-sm uppercase text-slate-600">
                  Trống
                </span>
              )}
            </div>

            <div className="flex flex-col gap-space-xs">
              <label className={label2} htmlFor="cv-file-name">Tên file CV đang dùng cho đơn ứng tuyển</label>
              <input
                id="cv-file-name"
                className={boxInput}
                value={cvFileName}
                onChange={e => setCvFileName(e.target.value)}
                placeholder="vd: LeVanHuy_Frontend_CV.pdf"
              />
              <span className="text-ds-body-sm text-slate-400">
                Hồ sơ chỉ lưu tên file; nội dung CV được phân tích ở màn Phân tích CV.
              </span>
            </div>

            {cvFileName.trim() && (
              <div className="flex items-center gap-space-sm rounded-xl border border-slate-200/30 bg-slate-50 p-space-md">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-100 text-error">
                  <span className={`${ICON} text-[22px]`}>picture_as_pdf</span>
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-ds-label-md text-slate-900" title={cvFileName}>{cvFileName}</span>
                  <span className="text-ds-body-sm text-slate-600">
                    {profile?.updatedAt ? `Ghi nhận ${timeAgo(profile.updatedAt)}` : 'Chưa lưu lần nào'}
                  </span>
                </span>
                <button
                  type="button"
                  title="Xóa tên file"
                  onClick={() => setCvFileName('')}
                  className="rounded-lg p-1.5 text-slate-600 transition-colors hover:bg-red-100 hover:text-error"
                >
                  <span className={`${ICON} text-[18px]`}>delete</span>
                </button>
              </div>
            )}

            <Link to="/cv-analyzer" className={`${adminButton('ghost', 'h-9 w-full no-underline')}`}>
              <span className={`${ICON} text-[18px] text-primary`}>upload_file</span>
              Tải &amp; phân tích CV
            </Link>

            <div className="flex items-start gap-space-sm rounded-xl bg-slate-200/60 p-space-md">
              <span className={`${ICON} mt-0.5 shrink-0 text-[20px] text-primary`}>tips_and_updates</span>
              <div className="flex flex-col">
                <span className="text-ds-label-md text-slate-900">Gợi ý hoàn thiện hồ sơ</span>
                <span className="text-ds-body-sm text-slate-600">
                  {missingProfileItems.length > 0
                    ? `Hồ sơ còn thiếu ${missingProfileItems.length} mục: ${missingProfileItems.join(', ')}. Điền các mục này để hệ thống có đủ dữ liệu đối chiếu.`
                    : 'Hồ sơ đã có đủ thông tin chính. Hãy bổ sung số liệu đo được (thời gian, phần trăm, quy mô) cho từng dự án để câu hỏi phỏng vấn sát thực tế hơn.'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Cột phải: các khối nhập liệu */}
        <div className="flex flex-col gap-space-lg lg:col-span-8">
          <section className={`${CARD} flex flex-col gap-space-lg p-space-lg`}>
            <SectionHead
              icon="person"
              iconClass="bg-primary/10 text-primary"
              title="Thông tin cá nhân cơ bản"
              description="Thông tin dùng để nhà tuyển dụng liên hệ và hệ thống thiết lập xưng hô"
              right={<span className="text-ds-label-sm text-slate-400">Bắt buộc (*)</span>}
            />
            <div className="grid grid-cols-1 gap-space-md md:grid-cols-2">
              <ReadonlyBox label="Họ và tên *" value={user.fullName} hint="Đổi tên liên hệ quản trị viên; tên hiển thị chỉ cập nhật sau khi đăng nhập lại." />
              <ReadonlyBox label="Email công việc *" value={user.email} hint="Email đăng nhập, không đổi ở màn này." />
              <ReadonlyBox label="Số điện thoại *" value={(self?.phone ?? '').trim()} hint="Chưa có SĐT thì liên hệ quản trị viên bổ sung." />
              <div className="flex flex-col gap-space-xs">
                <label className={label2} htmlFor="exp-years">Số năm kinh nghiệm *</label>
                <input
                  id="exp-years"
                  className={boxInput}
                  type="number"
                  min={0}
                  max={50}
                  value={experienceYears}
                  onChange={e => setExperienceYears(e.target.value)}
                />
                <span className="text-ds-body-sm text-slate-400">Dùng để chọn độ khó câu hỏi phỏng vấn.</span>
              </div>
            </div>

            <div className="flex flex-col gap-space-xs pt-space-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className={label2} htmlFor="career-goal">Mục tiêu nghề nghiệp (Career Objective)</label>
                <span className="text-ds-body-sm text-slate-400 tabular-nums">{careerGoal.length} ký tự</span>
              </div>
              <textarea
                id="career-goal"
                rows={3}
                className={`${boxInput} h-auto resize-none py-space-md leading-relaxed`}
                value={careerGoal}
                onChange={e => setCareerGoal(e.target.value)}
                placeholder="vd: Hướng tới vị trí Lead Frontend tại công ty sản phẩm có hệ thống thiết kế lớn."
              />
            </div>

            <div className="flex flex-col gap-space-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className={label2} htmlFor="summary">Tóm tắt năng lực</label>
                <span className="text-ds-body-sm text-slate-400 tabular-nums">{summary.length} ký tự</span>
              </div>
              <textarea
                id="summary"
                rows={4}
                className={`${boxInput} h-auto resize-none py-space-md leading-relaxed`}
                value={summary}
                onChange={e => setSummary(e.target.value)}
                placeholder="Kinh nghiệm, công nghệ đã dùng và kết quả đo được ở các dự án gần nhất."
              />
            </div>
          </section>

          <section className={`${CARD} flex flex-col gap-space-lg p-space-lg`}>
            <SectionHead
              icon="psychology"
              iconClass="bg-teal-600/10 text-teal-600"
              title="Kỹ năng chuyên môn & Công nghệ"
              description="Kỹ năng được gắn thẻ giúp đối chiếu độ khớp với bản mô tả công việc (JD)"
              right={
                <span className="rounded-full bg-slate-200 px-2.5 py-1 text-ds-label-sm font-semibold text-slate-900 tabular-nums">
                  {skillList.length} kỹ năng
                </span>
              }
            />

            <div className="flex flex-col gap-space-sm rounded-xl bg-teal-100/30 p-space-md sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-start gap-space-sm text-ds-body-sm text-teal-700">
                <span className={`${ICON} shrink-0 text-[20px] text-teal-600`}>auto_awesome</span>
                <div className="flex min-w-0 flex-col gap-1.5">
                  <span className="font-semibold">Gợi ý kỹ năng theo nhu cầu tuyển dụng</span>
                  {marketLoading ? (
                    <span>Đang tải gợi ý...</span>
                  ) : marketError ? (
                    <span>{marketError}</span>
                  ) : skillSuggestions.length === 0 ? (
                    <span>
                      {marketSkills.length === 0
                        ? 'Danh mục vị trí chưa có dữ liệu kỹ năng.'
                        : 'Hồ sơ đã bao phủ các kỹ năng nổi bật trong danh mục vị trí.'}
                    </span>
                  ) : (
                    <span className="flex flex-wrap gap-1.5">
                      {skillSuggestions.map(item => (
                        <button
                          key={item.skillKey || item.skillName}
                          type="button"
                          onClick={() => addSkills([item.skillName])}
                          title={`Xuất hiện trong ${item.positionCount} vị trí (${item.demandPercentage}%)`}
                          className="inline-flex items-center gap-1 rounded-full border border-teal-600/30 bg-white px-2.5 py-1 text-ds-label-sm text-teal-700 transition-colors hover:bg-teal-50"
                        >
                          <span className={`${ICON} text-[14px]`}>add</span>
                          {item.skillName}
                          <span className="text-teal-600/70 tabular-nums">{item.demandPercentage}%</span>
                        </button>
                      ))}
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                disabled={marketLoading || skillSuggestions.length === 0}
                onClick={addAllSuggestions}
                className={`${adminButton('primary', 'h-8 shrink-0 disabled:cursor-not-allowed disabled:opacity-60')}`}
              >
                <span className={`${ICON} text-[16px]`}>add</span>
                Thêm tất cả
              </button>
            </div>

            <div className="flex flex-col gap-space-xs">
              <span className="text-ds-label-sm uppercase tracking-wider text-slate-600">
                Kỹ năng đã lưu trong hồ sơ
              </span>
              {skillList.length === 0 ? (
                <p className="m-0 text-ds-body-sm text-slate-400">Chưa có kỹ năng nào — thêm ở ô bên dưới.</p>
              ) : (
                <div className="flex flex-wrap items-center gap-space-xs">
                  {skillList.map(s => (
                    <span
                      key={s}
                      className="inline-flex items-center gap-1.5 rounded-full bg-slate-200 px-3 py-1 text-ds-label-md text-slate-900"
                    >
                      {s}
                      <button type="button" aria-label={`Xóa ${s}`} onClick={() => removeSkill(s)} className="flex items-center hover:text-error">
                        <span className={`${ICON} text-[14px]`}>close</span>
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-col gap-space-xs">
              <label className={label2} htmlFor="new-skill">Thêm kỹ năng</label>
              <div className="flex gap-space-sm">
                <input
                  id="new-skill"
                  className={boxInput}
                  value={newSkill}
                  onChange={e => setNewSkill(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addSkill();
                    }
                  }}
                  placeholder="Nhập tên kỹ năng (ví dụ: GraphQL, Zustand, Cypress) rồi nhấn Enter"
                />
                <button type="button" onClick={addSkill} className={adminButton('soft', 'h-10 shrink-0')}>
                  <span className={`${ICON} text-[18px]`}>add</span>
                  Thêm
                </button>
              </div>
              <span className="text-ds-body-sm text-slate-400">
                Danh sách lưu thành một chuỗi phân tách dấu phẩy; bấm "Lưu thay đổi" để ghi vào hồ sơ.
              </span>
            </div>
          </section>

          <section className={`${CARD} flex flex-col gap-space-md p-space-lg`}>
            <SectionHead
              icon="work_history"
              iconClass="bg-tertiary-fixed text-on-tertiary-fixed"
              title="Kinh nghiệm làm việc"
              description="Các vị trí đã và đang làm — lưu trong hồ sơ để đối chiếu khi phỏng vấn"
              right={
                <button type="button" onClick={openNewWork} className={adminButton('soft', 'h-9')}>
                  <span className={`${ICON} text-[18px]`}>add</span>
                  Thêm kinh nghiệm
                </button>
              }
            />

            {workDraft && (
              <div
                className="flex flex-col gap-space-md rounded-xl border border-primary/20 bg-primary/5 p-space-md"
                onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }}
              >
                <span className="text-ds-label-lg text-slate-900">
                  {workEditIndex == null ? 'Thêm kinh nghiệm làm việc' : 'Sửa kinh nghiệm làm việc'}
                </span>
                <div className="grid grid-cols-1 gap-space-md md:grid-cols-2">
                  <div className="flex flex-col gap-space-xs">
                    <label className={label2} htmlFor="work-role">Vị trí *</label>
                    <input
                      id="work-role"
                      className={boxInput}
                      value={workDraft.role}
                      onChange={e => setWorkDraft({ ...workDraft, role: e.target.value })}
                      placeholder="vd: Senior Frontend Engineer"
                    />
                  </div>
                  <div className="flex flex-col gap-space-xs">
                    <label className={label2} htmlFor="work-company">Công ty *</label>
                    <input
                      id="work-company"
                      className={boxInput}
                      value={workDraft.company}
                      onChange={e => setWorkDraft({ ...workDraft, company: e.target.value })}
                      placeholder="vd: Tech Corp"
                    />
                  </div>
                  <div className="flex flex-col gap-space-xs">
                    <label className={label2} htmlFor="work-start">Bắt đầu *</label>
                    <input
                      id="work-start"
                      className={boxInput}
                      value={workDraft.startDate}
                      onChange={e => setWorkDraft({ ...workDraft, startDate: e.target.value })}
                      placeholder="vd: 01/2023"
                    />
                  </div>
                  <div className="flex flex-col gap-space-xs">
                    <label className={label2} htmlFor="work-end">Kết thúc</label>
                    <input
                      id="work-end"
                      className={boxInput}
                      value={workDraft.endDate}
                      onChange={e => setWorkDraft({ ...workDraft, endDate: e.target.value })}
                      placeholder="Để trống nếu đang làm việc"
                    />
                  </div>
                </div>
                <div className="flex flex-col gap-space-xs">
                  <label className={label2} htmlFor="work-description">Mô tả công việc & kết quả</label>
                  <textarea
                    id="work-description"
                    rows={3}
                    className={`${boxInput} h-auto resize-none py-space-md leading-relaxed`}
                    value={workDraft.description}
                    onChange={e => setWorkDraft({ ...workDraft, description: e.target.value })}
                    placeholder="Trách nhiệm chính và kết quả đo được (số liệu cụ thể)."
                  />
                </div>
                {workError && <span role="alert" className="text-ds-body-sm text-error">{workError}</span>}
                <EditorActions onCancel={closeWorkDraft} onSave={submitWorkDraft} />
              </div>
            )}

            {workExperiences.length === 0 && !workDraft ? (
              <p className="m-0 rounded-lg bg-slate-50 p-space-md text-ds-body-sm text-slate-500">
                Chưa có kinh nghiệm làm việc nào. Bấm "Thêm kinh nghiệm" để ghi vị trí đầu tiên.
              </p>
            ) : (
              <div className="flex flex-col gap-space-sm">
                {workExperiences.map((item, index) => (
                  <div key={`${item.role}-${item.company}-${index}`} className={`flex items-start justify-between gap-space-sm rounded-lg p-space-md ${SOFT}`}>
                    <div className="flex min-w-0 flex-col gap-1">
                      <span className="text-ds-headline-sm font-semibold text-slate-900">{item.role}</span>
                      <span className="text-ds-label-md text-slate-600">
                        {[item.company, `${item.startDate} - ${item.endDate?.trim() || 'Nay'}`].filter(Boolean).join(' • ')}
                      </span>
                      {item.description?.trim() && (
                        <span className="text-ds-body-sm text-slate-600">{item.description}</span>
                      )}
                    </div>
                    <EntryActions
                      label={`kinh nghiệm ${item.role}`}
                      onEdit={() => openEditWork(index)}
                      onDelete={() => {
                        setWorkExperiences(prev => prev.filter((_, i) => i !== index));
                        if (workEditIndex === index) closeWorkDraft();
                        else if (workEditIndex != null && workEditIndex > index) setWorkEditIndex(workEditIndex - 1);
                      }}
                    />
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className={`${CARD} flex flex-col gap-space-lg p-space-lg`}>
            <SectionHead
              icon="school"
              iconClass="bg-primary-fixed text-on-primary-fixed"
              title="Học vấn & Chứng chỉ"
              description="Bằng cấp, trường học và chứng chỉ đã đạt — lưu trong hồ sơ"
            />

            <div className="flex flex-col gap-space-md">
              <div className="flex flex-wrap items-center justify-between gap-space-sm">
                <h3 className="text-ds-label-lg font-semibold text-slate-900">Học vấn</h3>
                <button type="button" onClick={openNewEducation} className={adminButton('soft', 'h-9')}>
                  <span className={`${ICON} text-[18px]`}>add</span>
                  Thêm học vấn
                </button>
              </div>

              {eduDraft && (
                <div
                  className="flex flex-col gap-space-md rounded-xl border border-primary/20 bg-primary/5 p-space-md"
                  onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }}
                >
                  <span className="text-ds-label-lg text-slate-900">
                    {eduEditIndex == null ? 'Thêm học vấn' : 'Sửa học vấn'}
                  </span>
                  <div className="grid grid-cols-1 gap-space-md md:grid-cols-2">
                    <div className="flex flex-col gap-space-xs">
                      <label className={label2} htmlFor="edu-degree">Bằng cấp / chuyên ngành *</label>
                      <input
                        id="edu-degree"
                        className={boxInput}
                        value={eduDraft.degree}
                        onChange={e => setEduDraft({ ...eduDraft, degree: e.target.value })}
                        placeholder="vd: Cử nhân Công nghệ thông tin"
                      />
                    </div>
                    <div className="flex flex-col gap-space-xs">
                      <label className={label2} htmlFor="edu-school">Trường *</label>
                      <input
                        id="edu-school"
                        className={boxInput}
                        value={eduDraft.school}
                        onChange={e => setEduDraft({ ...eduDraft, school: e.target.value })}
                        placeholder="vd: Đại học Bách khoa"
                      />
                    </div>
                    <div className="flex flex-col gap-space-xs">
                      <label className={label2} htmlFor="edu-period">Thời gian</label>
                      <input
                        id="edu-period"
                        className={boxInput}
                        value={eduDraft.period}
                        onChange={e => setEduDraft({ ...eduDraft, period: e.target.value })}
                        placeholder="vd: 2016 - 2020"
                      />
                    </div>
                    <div className="flex flex-col gap-space-xs">
                      <label className={label2} htmlFor="edu-description">Ghi chú</label>
                      <input
                        id="edu-description"
                        className={boxInput}
                        value={eduDraft.description}
                        onChange={e => setEduDraft({ ...eduDraft, description: e.target.value })}
                        placeholder="vd: GPA 3.6/4.0 hoặc đồ án tốt nghiệp"
                      />
                    </div>
                  </div>
                  {eduError && <span role="alert" className="text-ds-body-sm text-error">{eduError}</span>}
                  <EditorActions onCancel={closeEduDraft} onSave={submitEduDraft} />
                </div>
              )}

              {educations.length === 0 && !eduDraft ? (
                <p className="m-0 rounded-lg bg-slate-50 p-space-md text-ds-body-sm text-slate-500">
                  Chưa có thông tin học vấn.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-space-sm md:grid-cols-2">
                  {educations.map((item, index) => (
                    <div key={`${item.degree}-${item.school}-${index}`} className={`flex items-start justify-between gap-space-sm rounded-lg p-space-md ${SOFT}`}>
                      <div className="flex min-w-0 flex-col gap-1">
                        <span className="text-ds-label-lg font-semibold text-slate-900">{item.degree}</span>
                        <span className="text-ds-body-sm text-slate-600">
                          {[item.school, item.period].filter(Boolean).join(' • ')}
                        </span>
                        {item.description?.trim() && (
                          <span className="text-ds-body-sm text-slate-500">{item.description}</span>
                        )}
                      </div>
                      <EntryActions
                        label={`học vấn ${item.degree}`}
                        onEdit={() => openEditEducation(index)}
                        onDelete={() => {
                          setEducations(prev => prev.filter((_, i) => i !== index));
                          if (eduEditIndex === index) closeEduDraft();
                          else if (eduEditIndex != null && eduEditIndex > index) setEduEditIndex(eduEditIndex - 1);
                        }}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-col gap-space-md border-t border-surface-container-high pt-space-md">
              <div className="flex flex-wrap items-center justify-between gap-space-sm">
                <h3 className="text-ds-label-lg font-semibold text-slate-900">Chứng chỉ</h3>
                <button type="button" onClick={openNewCertification} className={adminButton('soft', 'h-9')}>
                  <span className={`${ICON} text-[18px]`}>add</span>
                  Thêm chứng chỉ
                </button>
              </div>

              {certDraft && (
                <div
                  className="flex flex-col gap-space-md rounded-xl border border-primary/20 bg-primary/5 p-space-md"
                  onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }}
                >
                  <span className="text-ds-label-lg text-slate-900">
                    {certEditIndex == null ? 'Thêm chứng chỉ' : 'Sửa chứng chỉ'}
                  </span>
                  <div className="grid grid-cols-1 gap-space-md md:grid-cols-3">
                    <div className="flex flex-col gap-space-xs">
                      <label className={label2} htmlFor="cert-name">Tên chứng chỉ *</label>
                      <input
                        id="cert-name"
                        className={boxInput}
                        value={certDraft.name}
                        onChange={e => setCertDraft({ ...certDraft, name: e.target.value })}
                        placeholder="vd: AWS Certified Developer"
                      />
                    </div>
                    <div className="flex flex-col gap-space-xs">
                      <label className={label2} htmlFor="cert-issuer">Tổ chức cấp</label>
                      <input
                        id="cert-issuer"
                        className={boxInput}
                        value={certDraft.issuer}
                        onChange={e => setCertDraft({ ...certDraft, issuer: e.target.value })}
                        placeholder="vd: Amazon"
                      />
                    </div>
                    <div className="flex flex-col gap-space-xs">
                      <label className={label2} htmlFor="cert-issued">Năm cấp</label>
                      <input
                        id="cert-issued"
                        className={boxInput}
                        value={certDraft.issuedAt}
                        onChange={e => setCertDraft({ ...certDraft, issuedAt: e.target.value })}
                        placeholder="vd: 2023"
                      />
                    </div>
                  </div>
                  {certError && <span role="alert" className="text-ds-body-sm text-error">{certError}</span>}
                  <EditorActions onCancel={closeCertDraft} onSave={submitCertDraft} />
                </div>
              )}

              {certifications.length === 0 && !certDraft ? (
                <p className="m-0 rounded-lg bg-slate-50 p-space-md text-ds-body-sm text-slate-500">
                  Chưa có chứng chỉ nào.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-space-sm md:grid-cols-2">
                  {certifications.map((item, index) => (
                    <div key={`${item.name}-${item.issuer ?? ''}-${index}`} className={`flex items-start justify-between gap-space-sm rounded-lg p-space-md ${SOFT}`}>
                      <div className="flex min-w-0 flex-col gap-1">
                        <span className="text-ds-label-lg font-semibold text-slate-900">{item.name}</span>
                        <span className="text-ds-body-sm text-slate-600">
                          {[item.issuer, item.issuedAt].filter(Boolean).join(' • ')}
                        </span>
                      </div>
                      <EntryActions
                        label={`chứng chỉ ${item.name}`}
                        onEdit={() => openEditCertification(index)}
                        onDelete={() => {
                          setCertifications(prev => prev.filter((_, i) => i !== index));
                          if (certEditIndex === index) closeCertDraft();
                          else if (certEditIndex != null && certEditIndex > index) setCertEditIndex(certEditIndex - 1);
                        }}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </form>
  );
};

export default CandidateProfilePage;
