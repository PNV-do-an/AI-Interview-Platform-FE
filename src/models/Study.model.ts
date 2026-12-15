/**
 * Model khớp DTO Study Program của BE (/api/v1/study/*).
 * createdAt/completedAt là LocalDateTime naive — render qua fmtServer của adminKit.
 */
export type ProgramType = 'STUDY' | 'INTERVIEW_PREP';
export type ProgramStatus = 'ACTIVE' | 'COMPLETED' | 'ARCHIVED';
export type DifficultyLevel = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'MIXED';
export type QuestionType = 'MCQ' | 'ESSAY';
export type QuestionArchetype = 'DEFINITION' | 'COMPARISON' | 'APPLICATION' | 'DEBUGGING' | 'TRADE_OFF' | 'SCENARIO';
export type SubtopicSource = 'ADMIN' | 'AI_SUGGESTED';
export type SubtopicStatus = 'ACTIVE' | 'MERGED';
export type StudySetStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';
export type QuestionSetScope = 'STUDY' | 'INTERVIEW';
export type QuestionReviewStatus = 'AUTO_APPROVED' | 'APPROVED' | 'REJECTED';

export interface SkillOptionResponse {
  skillName: string;
  skillKey: string;
  recommended: boolean | null;
  suggestedDifficulty: DifficultyLevel | null;
}

export interface SkillSelection {
  skillName: string;
  difficulty: DifficultyLevel;
  setId?: number;
}

export interface StudySubtopicResponse {
  id: number;
  subtopicKey: string;
  subtopicName: string;
  source: SubtopicSource;
  setCount: number;
}

export interface SkillSubtopicResponse {
  id: number;
  skillKey: string;
  subtopicKey: string;
  subtopicName: string;
  source: SubtopicSource;
  status: SubtopicStatus;
  sortOrder: number;
}

export interface StudyQuestionSetResponse {
  setId: number;
  setName: string;
  theme: string | null;
  subtopicKey: string | null;
  subtopicName: string | null;
  /** Chủ đề/bối cảnh của bộ, dùng để phân biệt các set cùng subtopic. */
  topic: string | null;
  difficulty: DifficultyLevel;
  questionType: QuestionType;
  language: string | null;
  totalQuestions: number;
  answeredCount: number;
  status: StudySetStatus;
  remainingQuestions: number;
  lastUsedAt: string | null;
  availableAt: string | null;
}

export interface CreateQuestionSetRequest {
  skillName: string;
  difficulty: DifficultyLevel;
  questionType?: QuestionType;
  targetSize?: number;
  subtopicKey?: string;
  focus?: string;
}

export interface AdminQuestionResponse {
  id: number;
  questionText: string;
  options: string | null;
  correctAnswer: string | null;
  explanation: string | null;
  archetype: QuestionArchetype | null;
  reviewStatus: QuestionReviewStatus;
  aiGenerated: boolean | null;
  source: string | null;
  createdAt: string;
}

export interface QuestionDuplicateResponse {
  skillKey: string;
  contentKey: string;
  setCount: number;
  questionCount: number;
}

export interface AdminQuestionSetResponse {
  id: number;
  setName: string;
  scope: QuestionSetScope;
  skillKey: string;
  skillName: string;
  difficulty: DifficultyLevel;
  questionType: QuestionType;
  language: string | null;
  theme: string | null;
  subtopicId: number | null;
  subtopicKey: string | null;
  subtopicName: string | null;
  subtopicSource: SubtopicSource | null;
  timesUsed: number;
  questionCount: number;
  rejectedCount: number;
  createdAt: string;
  questions: AdminQuestionResponse[] | null;
  duplicateWarnings: QuestionDuplicateResponse[] | null;
}

export interface SubtopicSuggestionResponse {
  key: string;
  name: string;
  reason: string;
}

export interface SubtopicCoverageResponse {
  skillKey: string;
  subtopics: Array<{
    subtopicId: number;
    subtopicKey: string;
    subtopicName: string;
    source: SubtopicSource;
    status: SubtopicStatus;
    setCount: number;
    questionCount: number;
    state: string;
    message: string | null;
  }>;
}

