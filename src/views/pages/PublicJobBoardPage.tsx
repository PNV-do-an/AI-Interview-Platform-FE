import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { JobSummary } from '../../models/Program.model';
import PublicShell from '../layout/PublicShell';
import ProgramService from '../../services/program.service';
import '../components/mockup.css';

// Trang cơ hội việc làm công khai: lấy các tin OPEN do admin/nhà tuyển dụng tạo
// từ API thay vì dùng dữ liệu mock. Bộ lọc chạy hoàn toàn phía client trên dữ liệu thật.

type Industry = 'software' | 'ai' | 'product' | 'design' | 'devops' | 'qa';
type Experience = 'intern' | 'fresher' | 'middle' | 'senior' | 'lead';
type WorkType = 'fulltime' | 'parttime' | 'hybrid' | 'remote';
type SortMode = 'newest' | 'salary' | 'title';
type ViewMode = 'grid' | 'list';
type LocationFilter = 'all' | 'hcm' | 'hn' | 'dn' | 'remote' | 'hybrid';
type QuickFilter = 'all' | 'frontend' | 'backend' | 'product' | 'ai' | 'devops' | 'design';
type SkillFilter =
  | 'react'
  | 'typescript'
  | 'node'
  | 'python'
  | 'go'
  | 'aws'
  | 'docker'
  | 'figma'
  | 'kubernetes'
  | 'postgresql';

interface Option<T extends string> {
  value: T;
  label: string;
}

interface JobCardData extends JobSummary {
  locationLabel: string;
  locationKey: string;
  salaryLabel: string;
  salaryMin: number;
  salaryMax: number;
  salaryAvg: number;
  negotiable: boolean;
  industry: Industry;
  experience: Experience;
  workType: WorkType;
  skills: string[];
  searchText: string;
  createdAtTime: number;
}

const INDUSTRY_OPTIONS: Array<Option<Industry>> = [
  { value: 'software', label: 'Kỹ thuật phần mềm' },
  { value: 'ai', label: 'Dữ liệu & AI' },
  { value: 'product', label: 'Quản trị sản phẩm' },
  { value: 'design', label: 'Thiết kế UI/UX' },
  { value: 'devops', label: 'DevOps & Cloud' },
  { value: 'qa', label: 'QA / QC Tester' },
];

const EXPERIENCE_OPTIONS: Array<Option<Experience>> = [
  { value: 'intern', label: 'Intern / Thực tập sinh' },
  { value: 'fresher', label: 'Fresher / Junior' },
  { value: 'middle', label: 'Middle' },
  { value: 'senior', label: 'Senior' },
  { value: 'lead', label: 'Lead / Manager' },
];

const WORK_TYPE_OPTIONS: Array<Option<WorkType>> = [
  { value: 'fulltime', label: 'Toàn thời gian' },
  { value: 'parttime', label: 'Bán thời gian' },
  { value: 'hybrid', label: 'Hybrid' },
  { value: 'remote', label: 'Remote 100%' },
];

const QUICK_OPTIONS: Array<Option<QuickFilter>> = [
  { value: 'all', label: 'Tất cả' },
  { value: 'frontend', label: 'Frontend React' },
  { value: 'backend', label: 'Backend NodeJS / Java' },
  { value: 'product', label: 'Product Manager' },
  { value: 'ai', label: 'AI & Data Science' },
  { value: 'devops', label: 'DevOps / Cloud' },
  { value: 'design', label: 'UI/UX Design' },
];

const SKILL_OPTIONS: Array<Option<SkillFilter>> = [
  { value: 'react', label: 'ReactJS' },
  { value: 'typescript', label: 'TypeScript' },
  { value: 'node', label: 'NodeJS' },
  { value: 'python', label: 'Python' },
  { value: 'go', label: 'Go (Golang)' },
  { value: 'aws', label: 'AWS' },
  { value: 'docker', label: 'Docker' },
  { value: 'figma', label: 'Figma' },
  { value: 'kubernetes', label: 'Kubernetes' },
  { value: 'postgresql', label: 'PostgreSQL' },
];

const SKILL_MATCHERS: Record<SkillFilter, RegExp> = {
  react: /\breact(js)?\b/,
  typescript: /\btypescript\b/,
  node: /\bnode(js)?\b/,
  python: /\bpython\b/,
  go: /\bgolang\b|\bgo\b/,
  aws: /\baws\b|amazon web services/,
  docker: /\bdocker\b/,
  figma: /\bfigma\b/,
  kubernetes: /\bkubernetes\b|\bk8s\b/,
  postgresql: /\bpostgres(ql)?\b/,
};

const SALARY_OPTIONS = [
  { label: 'Dưới 15 triệu', min: 0, max: 15_000_000 },
  { label: '15 - 30 triệu', min: 15_000_000, max: 30_000_000 },
  { label: '30 - 50 triệu', min: 30_000_000, max: 50_000_000 },
  { label: 'Trên 50 triệu', min: 50_000_000, max: Number.POSITIVE_INFINITY },
];
const NEGOTIABLE_INDEX = 4;
const USD_TO_VND = 25_000;
const FAVORITES_KEY = 'opportunityFavorites';

const CITY_OPTIONS: Array<{ key: string; label: string; pattern: RegExp }> = [
  { key: 'hcm', label: 'TP. Hồ Chí Minh', pattern: /ho chi minh|\bhcm\b|sai gon/ },
  { key: 'hn', label: 'Hà Nội', pattern: /ha noi|\bhanoi\b/ },
  { key: 'dn', label: 'Đà Nẵng', pattern: /da nang|\bdanang\b/ },
];

