import { QuestionArchetype } from './Study.model';
export interface RubricCriterion { id: string; name: string; description: string; weight: number; descriptors: string[] }
export interface RubricClassification { label: string; minScore: number }
export interface RubricInput { expectedRevision: number; title: string; criteria: RubricCriterion[]; classifications: RubricClassification[] }
export interface RubricDefinition extends Omit<RubricInput, 'expectedRevision'> { archetype: QuestionArchetype; revision: number; updatedAt: string }
// Contribution shape remains opaque until BE confirms it; score/revision/classification are authoritative.
export interface RubricPreview { score: number; classification: string; revision: number; contributions: unknown }
export const newCriterion = (): RubricCriterion => ({ id: `criterion-${Date.now()}-${Math.random().toString(36).slice(2)}`, name: '', description: '', weight: 100, descriptors: Array(5).fill('') });
export const emptyRubric = (): RubricInput => ({ expectedRevision: 0, title: '', criteria: [newCriterion()], classifications: [{ label: '', minScore: 0 }] });
export const toRubricInput = (r: RubricDefinition): RubricInput => ({ expectedRevision: r.revision, title: r.title, criteria: r.criteria.map(c => ({ ...c, descriptors: [...c.descriptors] })), classifications: r.classifications.map(c => ({ ...c })) });
export function validateRubric(r: RubricInput): string[] {
 const errors: string[] = [];
 if (!r.title.trim()) errors.push('Nhập tên bộ tiêu chí.');
 if (!r.criteria.length) errors.push('Cần ít nhất một tiêu chí.');
 if (new Set(r.criteria.map(c => c.id)).size !== r.criteria.length || r.criteria.some(c => !c.id.trim())) errors.push('Mã tiêu chí phải có giá trị và không trùng nhau.');
 r.criteria.forEach((c, i) => {
  if (!c.name.trim() || !c.description.trim()) errors.push(`Tiêu chí ${i + 1}: nhập tên và mô tả.`);
  if (!Number.isFinite(c.weight) || c.weight <= 0) errors.push(`Tiêu chí ${i + 1}: trọng số phải là số dương.`);
  if (c.descriptors.length !== 5 || c.descriptors.some(d => !d.trim())) errors.push(`Tiêu chí ${i + 1}: cần đúng 5 mô tả cho các mức điểm 0–4.`);
 });
 if (Math.abs(r.criteria.reduce((sum, c) => sum + c.weight, 0) - 100) > 0.000001) errors.push('Tổng trọng số phải bằng 100%.');
 if (!r.classifications.length || r.classifications[0].minScore !== 0) errors.push('Xếp loại đầu tiên phải bắt đầu từ 0 điểm.');
 if (new Set(r.classifications.map(c => c.label.trim().toLocaleLowerCase())).size !== r.classifications.length) errors.push('Nhãn xếp loại không được trùng nhau.');
 r.classifications.forEach((c, i) => {
  if (!c.label.trim() || !Number.isFinite(c.minScore) || c.minScore < 0 || c.minScore > 10 || (i > 0 && c.minScore <= r.classifications[i - 1].minScore)) errors.push(`Xếp loại ${i + 1}: nhập nhãn và ngưỡng tăng dần trong khoảng 0–10.`);
 });
 return errors;
}
