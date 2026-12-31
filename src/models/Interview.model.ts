import { AnswerEvaluationResponse, QuestionArchetype } from './Study.model';
export type InterviewMode = 'MOCK' | 'KNOWLEDGE' | 'AVATAR' | 'AI_LIVE';
export type InterviewSessionStatus = 'IN_PROGRESS' | 'COMPLETED';

/** Một lượt hội thoại của phiên AVATAR (BE 012): nháp khi `confirmed=false`, chốt khi `true`. */
export interface InterviewTranscriptEntry {
  index: number;
  questionText: string;
  answerText?: string;
  confirmed: boolean;
  durationSec?: number;
  answeredAt?: string;
}

export interface InterviewQuestion {
  question: string;
  options: string[];
}

export interface InterviewSession {
  id: number;
  mode: InterviewMode;
  topic?: string;
  jobId?: number;
  jobTitle?: string;
  companyName?: string;
  status: InterviewSessionStatus;
  /** Số câu ứng viên đã chọn khi tạo phiên; AVATAR dùng để dừng đúng số câu này. */
  questionCount: number;
  questions: Array<string | InterviewQuestion>;
  currentQuestionIndex: number;
  answeredCount: number;
  overallScore?: number;
  createdAt: string;
  completedAt?: string;
  /** Thời gian trả lời tối đa mỗi câu do admin cấu hình (giây). */
  maxAnswerSeconds?: number;
  /** Admin có bật nhận dạng giọng nói cho phòng phỏng vấn hay không. */
  sttEnabled?: boolean;
  /** Thời lượng đã chốt của phiên AI Live, theo gói khi tạo phiên. */
  liveMaxMinutes?: number;
}

/** GET /api/v1/mock-interviews/config — tham số AI Interview admin đang áp. */
export interface InterviewRuntimeConfig {
  interviewEnabled: boolean;
  defaultQuestionCount: number;
  maxAnswerSeconds: number;
  sttEnabled: boolean;
  liveMaxMinutes: number;
}

/**
 * POST /api/v1/mock-interviews/{id}/live-token — phiên Gemini Live ngắn hạn.
 * `setup` là message FE gửi ngay sau khi mở WebSocket: `{ setup }`.
 */
export interface LiveSessionToken {
  token: string;
  model: string;
  websocketUrl: string;
  voiceName: string;
  language: string;
  maxMinutes: number;
  maxOffTopicStrikes?: number;
  expiresAt: string;
  setup: Record<string, unknown>;
}

export type InterviewStyle = 'BALANCED' | 'TECHNICAL' | 'BEHAVIORAL';

export interface PrepareInterviewRequest {
  jobId: number;
  questionCount?: number;
  language?: string;
  style?: InterviewStyle;
}

export interface InterviewSeedQuestion {
  skillName: string;
  skillKey: string;
  questionText: string;
  archetype: string;
  questionId: number;
  setId: number;
}

export interface InterviewSeedPlan {
  jobId: number;
  jobTitle: string;
  position: string;
  style: InterviewStyle;
  difficulty: string;
  requested: number;
  served: number;
  questions: InterviewSeedQuestion[];
}

export interface AvatarAnswerEvaluationResponse {
  answerId: number;
  questionIndex: number;
  sourceQuestionId: number | null;
  archetype: QuestionArchetype | null;
  status: 'SCORED' | 'UNKNOWN_ARCHETYPE' | 'EVALUATION_FAILED';
  evaluation: AnswerEvaluationResponse | null;
}

export interface InterviewAnswer {
  /** BE lưu envelope kết quả chấm từng câu, gồm metadata và inner evaluation. */
  evaluation?: AvatarAnswerEvaluationResponse | null;
  id: number;
  questionIndex: number;
  question: string;
  answerText?: string;
  /** Danh sách lựa chọn của câu trắc nghiệm (rỗng với phiên tự luận cũ). */
  options?: string[];
  /** Nội dung đáp án đúng do BE trả về cùng kết quả. */
  correctAnswer?: string;
  /** 0-based; vị trí ứng viên đã chọn. */
  selectedOptionIndex?: number;
  /** BE chấm sẵn: true = đúng, false = sai, null/undefined = chưa chấm. */
  correct?: boolean;
  durationSec?: number;
  score?: number;
  feedback?: string;
}

