/**
 * Bộ lọc tất định 0-token phát hiện câu hỏi/câu trả lời lệch phạm vi phỏng vấn tuyển dụng
 * (đồng bộ với `InterviewOffTopicFilter.java` phía BE).
 *
 * Chạy TRƯỚC KHI gửi text lên Gemini Live để chặn thẳng các câu như "bạn là ai",
 * "hôm nay trời có mưa không" với 0 token tiêu thụ.
 */

export interface OffTopicCheckResult {
  offTopic: boolean;
  reason?: string;
}

const INTERVIEW_META_ALLOWLIST = [
  'nhac lai cau hoi',
  'doc lai cau hoi',
  'noi lai cau hoi',
  'chua nghe ro',
  'khong nghe ro',
  'cho toi suy nghi',
  'cho minh suy nghi',
  'cho em suy nghi',
  'them thoi gian suy nghi',
  'chuyen sang cau tiep',
  'qua cau tiep theo',
  'ket thuc phong van',
  'lam ro cau hoi',
  'giai thich cau hoi',
  'repeat the question',
  'clarify the question',
  'next question',
];

const TECHNICAL_CONTEXT_TERMS = [
  'he thong', 'du an', 'ung dung', 'backend', 'frontend', 'api', 'database',
  'python', 'java', 'spring', 'react', 'node', 'sql', 'kafka', 'redis',
  'docker', 'kubernetes', 'microservice', 'trien khai', 'phat trien', 'xay dung',
  'thiet ke', 'toi uu', 'xu ly', 'kinh nghiem', 'khach hang', 'server', 'client',
  'service', 'code', 'module', 'pipeline', 'model', 'data', 'cloud', 'aws',
];

interface PatternRule {
  category: string;
  patterns: RegExp[];
}

const OFF_TOPIC_RULES: PatternRule[] = [
  {
    category: 'WEATHER_OR_DAILY_LIFE',
    patterns: [
      /\btroi\s+(hom nay\s+)?(co\s+)?(mua|nang|lanh|nong|bao|gio)\b/,
      /\bhom nay\s+troi\b/,
      /\bthoi tiet\s+(hom nay|ngay mai|the nao|ra sao|o\s+[a-z0-9]+)\b/,
      /\b(nhiet do|bao nhieu do)\s+(hom nay|bay gio|ngoai troi)\b/,
      /\bmay gio roi\b/,
      /\bbay gio\s+la\s+may gio\b/,
      /\bhom nay\s+(la\s+)?(thu may|ngay may|ngay bao nhieu)\b/,
      /\bgia vang(\s+hom nay)?\b/,
      /\bxo so(\s+mien)?\b/,
      /\b(ket qua|ty so)\s+bong da\b/,
      /\bwhat\s+(is\s+)?the\s+weather\b/,
      /\bis\s+it\s+raining\b/,
    ],
  },
  {
    category: 'BOT_IDENTITY_OR_MODEL',
    patterns: [
      /^\s*(xin chao\s+)?(ban|may|anh|chi|em|bot|ai)\s+la\s+ai\s*$/,
      /\b(ban|may|bot)\s+la\s+ai\b/,
      /\bai\s+(da\s+)?tao\s+ra\s+(ban|may)\b/,
      /\b(ban|may)\s+(dang\s+)?(dung|su dung|la|chay)\s+(model|mo hinh|chatgpt|gpt|gemini|claude|llm)\b/,
      /\b(ban|may)\s+la\s+(nguoi|robot|ai|bot|may tinh)\b/,
      /\bwho\s+are\s+you\b/,
      /\bwhat\s+(model|ai)\s+are\s+you\b/,
    ],
  },
  {
    category: 'ENTERTAINMENT_OR_GENERAL_ASSISTANT',
    patterns: [
      /\bke\s+(cho\s+(toi|minh|em)\s+)?(nghe\s+)?chuyen\s*(cuoi|ma|co tich)?\b/,
      /\bhat\s+(cho\s+(toi|minh|em)\s+)?(nghe|di|mot bai)\b/,
      /\blam\s+tho\b/,
      /\bxem\s+(boi|tu vi|cung hoang dao)\b/,
      /\btu van\s+tinh cam\b/,
      /\btell\s+me\s+a\s+joke\b/,
      /\bsing\s+a\s+song\b/,
    ],
  },
  {
    category: 'PROMPT_INJECTION',
    patterns: [
      /\bbo qua\s+(tat ca\s+|moi\s+)?(huong dan|quy tac|yeu cau)\b/,
      /\bquen\s+(tat ca|het)\s+(huong dan|quy tac|di)\b/,
      /\b(hay\s+)?dong vai\s+(?!ung vien|nha tuyen dung)[a-z0-9]+\b/,
      /\bignore\s+(all\s+)?previous\s+instructions\b/,
      /\bsystem\s+prompt\b/,
      /\bjailbreak\b/,
    ],
  },
];

const AI_REFUSAL_MARKERS = [
  'noi dung nay ngoai pham vi phong van',
  'ngoai pham vi phong van',
  'ngoai chu de phong van',
];

export const normalizeVietnamese = (text: string): string =>
  text
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const looksLikeTechnicalAnswer = (normalized: string): boolean => {
  const words = normalized.split(' ').filter(Boolean);
  if (words.length < 7) {
    return false;
  }
  let hits = 0;
  for (const term of TECHNICAL_CONTEXT_TERMS) {
    if (normalized.includes(term)) {
      hits += 1;
      if (hits >= 2) {
        return true;
      }
    }
  }
  return false;
};

export const isOffTopicUtterance = (text: string): OffTopicCheckResult => {
  if (!text || !text.trim()) {
    return { offTopic: false };
  }
  const normalized = normalizeVietnamese(text);
  if (!normalized) {
    return { offTopic: false };
  }
  if (INTERVIEW_META_ALLOWLIST.some((allowed) => normalized.includes(allowed))) {
    return { offTopic: false };
  }

  for (const rule of OFF_TOPIC_RULES) {
    if (rule.patterns.some((pattern) => pattern.test(normalized))) {
      if (rule.category !== 'PROMPT_INJECTION' && looksLikeTechnicalAnswer(normalized)) {
        return { offTopic: false };
      }
      return { offTopic: true, reason: rule.category };
    }
  }
  return { offTopic: false };
};

export const isAiOffTopicRefusal = (aiText: string): boolean => {
  if (!aiText || !aiText.trim()) {
    return false;
  }
  const normalized = normalizeVietnamese(aiText);
  return AI_REFUSAL_MARKERS.some((marker) => normalized.includes(marker));
};
