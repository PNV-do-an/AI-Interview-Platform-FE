import { act, renderHook, waitFor } from '@testing-library/react';
import { useRubricController } from './useRubricController';
import RubricService from '../services/rubric.service';
jest.mock('../services/rubric.service', () => ({ __esModule: true, default: { list: jest.fn(), save: jest.fn(), preview: jest.fn() } }));
const service = RubricService as jest.Mocked<typeof RubricService>;
const definition = { archetype: 'DEFINITION' as const, revision: 3, updatedAt: '2026-12-13', title: 'Định nghĩa', criteria: [{ id: 'a', name: 'Tên', description: 'Mô tả', weight: 100, descriptors: ['0', '1', '2', '3', '4'] }], classifications: [{ label: 'Cơ bản', minScore: 0 }] };
beforeEach(() => { jest.clearAllMocks(); service.list.mockResolvedValue({ data: { success: true, data: [definition] } } as never); });
test('failed save preserves draft/revision and preview remains blocked', async () => {
 service.save.mockRejectedValue(new Error('offline'));
 const { result } = renderHook(() => useRubricController()); await waitFor(() => expect(result.current.loaded).toBe(true));
 act(() => result.current.edit({ ...result.current.draft, title: 'Sửa tên' }));
 await act(async () => { await result.current.save(); await result.current.runPreview(); });
 expect(result.current.draft.title).toBe('Sửa tên'); expect(result.current.dirty).toBe(true); expect(result.current.draft.expectedRevision).toBe(3); expect(service.preview).not.toHaveBeenCalled(); expect(result.current.error).toBeTruthy();
});
test('successful save adopts real revision and preview uses saved criterion IDs', async () => {
 service.save.mockResolvedValue({ data: { success: true, data: { ...definition, revision: 4 } } } as never);
 service.preview.mockResolvedValue({ data: { success: true, data: { score: 0, classification: 'Cơ bản', revision: 4, contributions: [] } } } as never);
 const { result } = renderHook(() => useRubricController()); await waitFor(() => expect(result.current.loaded).toBe(true));
 act(() => result.current.edit({ ...result.current.draft, title: 'Sửa tên' })); await act(async () => { await result.current.save(); });
 expect(result.current.dirty).toBe(false); expect(result.current.draft.expectedRevision).toBe(4);
 await act(async () => { await result.current.runPreview(); }); expect(service.preview).toHaveBeenCalledWith('DEFINITION', { a: 0 }); expect(result.current.preview?.revision).toBe(4);
});
test('cancelled archetype switch retains unsaved draft', async () => {
 const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false);
 const { result } = renderHook(() => useRubricController()); await waitFor(() => expect(result.current.loaded).toBe(true));
 act(() => result.current.edit({ ...result.current.draft, title: 'Chưa lưu' })); act(() => result.current.select('SCENARIO'));
 expect(result.current.archetype).toBe('DEFINITION'); expect(result.current.draft.title).toBe('Chưa lưu'); confirm.mockRestore();
});
test('load error does not enable a new configuration', async () => {
 service.list.mockRejectedValue(new Error('offline')); const { result } = renderHook(() => useRubricController()); await waitFor(() => expect(result.current.loading).toBe(false)); expect(result.current.loaded).toBe(false); expect(result.current.error).toBeTruthy();
});
