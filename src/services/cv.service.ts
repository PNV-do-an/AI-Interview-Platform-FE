import httpService from './http.service';
import { ApiResponse } from '../models/Api.model';
import {
  CoverLetter, CvParseResponse, CvSkillItem, CvTemplate, GeneratedCv, GeneratedCvSavePayload,
} from '../models/Cv.model';

const CV = '/api/v1/cv';
const GENERATED = '/api/v1/generated-cvs';
const LETTERS = '/api/v1/cover-letters';

const CvService = {
  /** Multipart: instance axios đặt Content-Type application/json nên phải override ở đây,
   *  nếu không axios 1.x biến FormData thành chuỗi JSON và BE báo "not a multipart request".
   *  Với header multipart/form-data, adapter xhr sẽ bỏ nó và để browser tự gắn boundary. */
  uploadCv: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return httpService.post<ApiResponse<CvParseResponse>>(`${CV}/upload`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  getMyCv: () =>
    httpService.get<ApiResponse<CvParseResponse>>(CV),

  /** POST /api/v1/cv/parse-text — dán nội dung CV dạng text, AI phân tích. */
  parseCvText: (cvText: string, targetPositionId?: number) =>
    httpService.post<ApiResponse<CvParseResponse>>(`${CV}/parse-text`, { cvText, targetPositionId }),

  updateTargetPosition: (position: string, level: string) =>
    httpService.put<ApiResponse<CvParseResponse>>(`${CV}/position`, { position, level }),

  getMySkills: () =>
    httpService.get<ApiResponse<CvSkillItem[]>>(`${CV}/skills`),

  /** Public: builder vẫn dùng được trước khi đăng nhập. */
  getTemplates: () =>
    httpService.get<ApiResponse<CvTemplate[]>>(`${CV}/templates`),

  getMyGeneratedCvs: () =>
    httpService.get<ApiResponse<GeneratedCv[]>>(`${GENERATED}/my`),

  getGeneratedCv: (id: number) =>
    httpService.get<ApiResponse<GeneratedCv>>(`${GENERATED}/${id}`),

  saveGeneratedCv: (body: GeneratedCvSavePayload) =>
    httpService.post<ApiResponse<GeneratedCv>>(GENERATED, body),

  updateGeneratedCv: (id: number, body: GeneratedCvSavePayload) =>
    httpService.put<ApiResponse<GeneratedCv>>(`${GENERATED}/${id}`, body),

  deleteGeneratedCv: (id: number) =>
    httpService.delete<ApiResponse<void>>(`${GENERATED}/${id}`),

  /** POST /api/v1/generated-cvs/generate — AI tạo CV từ template. */
  generateCv: (body: { templateId: string; cvId?: number; jobId?: number; title?: string }) =>
    httpService.post<ApiResponse<GeneratedCv>>(`${GENERATED}/generate`, body),

  /** PATCH /api/v1/generated-cvs/{id} — sửa nội dung CV đã tạo. */
  updateGeneratedCvContent: (id: number, content: string) =>
    httpService.patch<ApiResponse<GeneratedCv>>(`${GENERATED}/${id}`, { content }),

  generateLetter: (body: { jobId?: number; cvId?: number; title: string }) =>
    httpService.post<ApiResponse<CoverLetter>>(`${LETTERS}/generate`, body),

  getMyLetters: () =>
    httpService.get<ApiResponse<CoverLetter[]>>(`${LETTERS}/my`),

  getLetter: (id: number) =>
    httpService.get<ApiResponse<CoverLetter>>(`${LETTERS}/${id}`),

  updateLetter: (id: number, content: string) =>
    httpService.patch<ApiResponse<CoverLetter>>(`${LETTERS}/${id}`, { content }),

  deleteLetter: (id: number) =>
    httpService.delete<ApiResponse<void>>(`${LETTERS}/${id}`),
};

export default CvService;