export interface InterviewResult {
  session: InterviewSession;
  answers: InterviewAnswer[];
  /** Mỗi lượt một dòng, cùng thứ tự `answers`; phiên AVATAR dùng mảng này làm transcript. */
  transcript?: InterviewTranscriptEntry[];
  /** Trắc nghiệm: tổng số câu, số câu đúng và điểm tổng do BE tính. */
  totalQuestions?: number;
  correctCount?: number;
  score?: number;
}

export interface StartInterviewRequest {
  mode: InterviewMode;
  jobId?: number;
  topic?: string;
  /** 3..10 câu; AVATAR dùng làm trần lượt hội thoại và tự kết thúc đúng số câu này. AI_LIVE không dùng. */
  questionCount?: number;
}

export interface SubmitAnswerRequest {
  answerText: string;
  /** 0-based, dùng cho câu hỏi trắc nghiệm MOCK/KNOWLEDGE. */
  selectedOptionIndex?: number;
  durationSec?: number;
  /** Chỉ dùng cho phiên hội thoại (AVATAR/AI_LIVE): câu hỏi AI do FE relay lên (BE 012). */
  questionText?: string;
  /** 0-based, khớp lượt hội thoại đã chốt; BE chặn ghi vào lượt chưa tới. */
  questionIndex?: number;
  /** `false` = upsert bản nháp của lượt hiện tại; `true` = chốt lượt. */
  confirm?: boolean;
}

/** Rubric 5 chiều phiên AVATAR — key đúng tên field BE 012 yêu cầu, integer 0..100. */
export interface InterviewRubric {
  chuyenMon: number;
  duAn: number;
  tuDuy: number;
  truyenDat: number;
  mucKhop: number;
}

export const RUBRIC_DIMENSIONS: { key: keyof InterviewRubric; label: string; hint: string }[] = [
  { key: 'chuyenMon', label: 'Chuyên môn', hint: 'Độ chính xác kỹ thuật của câu trả lời' },
  { key: 'duAn', label: 'Kinh nghiệm dự án', hint: 'Ví dụ thực tế và vai trò của bạn trong dự án' },
  { key: 'tuDuy', label: 'Tư duy giải quyết', hint: 'Cách phân tích và lập luận khi gặp bài toán' },
  { key: 'truyenDat', label: 'Truyền đạt', hint: 'Sự mạch lạc, đúng trọng tâm khi trình bày' },
  { key: 'mucKhop', label: 'Mức khớp vị trí', hint: 'Độ phù hợp với yêu cầu của vị trí phỏng vấn' },
];

/** Hằng số FE khai theo yêu cầu `rubricVersion` của BE 012; đổi thang chấm phải tăng version. */
export const AVATAR_RUBRIC_VERSION = 'v1-self-fe-2026-10';

/** Nhận xét từng câu do AI service/BE chấm từ chính câu trả lời của ứng viên. */
export interface InterviewAnswerEvaluation {
  /** 0-based, khớp `questionIndex` của interview_answers. */
  index: number;
  score?: number;
  feedback?: string;
}

export interface InterviewEvaluationRequest {
  rubric: InterviewRubric;
  rubricVersion: string;
  strengths?: string;
  improvements?: string;
  answers?: InterviewAnswerEvaluation[];
}

export interface InterviewReport {
  source?: 'SERVER_ARCHETYPE_RUBRIC' | null;
  status?: 'SCORED' | 'PARTIALLY_SCORED' | 'UNSCORED' | 'NO_CONFIRMED_ANSWERS' | null;
  evaluations?: AvatarAnswerEvaluationResponse[];
  id: number;
  sessionId: number;
  chuyenMon: number | null;
  duAn: number | null;
  tuDuy: number | null;
  truyenDat: number | null;
  mucKhop: number | null;
  /** Do BE tính = trung bình cộng 5 chiều đã làm tròn; body gửi lên bị bỏ qua. */
  overallScore: number | null;
  strengths?: string;
  improvements?: string;
  rubricVersion: string;
  createdAt: string;
}

/** Averages of saved rubric dimensions across the candidate's completed AI interview reports. */
export interface InterviewCompetencyScores {
  chuyenMon: number | null;
  duAn: number | null;
  tuDuy: number | null;
  truyenDat: number | null;
}

export const INTERVIEW_MODE_LABELS: Record<InterviewMode, string> = {
  MOCK: 'Luyện theo tin tuyển dụng',
  KNOWLEDGE: 'Luyện chủ đề kỹ thuật',
  AVATAR: 'Video call với AI',
  AI_LIVE: 'Gọi thoại AI Live',
};