const normalize = (value?: string | null): string =>
  (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

const parseLocation = (raw?: string | null): { label: string; key: string } => {
  const lines = (raw || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const meaningful = lines.filter((line) => !/^not available$/i.test(line) && !/^vn$/i.test(line));
  const normalized = normalize(meaningful.join(' '));
  const cityOption = CITY_OPTIONS.find((option) => option.pattern.test(normalized));
  const city = cityOption ? cityOption.label : meaningful[meaningful.length - 1] || 'Toàn quốc';

  // Chỉ nhận dòng quận/huyện ngắn để tránh biến cả địa chỉ dài thành nhãn.
  const district = meaningful.find((line) => {
    const value = normalize(line);
    return (
      value.length <= 40 &&
      value !== normalize(city) &&
      /(quan|huyen|phuong|thanh pho|tp\.)/.test(value) &&
      !CITY_OPTIONS.some((option) => option.pattern.test(value))
    );
  });

  const key = cityOption
    ? cityOption.key
    : normalized.indexOf('remote') >= 0
      ? 'remote'
      : normalized.indexOf('hybrid') >= 0
        ? 'hybrid'
        : '';

  return { label: district ? `${district}, ${city}` : city, key };
};

const parseSalary = (raw?: string | null): {
  label: string;
  min: number;
  max: number;
  avg: number;
  negotiable: boolean;
} => {
  const text = (raw || '').trim();
  if (!text || /thoa thuan|thuong luong|negotiable/.test(normalize(text))) {
    return { label: 'Thỏa thuận', min: 0, max: 0, avg: 0, negotiable: true };
  }

  const cleaned = text.replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim();
  const numbers = (cleaned.match(/\d[\d.,]*/g) || [])
    .map((part) => parseInt(part.replace(/[.,]/g, ''), 10))
    .filter((value) => !Number.isNaN(value));

  if (!numbers.length) {
    return { label: cleaned, min: 0, max: 0, avg: 0, negotiable: true };
  }

  const min = Math.min(...numbers);
  const max = Math.max(...numbers);
  const isUsd = /usd|\$/i.test(cleaned);
  const isMillion = /trieu|million/i.test(normalize(cleaned));
  const multiplier = isUsd ? USD_TO_VND : isMillion ? 1_000_000 : 1;
  const minVnd = min * multiplier;
  const maxVnd = max * multiplier;
  const format = (value: number) => new Intl.NumberFormat('vi-VN').format(value);

  let label = cleaned.replace(/\/\s*month/i, '/ tháng').replace(/\s*-\s*/g, ' - ');
  if (isUsd) {
    label = `${format(min)} - ${format(max)} USD / tháng`;
  } else if (isMillion) {
    label = `${format(min)} - ${format(max)} triệu`;
  } else if (minVnd >= 1_000_000) {
    label = `${format(minVnd)} - ${format(maxVnd)} VNĐ`;
  }

  return {
    label,
    min: minVnd,
    max: maxVnd,
    avg: (minVnd + maxVnd) / 2,
    negotiable: false,
  };
};

const deriveIndustry = (text: string): Industry => {
  if (/\b(qa|qc|tester|testing|kiem thu|test)\b/.test(text)) return 'qa';
  if (/\b(ui|ux|design|designer|figma)\b/.test(text)) return 'design';
  if (/\b(product manager|product owner|project manager|quan ly san pham)\b/.test(text)) return 'product';
  if (/\b(ai|data|machine learning|ml|llm|agentic|data scientist|data engineer|tri tue nhan tao)\b/.test(text)) {
    return 'ai';
  }
  if (/\b(devops|devsecops|cloud|aws|azure|sre|infrastructure|security|an toan thong tin|kubernetes|docker)\b/.test(text)) {
    return 'devops';
  }
  return 'software';
};

const deriveExperience = (text: string): Experience => {
  if (/\bintern\b|\bthuc tap\b/.test(text)) return 'intern';
  if (/\bfresher\b|\bjunior\b/.test(text)) return 'fresher';
  if (/\blead(er)?\b|\bmanager\b|\bhead\b|\bprincipal\b|\bdirector\b/.test(text)) return 'lead';
  if (/\bsenior\b/.test(text)) return 'senior';
  return 'middle';
};

const deriveWorkType = (text: string): WorkType => {
  if (/\bremote\b|lam tu xa|work from home|wfh/.test(text)) return 'remote';
  if (/\bhybrid\b|ket hop/.test(text)) return 'hybrid';
  if (/\bpart[- ]?time\b|ban thoi gian/.test(text)) return 'parttime';
  return 'fulltime';
};

const SKILL_RULES: Array<{ label: string; pattern: RegExp }> = [
  { label: 'Fullstack', pattern: /fullstack|full-stack/ },
  { label: 'ReactJS', pattern: /\breact(js)?\b/ },
  { label: 'VueJS', pattern: /\bvue(js)?\b/ },
  { label: 'Angular', pattern: /\bangular\b/ },
  { label: 'TypeScript', pattern: /\btypescript\b/ },
  { label: 'JavaScript', pattern: /\bjavascript\b/ },
  { label: 'NodeJS', pattern: /\bnode(js)?\b/ },
  { label: 'Java', pattern: /\bjava\b/ },
  { label: 'Python', pattern: /\bpython\b/ },
  { label: 'Go (Golang)', pattern: /\bgolang\b|\bgo\b/ },
  { label: 'C++', pattern: /c\+\+/ },
  { label: 'C#', pattern: /c#|\.net|dotnet/ },
  { label: 'PHP', pattern: /\bphp\b/ },
  { label: 'SQL', pattern: /\bsql\b/ },
  { label: 'PostgreSQL', pattern: /\bpostgres(ql)?\b/ },
  { label: 'AWS', pattern: /\baws\b|amazon web services/ },
  { label: 'Azure', pattern: /\bazure\b/ },
  { label: 'Docker', pattern: /\bdocker\b/ },
  { label: 'Kubernetes', pattern: /\bkubernetes\b|\bk8s\b/ },
  { label: 'DevOps', pattern: /\bdevops\b|\bdevsecops\b/ },
  { label: 'Security', pattern: /\bsecurity\b|an toan thong tin|devsecops/ },
  { label: 'QA/QC', pattern: /\bqa\b|\bqc\b|tester|testing|kiem thu/ },
  { label: 'Data Science', pattern: /data scien|\bdata\b/ },
  { label: 'Machine Learning', pattern: /machine learning|\bml\b|data scien/ },
  { label: 'AI', pattern: /\bai\b|artificial intelligence|\bllm\b|agentic/ },
  { label: 'Cloud', pattern: /\bcloud\b/ },
  { label: 'Embedded', pattern: /\bembedded\b|automotive/ },
  { label: 'Japanese', pattern: /japanese|\bnhat\b|\bbrse\b|\bn2\b/ },
  { label: 'Frontend', pattern: /frontend|front-end/ },
  { label: 'Backend', pattern: /backend|back-end/ },
  { label: 'Mobile', pattern: /android|\bios\b|flutter|react native/ },
  { label: 'Figma', pattern: /\bfigma\b/ },
  { label: 'UI/UX', pattern: /\bui\/ux\b|\bux\b|\bui\b/ },
];

const deriveSkills = (text: string): string[] => {
  const found = SKILL_RULES.filter((rule) => rule.pattern.test(text)).map((rule) => rule.label);
  return found.filter((value, index) => found.indexOf(value) === index).slice(0, 5);
};

const decorateJob = (job: JobSummary): JobCardData => {
  const location = parseLocation(job.location);
  const salary = parseSalary(job.salaryRange);
  const baseText = normalize(
    [job.title, job.companyName, job.position, job.location, job.salaryRange].filter(Boolean).join(' ')
  );
  const industry = deriveIndustry(baseText);
  const experience = deriveExperience(baseText);
  const workType = deriveWorkType(baseText);
  const skills = deriveSkills(baseText);
  const industryLabel = INDUSTRY_OPTIONS.find((option) => option.value === industry)?.label || '';
  const experienceLabel = EXPERIENCE_OPTIONS.find((option) => option.value === experience)?.label || '';
  const workTypeLabel = WORK_TYPE_OPTIONS.find((option) => option.value === workType)?.label || '';
  const searchText = normalize(
    [baseText, location.label, salary.label, industryLabel, experienceLabel, workTypeLabel, ...skills].join(' ')
  );

  return {
    ...job,
    locationLabel: location.label,
    locationKey: location.key,
    salaryLabel: salary.label,
    salaryMin: salary.min,
    salaryMax: salary.max,
    salaryAvg: salary.avg,
    negotiable: salary.negotiable,
    industry,
    experience,
    workType,
    skills: skills.length ? skills : ['IT'],
    searchText,
    createdAtTime: new Date(job.createdAt).getTime() || 0,
  };
};

const matchesQuick = (job: JobCardData, quick: QuickFilter): boolean => {
  if (quick === 'all') return true;
  if (quick === 'frontend') {
    return job.industry === 'software' && /react|frontend|typescript|next|vue|angular/.test(job.searchText);
  }
  if (quick === 'backend') {
    return /backend|node|java|golang|\bgo\b|spring|microservice|\.net|php|python/.test(job.searchText);
  }
  if (quick === 'product') return job.industry === 'product';
  if (quick === 'ai') return job.industry === 'ai';
  if (quick === 'devops') return job.industry === 'devops';
  if (quick === 'design') return job.industry === 'design';
  return true;
};

const matchesLocation = (job: JobCardData, location: LocationFilter): boolean => {
  if (location === 'all') return true;
  if (location === 'remote') return job.workType === 'remote' || job.locationKey === 'remote';
  if (location === 'hybrid') return job.workType === 'hybrid' || job.locationKey === 'hybrid';
  return job.locationKey === location;
};

const matchesSalary = (job: JobCardData, salaryIndex: number | null): boolean => {
  if (salaryIndex === null) return true;
  if (salaryIndex === NEGOTIABLE_INDEX) return job.negotiable;
  if (job.negotiable) return false;
  const option = SALARY_OPTIONS[salaryIndex];
  return job.salaryAvg >= option.min && job.salaryAvg < option.max;
};

const formatRelativeDate = (iso: string): string => {
  const time = new Date(iso).getTime();
  if (!time) return '';
  const diff = Date.now() - time;
  if (diff < 0) return 'Mới đăng';
  const days = Math.floor(diff / 86_400_000);
  if (days < 1) return 'Hôm nay';
  if (days === 1) return 'Hôm qua';
  if (days < 30) return `${days} ngày trước`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} tháng trước`;
  return `${Math.floor(months / 12)} năm trước`;
};

const LOGO_PALETTE = [
  { background: '#e9dff0', foreground: '#604273' },
  { background: '#edf4d2', foreground: '#4f5f24' },
  { background: '#f6d0c5', foreground: '#8a3b2a' },
  { background: '#d8e2ff', foreground: '#2f4b8f' },
  { background: '#d9f2e6', foreground: '#1f6b4f' },
  { background: '#f3e2c7', foreground: '#7a4b16' },
];

const getCompanyLogo = (name: string) => {
  const value = (name || '?').trim() || '?';
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) | 0;
  }
  const color = LOGO_PALETTE[Math.abs(hash) % LOGO_PALETTE.length];
  return { letter: value.charAt(0).toUpperCase(), ...color };
};

const getPageNumbers = (current: number, total: number): Array<number | 'ellipsis'> => {
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);

  const pages: Array<number | 'ellipsis'> = [1];
  if (current > 4) pages.push('ellipsis');
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  for (let page = start; page <= end; page += 1) pages.push(page);
  if (current < total - 3) pages.push('ellipsis');
  pages.push(total);
  return pages;
};

const JobCard: React.FC<{
  job: JobCardData;
  favorite: boolean;
  onToggleFavorite: () => void;
  onApply: () => void;
}> = ({ job, favorite, onToggleFavorite, onApply }) => {
  const logo = getCompanyLogo(job.companyName);

  return (
    <article className="bg-surface-container-lowest rounded-xl p-space-lg shadow-sm border border-outline-variant/30 hover:border-primary/40 hover:shadow-md transition-all flex flex-col justify-between group">
      <div>
        <div className="flex flex-wrap items-start justify-between gap-2 mb-space-sm">
          <div className="flex items-start gap-space-md min-w-0">
            <div
              className="w-12 h-12 rounded-xl flex items-center justify-center overflow-hidden flex-shrink-0 shadow-sm"
              style={{ backgroundColor: logo.background, color: logo.foreground }}
              aria-hidden="true"
            >
              <span className="font-bold text-[20px]">{logo.letter}</span>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-label-md text-label-md text-on-surface-variant font-medium truncate">
                  {job.companyName}
                </span>
                <span
                  className="material-symbols-outlined text-primary text-[16px] flex-shrink-0"
                  title="Tin tuyển dụng đã xác thực"
                >
                  verified
                </span>
              </div>
              <h3 className="font-headline-sm text-headline-sm text-on-surface group-hover:text-primary transition-colors font-bold mt-0.5 line-clamp-2">
                <Link to={`/jobs/${job.id}`} className="no-underline text-inherit">
                  {job.title}
                </Link>
              </h3>
            </div>
          </div>
          <div className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-secondary-container text-on-secondary-container font-label-sm text-label-sm font-bold flex-shrink-0 border border-secondary/30">
            <span className="material-symbols-outlined text-[14px]">bolt</span>
            Đang tuyển
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-space-sm text-body-sm font-body-sm text-on-surface-variant mb-space-sm">
          <span className="flex items-center gap-1">
            <span className="material-symbols-outlined text-[16px] text-outline">location_on</span>
            {job.locationLabel}
          </span>
          <span className="w-1 h-1 rounded-full bg-outline-variant" />
          <span
            className={`flex items-center gap-1 font-semibold ${
              job.negotiable ? 'text-on-surface-variant' : 'text-on-secondary-fixed-variant'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">payments</span>
            {job.salaryLabel}
          </span>
          {job.createdAt && (
            <>
              <span className="w-1 h-1 rounded-full bg-outline-variant" />
              <span className="flex items-center gap-1">
                <span className="material-symbols-outlined text-[16px] text-outline">schedule</span>
                {formatRelativeDate(job.createdAt)}
              </span>
            </>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5 mb-space-md min-h-[28px]">
          {job.skills.slice(0, 3).map((skill) => (
            <span
              key={skill}
              className="px-2 py-0.5 rounded-md bg-surface-container font-label-sm text-label-sm text-on-surface"
            >
              {skill}
            </span>
          ))}
          {job.skills.length > 3 && (
            <span className="px-2 py-0.5 rounded-md bg-surface-container font-label-sm text-label-sm text-on-surface-variant">
              +{job.skills.length - 3}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 p-2 rounded-lg bg-surface-container-low text-primary text-body-sm font-body-sm mb-space-md">
          <span className="material-symbols-outlined text-[18px]">psychology</span>
          <span>Luyện phỏng vấn AI bám sát JD này</span>
        </div>
      </div>

      <div className="flex items-center justify-between pt-space-sm border-t border-surface-container-high">
        <button
          type="button"
          onClick={onToggleFavorite}
          className={`w-9 h-9 rounded-lg border flex items-center justify-center transition-colors ${
            favorite
              ? 'text-error border-error'
              : 'border-outline-variant/50 text-outline hover:text-error hover:border-error'
          }`}
          title={favorite ? 'Bỏ lưu tin tuyển dụng' : 'Lưu tin tuyển dụng'}
          aria-label={favorite ? 'Bỏ lưu tin tuyển dụng' : 'Lưu tin tuyển dụng'}
          aria-pressed={favorite}
        >
          <span
            className="material-symbols-outlined text-[20px]"
            style={{ fontVariationSettings: favorite ? "'FILL' 1" : "'FILL' 0" }}
          >
            favorite
          </span>
        </button>
        <div className="flex items-center gap-2">
          <Link
            to="/ai-interview"
            className="px-space-sm py-2 rounded-lg border border-on-secondary-fixed-variant text-on-secondary-fixed-variant hover:bg-secondary-container font-label-md text-label-md flex items-center gap-1.5 transition-colors no-underline"
          >
            <span className="material-symbols-outlined text-[18px]">mic</span>
            Luyện phỏng vấn
          </Link>
          <button
            type="button"
            onClick={onApply}
            className="px-space-md py-2 rounded-lg bg-primary hover:bg-on-primary-fixed-variant text-on-primary font-label-md text-label-md transition-all shadow-sm"
          >
            Ứng tuyển ngay
          </button>
        </div>
      </div>
    </article>
  );
};

const PublicJobBoardPage: React.FC = () => {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const resultsRef = useRef<HTMLElement>(null);

  const [jobs, setJobs] = useState<JobSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [locationFilter, setLocationFilter] = useState<LocationFilter>('all');
  const [quick, setQuick] = useState<QuickFilter>('all');
  const [industries, setIndustries] = useState<Industry[]>([]);
  const [experiences, setExperiences] = useState<Experience[]>([]);
  const [workTypes, setWorkTypes] = useState<WorkType[]>([]);
  const [skills, setSkills] = useState<SkillFilter[]>([]);
  const [salaryIndex, setSalaryIndex] = useState<number | null>(null);
  const [sort, setSort] = useState<SortMode>('newest');
  const [view, setView] = useState<ViewMode>('grid');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(8);
  const [favorites, setFavorites] = useState<number[]>(() => {
    try {
      const stored = window.localStorage.getItem(FAVORITES_KEY);
      const parsed = stored ? JSON.parse(stored) : [];
      return Array.isArray(parsed) ? parsed.filter((value): value is number => typeof value === 'number') : [];
    } catch {
      return [];
    }
  });

  const loadJobs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await ProgramService.searchJobs({ page: 0, size: 100 });
      const content = response.data.data?.content ?? [];
      setJobs(content.filter((job) => job.status === 'OPEN'));
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Không tải được danh sách việc làm. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  useEffect(() => {
    try {
      window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
    } catch (storageError) {
      if (process.env.NODE_ENV === 'development') {
        console.warn('Không lưu được danh sách việc làm đã lưu.', storageError);
      }
    }
  }, [favorites]);

  const decoratedJobs = useMemo(() => jobs.map(decorateJob), [jobs]);

  const industryCounts = useMemo(() => {
    const counts: Record<Industry, number> = { software: 0, ai: 0, product: 0, design: 0, devops: 0, qa: 0 };
    decoratedJobs.forEach((job) => {
      counts[job.industry] += 1;
    });
    return counts;
  }, [decoratedJobs]);

  const experienceCounts = useMemo(() => {
    const counts: Record<Experience, number> = { intern: 0, fresher: 0, middle: 0, senior: 0, lead: 0 };
    decoratedJobs.forEach((job) => {
      counts[job.experience] += 1;
    });
    return counts;
  }, [decoratedJobs]);

  const workTypeCounts = useMemo(() => {
    const counts: Record<WorkType, number> = { fulltime: 0, parttime: 0, hybrid: 0, remote: 0 };
    decoratedJobs.forEach((job) => {
      counts[job.workType] += 1;
    });
    return counts;
  }, [decoratedJobs]);

  const quickCounts = useMemo(() => {
    const counts: Record<QuickFilter, number> = {
      all: 0,
      frontend: 0,
      backend: 0,
      product: 0,
      ai: 0,
      devops: 0,
      design: 0,
    };
    QUICK_OPTIONS.forEach((option) => {
      counts[option.value] = decoratedJobs.filter((job) => matchesQuick(job, option.value)).length;
    });
    return counts;
  }, [decoratedJobs]);

  const filteredJobs = useMemo(() => {
    const terms = normalize(search).split(' ').filter(Boolean);
    const result = decoratedJobs.filter((job) => {
      if (terms.length && !terms.every((term) => job.searchText.indexOf(term) >= 0)) return false;
      if (!matchesLocation(job, locationFilter)) return false;
      if (!matchesQuick(job, quick)) return false;
      if (industries.length && industries.indexOf(job.industry) < 0) return false;
      if (experiences.length && experiences.indexOf(job.experience) < 0) return false;
      if (workTypes.length && workTypes.indexOf(job.workType) < 0) return false;
      if (skills.length && !skills.some((skill) => SKILL_MATCHERS[skill].test(job.searchText))) return false;
      if (!matchesSalary(job, salaryIndex)) return false;
      return true;
    });

    result.sort((a, b) => {
      if (sort === 'salary') {
        const aValue = a.negotiable ? -1 : a.salaryMax;
        const bValue = b.negotiable ? -1 : b.salaryMax;
        return bValue - aValue;
      }
      if (sort === 'title') return a.title.localeCompare(b.title, 'vi');
      return b.createdAtTime - a.createdAtTime;
    });

    return result;
  }, [decoratedJobs, search, locationFilter, quick, industries, experiences, workTypes, skills, salaryIndex, sort]);

  const filtersKey = [
    search,
    locationFilter,
    quick,
    industries.join(','),
    experiences.join(','),
    workTypes.join(','),
    skills.join(','),
    salaryIndex === null ? 'all' : salaryIndex,
    sort,
    pageSize,
  ].join('|');

  useEffect(() => {
    setPage(1);
  }, [filtersKey]);

  const totalPages = Math.max(1, Math.ceil(filteredJobs.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const visibleJobs = filteredJobs.slice((safePage - 1) * pageSize, safePage * pageSize);
  const startIndex = filteredJobs.length ? (safePage - 1) * pageSize + 1 : 0;
  const endIndex = Math.min(safePage * pageSize, filteredJobs.length);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const toggleIndustry = (value: Industry) => {
    setIndustries((current) =>
      current.indexOf(value) >= 0 ? current.filter((item) => item !== value) : [...current, value]
    );
  };
  const toggleExperience = (value: Experience) => {
    setExperiences((current) =>
      current.indexOf(value) >= 0 ? current.filter((item) => item !== value) : [...current, value]
    );
  };
  const toggleWorkType = (value: WorkType) => {
    setWorkTypes((current) =>
      current.indexOf(value) >= 0 ? current.filter((item) => item !== value) : [...current, value]
    );
  };
  const toggleSkill = (value: SkillFilter) => {
    setSkills((current) =>
      current.indexOf(value) >= 0 ? current.filter((item) => item !== value) : [...current, value]
    );
  };
  const toggleFavorite = (id: number) => {
    setFavorites((current) =>
      current.indexOf(id) >= 0 ? current.filter((item) => item !== id) : [...current, id]
    );
  };

  const resetFilters = () => {
    setSearch('');
    setLocationFilter('all');
    setQuick('all');
    setIndustries([]);
    setExperiences([]);
    setWorkTypes([]);
    setSkills([]);
    setSalaryIndex(null);
    setSort('newest');
    setPage(1);
  };

  const focusResults = () => {
    resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleApply = (job: JobCardData) => {
    navigate(isAuthenticated ? `/jobs/${job.id}` : '/login');
  };

  const cvLink = isAuthenticated ? '/cv-builder' : '/register';
  const gridClass = view === 'grid' ? 'grid grid-cols-1 xl:grid-cols-2 gap-space-md' : 'grid grid-cols-1 gap-space-md';

  return (
    <PublicShell>
      <div className="mockup-root bg-surface">
        <div className="flex flex-col w-full">
        <section className="relative w-full overflow-hidden bg-surface-container-low px-margin py-space-xl">
          <div className="absolute -right-20 -top-20 h-96 w-96 rounded-full bg-primary/5 blur-3xl pointer-events-none" />
          <div className="absolute left-1/4 -bottom-32 h-80 w-80 rounded-full bg-secondary-container/20 blur-3xl pointer-events-none" />

          <div className="relative mx-auto max-w-7xl">
            <nav className="flex items-center gap-space-xs text-on-surface-variant font-label-md text-label-md mb-space-md">
              <Link to="/" className="hover:text-primary transition-colors flex items-center gap-1 no-underline">
                <span className="material-symbols-outlined text-[16px]">home</span>
                Trang chủ
              </Link>
              <span className="material-symbols-outlined text-[14px] text-outline-variant">chevron_right</span>
              <span className="text-on-surface font-semibold">Tìm kiếm việc làm</span>
            </nav>

            <div className="flex flex-col md:flex-row md:items-end justify-between gap-space-md mb-space-lg">
              <div className="max-w-3xl">
                <div className="inline-flex items-center gap-space-xs px-space-sm py-1 rounded-full bg-secondary-container text-on-secondary-container font-label-sm text-label-sm uppercase tracking-wider mb-space-xs">
                  <span className="material-symbols-outlined text-[14px]">bolt</span>
                  Tìm việc và luyện phỏng vấn
                </div>
                <h1 className="font-headline-xl text-headline-xl md:font-display-sm md:text-display-sm text-on-surface tracking-tight">
                  Khám phá cơ hội nghề nghiệp &amp; Luyện phỏng vấn cùng AI
                </h1>
                <p className="mt-space-xs font-body-lg text-body-lg text-on-surface-variant">
                  {loading
                    ? 'Đang tải danh sách việc làm...'
                    : error
                      ? 'Hiện không thể tải danh sách việc làm. Vui lòng thử lại.'
                      : `${jobs.length} vị trí công nghệ đang tuyển dụng, cập nhật trực tiếp từ nhà tuyển dụng.`}
                </p>
              </div>
              <div className="hidden lg:flex items-center gap-space-sm bg-surface-container-lowest p-space-sm px-space-md rounded-xl shadow-sm border border-outline-variant/30">
                <div className="w-2.5 h-2.5 rounded-full bg-secondary animate-pulse" />
                <div className="flex flex-col">
                  <span className="font-label-sm text-label-sm text-on-surface-variant uppercase">Cơ hội đang mở</span>
                  <span className="font-headline-sm text-headline-sm text-on-surface leading-tight font-bold">
                    {loading ? 'Đang tải...' : error ? 'Chưa có thông tin' : `${jobs.length} vị trí tuyển dụng`}
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-surface-container-lowest rounded-xl p-space-sm shadow-md border border-outline-variant/30">
              <form
                className="grid grid-cols-1 md:grid-cols-12 gap-space-sm items-center"
                onSubmit={(event) => {
                  event.preventDefault();
                  focusResults();
                }}
              >
                <div className="md:col-span-6 flex items-center gap-space-sm px-space-md py-space-xs rounded-lg bg-surface-container-low focus-within:bg-surface-container-lowest focus-within:ring-2 focus-within:ring-primary/20 transition-all">
                  <span className="material-symbols-outlined text-primary text-[22px]">search</span>
                  <input
                    className="w-full bg-transparent border-0 outline-none font-body-md text-body-md text-on-surface placeholder:text-outline py-space-xs"
                    placeholder="Tìm kiếm chức danh, vị trí, công ty hoặc từ khóa công nghệ..."
                    type="text"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    aria-label="Từ khóa tìm việc"
                  />
                </div>

                <div className="md:col-span-4 flex items-center gap-space-sm px-space-md py-space-xs rounded-lg bg-surface-container-low focus-within:bg-surface-container-lowest focus-within:ring-2 focus-within:ring-primary/20 transition-all cursor-pointer relative">
                  <span className="material-symbols-outlined text-on-secondary-fixed-variant text-[22px]">location_on</span>
                  <select
                    className="w-full bg-transparent border-0 outline-none font-body-md text-body-md text-on-surface cursor-pointer appearance-none py-space-xs pr-6"
                    value={locationFilter}
                    onChange={(event) => setLocationFilter(event.target.value as LocationFilter)}
                    aria-label="Địa điểm"
                  >
                    <option value="all">Tất cả địa điểm (Toàn quốc)</option>
                    <option value="hcm">TP. Hồ Chí Minh</option>
                    <option value="hn">Hà Nội</option>
                    <option value="dn">Đà Nẵng</option>
                    <option value="remote">Làm việc từ xa</option>
                    <option value="hybrid">Làm việc kết hợp</option>
                  </select>
                  <span className="material-symbols-outlined text-outline-variant absolute right-3 pointer-events-none text-[18px]">
                    expand_more
                  </span>
                </div>

                <div className="md:col-span-2">
                  <button
                    className="w-full h-11 bg-primary text-on-primary rounded-lg font-label-lg text-label-lg flex items-center justify-center gap-space-xs shadow-[0_4px_12px_rgba(79,70,229,0.25)] hover:bg-on-primary-fixed-variant active:scale-[0.99] transition-all"
                    type="submit"
                  >
                    <span className="material-symbols-outlined text-[18px]">search</span>
                    <span>Tìm việc làm</span>
                  </button>
                </div>
              </form>

              <div className="flex items-center gap-space-xs mt-space-sm pt-space-sm border-t border-surface-container-high overflow-x-auto no-scrollbar py-0.5">
                <span className="font-label-sm text-label-sm text-on-surface-variant font-bold whitespace-nowrap pl-space-xs">
                  Tìm nhanh:
                </span>
                {QUICK_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setQuick(option.value)}
                    className={`px-space-sm py-1 rounded-full font-label-sm text-label-sm whitespace-nowrap transition-colors ${
                      quick === option.value
                        ? 'bg-primary text-on-primary'
                        : 'bg-surface-container-high text-on-surface hover:bg-surface-container-highest'
                    }`}
                  >
                    {option.label}{!loading && !error && ` (${quickCounts[option.value]})`}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section ref={resultsRef} id="job-results" className="w-full px-margin py-space-xl">
          <div className="mx-auto max-w-7xl grid grid-cols-1 lg:grid-cols-12 gap-gutter">
            <aside className="lg:col-span-4 xl:col-span-3 flex flex-col gap-space-lg">
              <div className="bg-surface-container-lowest p-space-lg rounded-xl shadow-sm border border-outline-variant/30 flex flex-col gap-space-lg">
                <div className="flex items-center justify-between pb-space-sm border-b border-surface-container-high">
                  <div className="flex items-center gap-space-xs text-on-surface">
                    <span className="material-symbols-outlined text-primary text-[20px]">tune</span>
                    <h2 className="font-headline-sm text-headline-sm">Bộ lọc tìm kiếm</h2>
                  </div>
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="font-label-sm text-label-sm text-primary hover:underline font-semibold cursor-pointer"
                  >
                    Xóa bộ lọc
                  </button>
                </div>

                <div className="flex flex-col gap-space-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-label-lg text-label-lg text-on-surface font-semibold">Ngành nghề</span>
                    <span className="material-symbols-outlined text-outline-variant text-[18px]">expand_less</span>
                  </div>
                  <div className="flex flex-col gap-2 mt-1">
                    {INDUSTRY_OPTIONS.map((option) => (
                      <label
                        key={option.value}
                        className="flex items-center justify-between text-body-sm font-body-sm text-on-surface cursor-pointer select-none group"
                      >
                        <span className="flex items-center gap-2.5">
                          <input
                            className="w-4 h-4 rounded text-primary focus:ring-primary/20 accent-primary"
                            type="checkbox"
                            checked={industries.indexOf(option.value) >= 0}
                            onChange={() => toggleIndustry(option.value)}
                          />
                          <span className="group-hover:text-primary transition-colors">{option.label}</span>
                        </span>
                        <span className="text-on-surface-variant font-label-sm text-label-sm bg-surface-container px-2 py-0.5 rounded-full">
                          {loading || error ? '—' : industryCounts[option.value]}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-space-sm pt-space-sm border-t border-surface-container-high">
                  <span className="font-label-lg text-label-lg text-on-surface font-semibold">Kỹ năng công nghệ</span>
                  <div className="flex flex-wrap gap-1.5 mt-1">
                    {SKILL_OPTIONS.map((option) => {
                      const active = skills.indexOf(option.value) >= 0;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          onClick={() => toggleSkill(option.value)}
                          className={`px-2.5 py-1 rounded-full font-label-sm text-label-sm cursor-pointer transition-colors ${
                            active
                              ? 'bg-primary text-on-primary shadow-sm'
                              : 'bg-surface-container hover:bg-surface-container-high text-on-surface'
                          }`}
                          title={active ? `Bỏ lọc ${option.label}` : `Lọc theo ${option.label}`}
                        >
                          {option.label}
                          {active ? ' ×' : ''}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-col gap-space-sm pt-space-sm border-t border-surface-container-high">
                  <span className="font-label-lg text-label-lg text-on-surface font-semibold">Cấp bậc kinh nghiệm</span>
                  <div className="flex flex-col gap-2 mt-1">
                    {EXPERIENCE_OPTIONS.map((option) => {
                      const active = experiences.indexOf(option.value) >= 0;
                      return (
                        <label
                          key={option.value}
                          className="flex items-center justify-between text-body-sm font-body-sm text-on-surface cursor-pointer select-none"
                        >
                          <span className="flex items-center gap-2">
                            <input
                              className="w-4 h-4 rounded text-primary accent-primary"
                              type="checkbox"
                              checked={active}
                              onChange={() => toggleExperience(option.value)}
                            />
                            <span className={active ? 'font-semibold text-primary' : ''}>{option.label}</span>
                          </span>
                          <span className="text-on-surface-variant font-label-sm text-label-sm">
                            {loading || error ? '—' : experienceCounts[option.value]}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-col gap-space-sm pt-space-sm border-t border-surface-container-high">
                  <span className="font-label-lg text-label-lg text-on-surface font-semibold">Khoảng lương (VNĐ)</span>
                  <div className="space-y-2 mt-1">
                    {SALARY_OPTIONS.map((option, index) => {
                      const active = salaryIndex === index;
                      return (
                        <label
                          key={option.label}
                          className="flex items-center gap-2 text-body-sm font-body-sm text-on-surface cursor-pointer select-none"
                        >
                          <input
                            className="w-4 h-4 text-primary accent-primary"
                            name="salary"
                            type="radio"
                            checked={active}
                            onChange={() => setSalaryIndex(index)}
                          />
                          <span className={active ? 'font-semibold text-on-surface' : ''}>{option.label}</span>
                        </label>
                      );
                    })}
                    <label className="flex items-center gap-2 text-body-sm font-body-sm text-on-surface cursor-pointer select-none">
                      <input
                        className="w-4 h-4 text-primary accent-primary"
                        name="salary"
                        type="radio"
                        checked={salaryIndex === NEGOTIABLE_INDEX}
                        onChange={() => setSalaryIndex(NEGOTIABLE_INDEX)}
                      />
                      <span className={salaryIndex === NEGOTIABLE_INDEX ? 'font-semibold text-on-surface' : ''}>
                        Thỏa thuận
                      </span>
                    </label>
                  </div>
                </div>

                <div className="flex flex-col gap-space-sm pt-space-sm border-t border-surface-container-high">
                  <span className="font-label-lg text-label-lg text-on-surface font-semibold">Hình thức làm việc</span>
                  <div className="grid grid-cols-2 gap-2 mt-1">
                    {WORK_TYPE_OPTIONS.map((option) => {
                      const active = workTypes.indexOf(option.value) >= 0;
                      return (
                        <label
                          key={option.value}
                          className="flex items-center gap-2 text-body-sm font-body-sm text-on-surface cursor-pointer"
                          title={loading || error ? 'Chưa có thông tin việc làm' : `${workTypeCounts[option.value]} việc làm`}
                        >
                          <input
                            className="w-4 h-4 rounded text-primary accent-primary"
                            type="checkbox"
                            checked={active}
                            onChange={() => toggleWorkType(option.value)}
                          />
                          <span className={active ? 'font-semibold text-primary' : ''}>
                            {option.label}{!loading && !error && ` (${workTypeCounts[option.value]})`}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="bg-gradient-to-br from-primary-container to-tertiary-container rounded-xl p-space-md text-on-primary shadow-sm relative overflow-hidden">
                <div className="flex items-center gap-2 mb-space-xs font-label-md text-label-md font-bold">
                  <span className="material-symbols-outlined text-[20px] text-secondary-container">psychology</span>
                  Mẹo phỏng vấn AI
                </div>
                <p className="font-body-sm text-body-sm opacity-90 leading-relaxed mb-space-sm">
                  Luyện tập trả lời ít nhất 1 bài mô phỏng JD trước khi gửi CV giúp tăng 42% tỷ lệ được gọi phỏng vấn
                  trực tiếp!
                </p>
                <Link
                  to="/ai-interview"
                  className="inline-flex items-center gap-1 font-label-sm text-label-sm font-bold text-secondary-container hover:underline no-underline"
                >
                  Thử phòng luyện tập ngay
                  <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
                </Link>
              </div>
            </aside>

            <div className="lg:col-span-8 xl:col-span-9 flex flex-col gap-space-lg">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-space-md bg-surface-container-lowest p-space-md rounded-xl shadow-sm border border-outline-variant/30">
                <div className="flex items-center gap-2">
                  <span className="font-headline-sm text-headline-sm text-on-surface font-bold">
                    {loading ? 'Đang tải việc làm...' : error ? 'Không thể tải kết quả tìm kiếm' : `Tìm thấy ${filteredJobs.length} việc làm phù hợp`}
                  </span>
                  {!loading && <span className="hidden sm:inline-block w-2 h-2 rounded-full bg-secondary" />}
                </div>
                <div className="flex items-center gap-space-md self-end sm:self-auto">
                  <div className="flex items-center gap-2">
                    <span className="font-label-sm text-label-sm text-on-surface-variant hidden md:inline">Sắp xếp:</span>
                    <div className="relative">
                      <select
                        className="bg-surface-container-low font-label-md text-label-md text-on-surface pl-3 pr-8 py-1.5 rounded-lg border-0 outline-none cursor-pointer appearance-none"
                        value={sort}
                        onChange={(event) => setSort(event.target.value as SortMode)}
                        aria-label="Sắp xếp"
                      >
                        <option value="newest">Mới nhất</option>
                        <option value="salary">Lương cao nhất</option>
                        <option value="title">Tên A - Z</option>
                      </select>
                      <span className="material-symbols-outlined text-outline text-[18px] absolute right-2 top-2 pointer-events-none">
                        unfold_more
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center bg-surface-container-low p-0.5 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setView('grid')}
                      className={`p-1 rounded-md flex items-center justify-center ${
                        view === 'grid'
                          ? 'bg-surface-container-lowest text-primary shadow-sm'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                      title="Chế độ lưới"
                      aria-label="Chế độ lưới"
                    >
                      <span className="material-symbols-outlined text-[18px]">grid_view</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setView('list')}
                      className={`p-1 rounded-md flex items-center justify-center ${
                        view === 'list'
                          ? 'bg-surface-container-lowest text-primary shadow-sm'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                      title="Chế độ danh sách"
                      aria-label="Chế độ danh sách"
                    >
                      <span className="material-symbols-outlined text-[18px]">view_list</span>
                    </button>
                  </div>
                </div>
              </div>

              {error ? (
                <div className="bg-surface-container-lowest rounded-xl p-space-lg shadow-sm border border-error/30 text-center">
                  <span className="material-symbols-outlined text-[40px] text-error">cloud_off</span>
                  <p className="mt-2 font-headline-sm text-headline-sm text-on-surface">Không tải được việc làm</p>
                  <p className="mt-1 font-body-sm text-body-sm text-on-surface-variant">{error}</p>
                  <button
                    type="button"
                    onClick={loadJobs}
                    className="mt-4 px-space-md py-2 rounded-lg bg-primary text-on-primary font-label-md text-label-md"
                  >
                    Thử lại
                  </button>
                </div>
              ) : loading ? (
                <div className={gridClass}>
                  {Array.from({ length: 6 }).map((_, index) => (
                    <div
                      key={index}
                      className="bg-surface-container-lowest rounded-xl p-space-lg shadow-sm border border-outline-variant/30 animate-pulse"
                    >
                      <div className="flex items-start gap-space-md">
                        <div className="w-12 h-12 rounded-xl bg-surface-container" />
                        <div className="flex-1">
                          <div className="h-3 w-24 rounded bg-surface-container" />
                          <div className="mt-2 h-4 w-3/4 rounded bg-surface-container" />
                        </div>
                      </div>
                      <div className="mt-4 h-3 w-1/2 rounded bg-surface-container" />
                      <div className="mt-3 flex gap-2">
                        <div className="h-5 w-16 rounded bg-surface-container" />
                        <div className="h-5 w-20 rounded bg-surface-container" />
                        <div className="h-5 w-14 rounded bg-surface-container" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : filteredJobs.length === 0 ? (
                <div className="rounded-xl border border-dashed border-outline-variant/60 bg-surface-container-lowest p-space-lg text-center">
                  <span className="material-symbols-outlined text-[36px] text-outline">search_off</span>
                  <p className="mt-2 font-headline-sm text-headline-sm text-on-surface">
                    Không tìm thấy việc làm phù hợp
                  </p>
                  <p className="mt-1 font-body-sm text-body-sm text-on-surface-variant">
                    Hãy thử xóa bộ lọc hoặc chọn từ khóa khác.
                  </p>
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="mt-4 px-space-md py-2 rounded-lg bg-primary text-on-primary font-label-md text-label-md"
                  >
                    Xóa bộ lọc
                  </button>
                </div>
              ) : (
                <>
                  <div className={gridClass}>
                    {visibleJobs.map((job) => (
                      <JobCard
                        key={job.id}
                        job={job}
                        favorite={favorites.indexOf(job.id) >= 0}
                        onToggleFavorite={() => toggleFavorite(job.id)}
                        onApply={() => handleApply(job)}
                      />
                    ))}
                  </div>

                  <div className="flex flex-col sm:flex-row items-center justify-between gap-space-md bg-surface-container-lowest p-space-md rounded-xl shadow-sm border border-outline-variant/30">
                    <span className="font-body-md text-body-md text-on-surface-variant order-2 sm:order-1">
                      Hiển thị <span className="font-semibold text-on-surface">{startIndex} - {endIndex}</span> của{' '}
                      <span className="font-semibold text-on-surface">{filteredJobs.length}</span> việc làm
                    </span>
                    <div className="flex items-center gap-1 order-1 sm:order-2">
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setPage(safePage - 1)}
                        className="w-9 h-9 rounded-lg flex items-center justify-center text-outline hover:bg-surface-container hover:text-on-surface transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                        title="Trang trước"
                      >
                        <span className="material-symbols-outlined text-[20px]">chevron_left</span>
                      </button>
                      {getPageNumbers(safePage, totalPages).map((pageNumber, index) =>
                        pageNumber === 'ellipsis' ? (
                          <span
                            key={`ellipsis-${index}`}
                            className="px-1 text-on-surface-variant font-label-md text-label-md select-none"
                          >
                            ...
                          </span>
                        ) : (
                          <button
                            key={pageNumber}
                            type="button"
                            onClick={() => setPage(pageNumber)}
                            className={`w-9 h-9 rounded-lg font-label-md text-label-md flex items-center justify-center transition-colors ${
                              pageNumber === safePage
                                ? 'bg-primary text-on-primary font-bold shadow-sm'
                                : 'text-on-surface hover:bg-surface-container'
                            }`}
                          >
                            {pageNumber}
                          </button>
                        )
                      )}
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => setPage(safePage + 1)}
                        className="w-9 h-9 rounded-lg flex items-center justify-center text-on-surface hover:bg-surface-container transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                        title="Trang tiếp theo"
                      >
                        <span className="material-symbols-outlined text-[20px]">chevron_right</span>
                      </button>
                    </div>
                    <div className="hidden md:flex items-center gap-2 order-3">
                      <span className="font-label-sm text-label-sm text-on-surface-variant">Xem:</span>
                      <div className="relative">
                        <select
                          className="bg-surface-container-low font-label-sm text-label-sm text-on-surface pl-2.5 pr-7 py-1 rounded-lg border-0 outline-none cursor-pointer appearance-none"
                          value={pageSize}
                          onChange={(event) => {
                            setPageSize(Number(event.target.value));
                            setPage(1);
                          }}
                          aria-label="Số việc làm mỗi trang"
                        >
                          <option value={8}>8 việc làm / trang</option>
                          <option value={16}>16 việc làm / trang</option>
                          <option value={24}>24 việc làm / trang</option>
                        </select>
                        <span className="material-symbols-outlined text-outline text-[16px] absolute right-1.5 top-1 pointer-events-none">
                          expand_more
                        </span>
                      </div>
                    </div>
                  </div>
                </>
              )}

              <section className="relative overflow-hidden rounded-xl bg-surface-container-high border border-outline-variant/40 p-space-lg">
                <div className="absolute -right-10 -bottom-10 w-60 h-60 rounded-full bg-primary/10 blur-2xl pointer-events-none" />
                <div className="relative z-10 flex flex-col md:flex-row items-center justify-between gap-space-lg">
                  <div className="flex items-center gap-space-md">
                    <div className="w-14 h-14 rounded-2xl bg-primary text-on-primary flex items-center justify-center shadow-md flex-shrink-0">
                      <span className="material-symbols-outlined text-[32px]">upload_file</span>
                    </div>
                    <div className="flex flex-col">
                      <div className="flex items-center gap-2">
                        <h3 className="font-headline-sm text-headline-sm text-on-surface font-bold">
                          Bạn chưa tìm thấy vị trí vừa ý?
                        </h3>
                        <span className="px-2 py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-label-sm text-label-sm font-semibold">
                          Tự động hóa
                        </span>
                      </div>
                      <p className="font-body-md text-body-md text-on-surface-variant mt-0.5 max-w-xl">
                        Tải lên CV để AI tự động phân tích kỹ năng, gợi ý việc làm chính xác và chuẩn bị bộ câu hỏi phỏng
                        vấn phù hợp nhất với bạn!
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-space-sm flex-shrink-0 w-full md:w-auto">
                    <Link
                      to={cvLink}
                      className="w-full md:w-auto px-space-lg py-2.5 bg-gradient-to-r from-primary to-secondary text-on-primary rounded-lg font-label-lg text-label-lg flex items-center justify-center gap-2 shadow-sm hover:opacity-95 active:scale-[0.99] transition-all no-underline"
                    >
                      <span className="material-symbols-outlined text-[20px]">cloud_upload</span>
                      Tải lên CV ngay
                    </Link>
                  </div>
                </div>
              </section>
            </div>
          </div>
        </section>
      </div>
    </div>
    </PublicShell>
  );
};

export default PublicJobBoardPage;
