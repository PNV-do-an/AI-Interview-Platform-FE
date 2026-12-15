import http from './http.service';
import { ApiResponse } from '../models/Api.model';
import { QuestionArchetype } from '../models/Study.model';
import { RubricDefinition, RubricInput, RubricPreview } from '../models/Rubric.model';
const base = '/api/v1/admin/rubrics';
const RubricService = {
 list: () => http.get<ApiResponse<RubricDefinition[]>>(base),
 save: (archetype: QuestionArchetype, body: RubricInput) => http.put<ApiResponse<RubricDefinition>>(`${base}/${archetype}`, body),
 preview: (archetype: QuestionArchetype, scores: Record<string, number>) => http.post<ApiResponse<RubricPreview>>(`${base}/${archetype}/preview`, { scores }),
};
export default RubricService;
