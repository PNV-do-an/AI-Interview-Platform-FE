import React from 'react';
import {
  AnswerCriterion,
  RubricEvaluationMetadata,
  ARCHETYPE_LABELS,
} from '../../models/Study.model';

export function RubricEvaluationDetails({ evaluation }: {
  evaluation: RubricEvaluationMetadata & { criteria?: AnswerCriterion[] };
}) {
  return <div className="flex flex-col gap-1 text-ds-body-sm">
    {evaluation.classification && <span className="font-semibold text-primary">Mức luyện tập: {evaluation.classification}</span>}
    <div className="flex flex-wrap gap-2 text-on-surface-variant">
      {evaluation.rubricArchetype && <span>Dạng câu hỏi: {ARCHETYPE_LABELS[evaluation.rubricArchetype] ?? evaluation.rubricArchetype}</span>}
      {evaluation.rubricRevision != null && <span>Bộ tiêu chí phiên bản {evaluation.rubricRevision}</span>}
    </div>
    {(evaluation.criteria ?? []).map((criterion, index) => <div key={criterion.criterionId ?? `${criterion.name}-${index}`} className="flex flex-wrap items-baseline gap-2">
      <span className="font-semibold text-on-surface">{criterion.name}</span>
      {criterion.score != null && <span className="font-semibold text-primary">{criterion.score.toFixed(1)}{criterion.maxScore != null ? `/${criterion.maxScore}` : ''}</span>}
      {criterion.weight != null && <span>Trọng số: {criterion.weight}%</span>}
      {criterion.contribution != null && <span>Đóng góp: {criterion.contribution.toFixed(2)}/10</span>}
      {criterion.comment && <span className="basis-full text-on-surface-variant">{criterion.comment}</span>}
    </div>)}
  </div>;
}
