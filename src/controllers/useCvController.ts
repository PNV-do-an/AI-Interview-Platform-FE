import { useCallback, useState } from 'react';
import CvService from '../services/cv.service';
import {
  CoverLetter, CvParseResponse, CvSkillItem, CvTemplate, GeneratedCv, GeneratedCvSavePayload,
} from '../models/Cv.model';

export const useCvController = () => {
  const [cv, setCv] = useState<CvParseResponse | null>(null);
  const [cvSkills, setCvSkills] = useState<CvSkillItem[]>([]);
  const [letters, setLetters] = useState<CoverLetter[]>([]);
  const [current, setCurrent] = useState<CoverLetter | null>(null);
  const [templates, setTemplates] = useState<CvTemplate[]>([]);
  const [generatedCvs, setGeneratedCvs] = useState<GeneratedCv[]>([]);
  const [currentGeneratedCv, setCurrentGeneratedCv] = useState<GeneratedCv | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const clearMessages = () => { setError(''); setSuccessMsg(''); };

  const fetchMyCv = useCallback(async () => {
    try {
      const res = await CvService.getMyCv();
      setCv(res.data.data ?? null);
    } catch (e: any) {
      setError(e.response?.data?.message || 'Không tải được CV');
    }
  }, []);

  const fetchMySkills = useCallback(async () => {
    try {
      const res = await CvService.getMySkills();
      setCvSkills(res.data.data ?? []);
    } catch (e: any) {
      setError(e.response?.data?.message || 'Không tải được danh sách kỹ năng');
    }
  }, []);

  /** Public endpoint; trả [] khi lỗi để builder dùng fallback tĩnh. */
  const fetchTemplates = useCallback(async () => {
    try {
      const res = await CvService.getTemplates();
      const list = res.data.data ?? [];
      setTemplates(list);
      return list;
    } catch {
      return [];
    }
  }, []);

  const fetchGeneratedCvs = useCallback(async () => {
    try {
      const res = await CvService.getMyGeneratedCvs();
      setGeneratedCvs(res.data.data ?? []);
    } catch (e: any) {
      setError(e.response?.data?.message || 'Không tải được danh sách CV đã lưu');
    }
  }, []);

  const uploadCv = useCallback(async (file: File) => {
    clearMessages();
    setLoading(true);
    try {
      const res = await CvService.uploadCv(file);
      setCv(res.data.data ?? null);
      setSuccessMsg(res.data.message || 'Phân tích CV thành công');
      return res.data.data ?? null;
    } catch (e: any) {
      const responseData = e?.response?.data;
      setError(
        responseData?.message
          || responseData?.detail
          || responseData?.error
          || (e?.code === 'ECONNABORTED'
            ? 'Phân tích CV mất quá nhiều thời gian. Vui lòng thử lại.'
            : null)
          || e?.message
          || 'Tải CV lên thất bại'
      );
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const parseCvText = useCallback(async (cvText: string, targetPositionId?: number) => {
    clearMessages();
    setLoading(true);
    try {
      const res = await CvService.parseCvText(cvText, targetPositionId);
      setCv(res.data.data ?? null);
      setSuccessMsg(res.data.message || 'Phân tích CV thành công');
      return res.data.data ?? null;
    } catch (e: any) {
      setError(e.response?.data?.message || 'Phân tích nội dung CV thất bại');
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const updateTargetPosition = useCallback(async (position: string, level: string) => {
    clearMessages();
    try {
      const res = await CvService.updateTargetPosition(position, level);
      setCv(res.data.data ?? null);
      setSuccessMsg(res.data.message || 'Đã cập nhật vị trí mục tiêu');
      return true;
    } catch (e: any) {
      setError(e.response?.data?.message || 'Cập nhật vị trí mục tiêu thất bại');
      return false;
    }
  }, []);

  const saveGeneratedCv = useCallback(async (body: GeneratedCvSavePayload, id?: number) => {
    clearMessages();
    setLoading(true);
    try {
      const res = id
        ? await CvService.updateGeneratedCv(id, body)
        : await CvService.saveGeneratedCv(body);
      const saved = res.data.data ?? null;
      setCurrentGeneratedCv(saved);
      setSuccessMsg(res.data.message || 'Đã lưu CV');
      if (saved) {
        setGeneratedCvs((currentList) => {
          const rest = currentList.filter((item) => item.id !== saved.id);
          return [saved, ...rest];
        });
      }
      return saved;
    } catch (e: any) {
      setError(e.response?.data?.message || 'Lưu CV thất bại');
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  /** Tải một CV builder đã lưu (GET /generated-cvs/{id}). */
  const loadGeneratedCv = useCallback(async (id: number) => {
    clearMessages();
    try {
      const res = await CvService.getGeneratedCv(id);
      setCurrentGeneratedCv(res.data.data ?? null);
      return res.data.data ?? null;
    } catch (e: any) {
      setError(e.response?.data?.message || 'Không tải được CV đã lưu');
      return null;
    }
  }, []);

  /** AI tạo CV từ template (POST /generated-cvs/generate). */
  const generateCv = useCallback(async (body: { templateId: string; cvId?: number; jobId?: number; title?: string }) => {
    clearMessages();
    setLoading(true);
    try {
      const res = await CvService.generateCv(body);
      const saved = res.data.data ?? null;
      if (saved) {
        setGeneratedCvs((currentList) => {
          const rest = currentList.filter((item) => item.id !== saved.id);
          return [saved, ...rest];
        });
      }
      setCurrentGeneratedCv(saved);
      setSuccessMsg(res.data.message || 'Đã tạo CV từ mẫu');
      return saved;
    } catch (e: any) {
      setError(e.response?.data?.message || 'Tạo CV từ mẫu thất bại');
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  /** Sửa nội dung CV đã tạo (PATCH /generated-cvs/{id}). */
  const updateGeneratedCvContent = useCallback(async (id: number, content: string) => {
    clearMessages();
    try {
      const res = await CvService.updateGeneratedCvContent(id, content);
      setCurrentGeneratedCv(res.data.data ?? null);
      setSuccessMsg(res.data.message || 'Đã cập nhật nội dung CV');
      return true;
    } catch (e: any) {
      setError(e.response?.data?.message || 'Cập nhật nội dung CV thất bại');
      return false;
    }
  }, []);

  const deleteGeneratedCv = useCallback(async (id: number) => {
    clearMessages();
    try {
      await CvService.deleteGeneratedCv(id);
      setGeneratedCvs((currentList) => currentList.filter((item) => item.id !== id));
      setCurrentGeneratedCv((currentCv) => (currentCv?.id === id ? null : currentCv));
      setSuccessMsg('Đã xóa CV');
      return true;
    } catch (e: any) {
      setError(e.response?.data?.message || 'Xóa CV thất bại');
      return false;
    }
  }, []);

  const generateLetter = useCallback(async (body: { jobId?: number; cvId?: number; title: string }) => {
    clearMessages();
    try {
      const res = await CvService.generateLetter(body);
      setCurrent(res.data.data!);
      return res.data.data!;
    } catch (e: any) {
      setError(e.response?.data?.message || 'Tạo thư xin việc thất bại');
      return null;
    }
  }, []);

  const fetchMyLetters = useCallback(async () => {
    try {
      const res = await CvService.getMyLetters();
      setLetters(res.data.data!);
    } catch (e: any) {
      setError(e.response?.data?.message || 'Không tải được danh sách thư');
    }
  }, []);

  /** GET /cover-letters/{id} — mở một thư cụ thể. */
  const fetchLetter = useCallback(async (id: number) => {
    clearMessages();
    try {
      const res = await CvService.getLetter(id);
      setCurrent(res.data.data!);
      return res.data.data ?? null;
    } catch (e: any) {
      setError(e.response?.data?.message || 'Không tải được thư xin việc');
      return null;
    }
  }, []);

  const updateLetter = useCallback(async (id: number, content: string) => {
    clearMessages();
    try {
      const res = await CvService.updateLetter(id, content);
      setCurrent(res.data.data!);
      setSuccessMsg('Thư đã được lưu');
      return true;
    } catch (e: any) {
      setError(e.response?.data?.message || 'Lưu thư thất bại');
      return false;
    }
  }, []);

  const deleteLetter = useCallback(async (id: number) => {
    clearMessages();
    try {
      await CvService.deleteLetter(id);
      setSuccessMsg('Đã xóa thư');
      return true;
    } catch (e: any) {
      setError(e.response?.data?.message || 'Xóa thư thất bại');
      return false;
    }
  }, []);

  return {
    cv, cvSkills, letters, current, templates, generatedCvs, currentGeneratedCv,
    loading, error, successMsg,
    fetchMyCv, fetchMySkills, fetchTemplates, fetchGeneratedCvs, uploadCv, parseCvText, updateTargetPosition,
    saveGeneratedCv, loadGeneratedCv, generateCv, updateGeneratedCvContent, deleteGeneratedCv, setCurrentGeneratedCv,
    generateLetter, fetchMyLetters, fetchLetter, updateLetter, deleteLetter, clearMessages,
  };
};
