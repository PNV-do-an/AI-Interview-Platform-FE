import httpService from './http.service';
import { ApiResponse } from '../models/Api.model';
import { PagedResponse } from '../models/User.model';
import {
  AnswerEvaluationResponse,
  CreateQuestionSetRequest,
  ProgramSummaryResponse,
  ProgramType,
  QuestionResponse,
  SkillOptionResponse,
  SkillSelection,
  StudyHistoryItemResponse,
  StudyProgramResponse,
  StudyQuestionSetResponse,
  StudySubtopicResponse,
  StudyTopicAnswersResponse,
  TopicResponse,
} from '../models/Study.model';

const STUDY = '/api/v1/study';

const StudyService = {
  getSkillOptions: () =>
    httpService.get<ApiResponse<SkillOptionResponse[]>>(`${STUDY}/skill-options`),

  getSubtopics: (skillName: string) =>
    httpService.get<ApiResponse<StudySubtopicResponse[]>>(`${STUDY}/subtopics`, { params: { skillName } }),

  getQuestionSets: (params: { skillName: string; difficulty: string; type?: string; language?: string }) =>
    httpService.get<ApiResponse<StudyQuestionSetResponse[]>>(`${STUDY}/question-sets`, { params }),

  createQuestionSet: (body: CreateQuestionSetRequest) =>
    httpService.post<ApiResponse<StudyQuestionSetResponse>>(`${STUDY}/question-sets`, body),

  generateProgram: (body: {
    programType?: ProgramType;
    targetPosition?: string;
    questionsPerTopic?: number;
    gapSkills?: string[];
    skills: SkillSelection[];
  }) =>
    httpService.post<ApiResponse<StudyProgramResponse>>(`${STUDY}/generate`, body),

  getPrograms: () =>
    httpService.get<ApiResponse<StudyProgramResponse[]>>(`${STUDY}/programs`),

  getProgram: (id: number) =>
    httpService.get<ApiResponse<StudyProgramResponse>>(`${STUDY}/programs/${id}`),

  getProgramTopics: (id: number) =>
    httpService.get<ApiResponse<TopicResponse[]>>(`${STUDY}/programs/${id}/topics`),

  getTopicQuestions: (topicId: number, params: { page?: number; size?: number }) =>
    httpService.get<ApiResponse<PagedResponse<QuestionResponse>>>(`${STUDY}/topics/${topicId}/questions`, { params }),

  submitAnswer: (topicId: number, body: { questionId: number; answer: string }) =>
    httpService.post<ApiResponse<AnswerEvaluationResponse>>(`${STUDY}/topics/${topicId}/answer`, body),

  getSummary: (id: number) =>
    httpService.get<ApiResponse<ProgramSummaryResponse>>(`${STUDY}/programs/${id}/summary`),

  getAnswers: (id: number, topicId?: number) =>
    httpService.get<ApiResponse<StudyTopicAnswersResponse[]>>(`${STUDY}/programs/${id}/answers`, {
      params: topicId == null ? undefined : { topicId },
    }),

  getHistory: (params: { page?: number; size?: number }) =>
    httpService.get<ApiResponse<PagedResponse<StudyHistoryItemResponse>>>(`${STUDY}/history`, { params }),
};

export default StudyService;
