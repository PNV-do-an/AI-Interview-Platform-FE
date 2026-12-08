import { useCallback, useState } from 'react';
import StudyService from '../services/study.service';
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
  TopicResponse,
  StudyTopicAnswersResponse,
} from '../models/Study.model';

export const useStudyController = () => {
  const [programs, setPrograms] = useState<StudyProgramResponse[]>([]);
  const [program, setProgram] = useState<StudyProgramResponse | null>(null);
  const [topics, setTopics] = useState<TopicResponse[]>([]);
  const [questions, setQuestions] = useState<PagedResponse<QuestionResponse> | null>(null);
  const [evaluation, setEvaluation] = useState<AnswerEvaluationResponse | null>(null);
  const [skillOptions, setSkillOptions] = useState<SkillOptionResponse[]>([]);
  const [subtopics, setSubtopics] = useState<StudySubtopicResponse[]>([]);
  const [questionSets, setQuestionSets] = useState<StudyQuestionSetResponse[]>([]);
  const [summary, setSummary] = useState<ProgramSummaryResponse | null>(null);
  const [studyLog, setStudyLog] = useState<StudyTopicAnswersResponse[]>([]);
  const [history, setHistory] = useState<PagedResponse<StudyHistoryItemResponse> | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const clearMessages = () => { setError(''); setSuccessMsg(''); };
  const resetStudy = useCallback(() => {
    setProgram(null); setTopics([]); setQuestions(null); setEvaluation(null);
    setSummary(null); setStudyLog([]);
  }, []);

  const generateProgram = useCallback(async (body: {
    programType?: ProgramType;
    targetPosition?: string;
    questionsPerTopic?: number;
    gapSkills?: string[];
    skills: SkillSelection[];
  }) => {
    clearMessages();
    setLoading(true);
    try {
      const res = await StudyService.generateProgram(body);
      const data = res.data.data!;
      setPrograms((prev) => [data, ...prev.filter((p) => p.id !== data.id)]);
      setSuccessMsg(res.data.message || 'Tạo chương trình ôn tập thành công');
      return data;
    } catch (e: any) {
      setError(e.response?.data?.message || 'Tạo chương trình ôn tập thất bại');
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchSkillOptions = useCallback(async () => {
    try {
      const res = await StudyService.getSkillOptions();
      setSkillOptions(res.data.data ?? []);
    } catch (e: any) {
      setError(e.response?.data?.message || 'Không tải được kỹ năng từ CV');
    }
  }, []);

  const fetchSubtopics = useCallback(async (skillName: string) => {
    try {
      const res = await StudyService.getSubtopics(skillName);
      setSubtopics(res.data.data ?? []);
      return res.data.data ?? [];
    } catch (e: any) {
      setError(e.response?.data?.message || 'Không tải được subtopic');
      setSubtopics([]);
      return [];
    }
  }, []);

  const fetchQuestionSets = useCallback(async (params: { skillName: string; difficulty: string; type?: string; language?: string }) => {
    try {
      const res = await StudyService.getQuestionSets(params);
      setQuestionSets(res.data.data ?? []);
      return res.data.data ?? [];
    } catch (e: any) {
      setError(e.response?.data?.message || 'Không tải được bộ câu hỏi');
      setQuestionSets([]);
      return [];
    }
  }, []);

  const createQuestionSet = useCallback(async (body: CreateQuestionSetRequest) => {
    clearMessages();
    setLoading(true);
    try {
      const res = await StudyService.createQuestionSet(body);
      const data = res.data.data ?? null;
      setSuccessMsg(res.data.message || 'Tạo bộ câu hỏi thành công');
      if (data) setQuestionSets((current) => [data, ...current.filter((item) => item.setId !== data.setId)]);
      return data;
    } catch (e: any) {
      setError(e.response?.data?.message || 'Tạo bộ câu hỏi thất bại');
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchPrograms = useCallback(async () => {
    try {
      const res = await StudyService.getPrograms();
      setPrograms(res.data.data ?? []);
    } catch (e: any) {
      setError(e.response?.data?.message || 'Không tải được danh sách chương trình');
    }
  }, []);

  const fetchProgram = useCallback(async (id: number) => {
    try {
      const res = await StudyService.getProgram(id);
      setProgram(res.data.data ?? null);
      return res.data.data ?? null;
    } catch (e: any) {
      setError(e.response?.data?.message || 'Không tải được chương trình');
      return null;
    }
  }, []);

  const fetchTopics = useCallback(async (id: number) => {
    try {
      const res = await StudyService.getProgramTopics(id);
      setTopics(res.data.data ?? []);
    } catch (e: any) {
      setError(e.response?.data?.message || 'Không tải được danh sách chủ đề');
    }
  }, []);

  const fetchSummary = useCallback(async (id: number) => {
    try {
      const res = await StudyService.getSummary(id);
      setSummary(res.data.data ?? null);
    } catch (e: any) {
      setError(e.response?.data?.message || 'Không tải được tổng quan chương trình');
    }
  }, []);

  const fetchStudyLog = useCallback(async (id: number, topicId?: number) => {
    try {
      const res = await StudyService.getAnswers(id, topicId);
      setStudyLog(res.data.data ?? []);
    } catch (e: any) {
      setError(e.response?.data?.message || 'Không tải được lịch sử trả lời');
    }
  }, []);

  const fetchHistory = useCallback(async (page = 0, size = 10) => {
    try {
      const res = await StudyService.getHistory({ page, size });
      setHistory(res.data.data ?? null);
    } catch (e: any) {
      setError(e.response?.data?.message || 'Không tải được lịch sử ôn tập');
    }
  }, []);

  const fetchQuestions = useCallback(async (topicId: number, page: number, size: number) => {
    setLoading(true);
    try {
      const res = await StudyService.getTopicQuestions(topicId, { page, size });
      setQuestions(res.data.data ?? null);
      setEvaluation(null);
    } catch (e: any) {
      setError(e.response?.data?.message || 'Không tải được câu hỏi');
    } finally {
      setLoading(false);
    }
  }, []);

  const submitAnswer = useCallback(async (topicId: number, questionId: number, answer: string) => {
    clearMessages();
    setLoading(true);
    try {
      const res = await StudyService.submitAnswer(topicId, { questionId, answer });
      setEvaluation(res.data.data ?? null);
      return res.data.data ?? null;
    } catch (e: any) {
      setError(e.response?.data?.message || 'Không đánh giá được câu trả lời');
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  return {
    programs, program, topics, questions, evaluation, skillOptions, subtopics, questionSets, summary, studyLog, history,
    loading, error, successMsg,
    resetStudy, generateProgram, fetchSkillOptions, fetchSubtopics, fetchQuestionSets, createQuestionSet, fetchPrograms, fetchProgram, fetchTopics, fetchSummary,
    fetchStudyLog, fetchHistory, fetchQuestions,
    submitAnswer, clearMessages,
  };
};