export interface StudyProgramResponse {
  id: number;
  title: string;
  description: string;
  programType: ProgramType;
  targetPosition: string | null;
  difficultyLevel: DifficultyLevel;
  status: ProgramStatus;
  totalTopics: number;
  completedTopics: number;
  createdAt: string;
  completedAt: string | null;
}

export interface TopicResponse {
  id: number;
  title: string;
  description: string;
  topicOrder: number;
  difficulty: DifficultyLevel;
  skillTag: string;
  totalQuestions: number;
  completedQuestions: number;
}

export interface QuestionOption {
  key: string;
  text: string;
}

export interface QuestionResponse {
  id: number;
  skillTag: string;
  difficulty: DifficultyLevel;
  questionType: QuestionType;
  questionText: string;
  options: QuestionOption[];
}

export interface RubricEvaluationMetadata {
  rubricArchetype?: QuestionArchetype | null;
  rubricRevision?: number | null;
  classification?: string | null;
  /** Immutable server snapshot; retained for traceability, never substituted with current config. */
  rubricSnapshot?: string | null;
}

export interface AnswerEvaluationResponse extends RubricEvaluationMetadata {
  score: number | null;
  isCorrect: boolean | null;
  feedback: string | null;
  modelAnswer: string | null;
  explanation: string | null;
  strengths: string[];
  improvements: string[];
  criteria: AnswerCriterion[];
}

export interface AnswerCriterion {
  criterionId?: string | null;
  weight?: number | null;
  contribution?: number | null;
  name: string;
  score: number | null;
  maxScore: number | null;
  comment: string | null;
}

export interface ProgramSummaryResponse {
  programId: number;
  stats: {
    totalQuestions: number | null;
    answered: number | null;
    avgScore: number | null;
    bySkill: Array<{ skillName: string; answered: number | null; avgScore: number | null }>;
    byArchetype: Array<{ archetype: QuestionArchetype; answered: number | null; avgScore: number | null }>;
  } | null;
  aiSummary: {
    level: string | null;
    strengths: string[];
    gaps: string[];
    nextSteps: Array<{ skillName: string; subtopicKey: string | null; reason: string | null }>;
    generatedAt: string | null;
  } | null;
  message: string | null;
}

export interface StudyQuestionAnswerResponse extends RubricEvaluationMetadata {
  criteria?: AnswerCriterion[];
  questionType?: QuestionType | null;
  questionId: number;
  questionText: string;
  archetype: QuestionArchetype | null;
  userAnswer: string | null;
  score: number | null;
  isCorrect: boolean | null;
  feedback: string | null;
  modelAnswer: string | null;
  strengths: string[];
  improvements: string[];
  attemptCount: number | null;
  submittedAt: string | null;
}

export interface StudyTopicAnswersResponse {
  topicId: number;
  title: string;
  skillName: string | null;
  difficulty: DifficultyLevel | null;
  setName: string | null;
  theme: string | null;
  questions: StudyQuestionAnswerResponse[];
}

export interface StudyHistoryItemResponse {
  id: number;
  title: string;
  status: ProgramStatus;
  skillCount: number | null;
  totalQuestions: number | null;
  answered: number | null;
  avgScore: number | null;
  createdAt: string | null;
  completedAt: string | null;
}

export const PROGRAM_TYPE_LABELS: Record<ProgramType, string> = {
  STUDY: 'Ôn tập kiến thức',
  INTERVIEW_PREP: 'Luyện phỏng vấn',
};

export const PROGRAM_STATUS_LABELS: Record<ProgramStatus, string> = {
  ACTIVE: 'Đang học',
  COMPLETED: 'Đã hoàn thành',
  ARCHIVED: 'Đã lưu trữ',
};

export const DIFFICULTY_LABELS: Record<DifficultyLevel, string> = {
  BEGINNER: 'Cơ bản',
  INTERMEDIATE: 'Trung cấp',
  ADVANCED: 'Nâng cao',
  MIXED: 'Tổng hợp',
};

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  MCQ: 'Trắc nghiệm',
  ESSAY: 'Tự luận',
};

export const ARCHETYPE_LABELS: Record<QuestionArchetype, string> = {
  DEFINITION: 'Định nghĩa', COMPARISON: 'So sánh', APPLICATION: 'Ứng dụng',
  DEBUGGING: 'Debugging', TRADE_OFF: 'Trade-off', SCENARIO: 'Tình huống',
};
