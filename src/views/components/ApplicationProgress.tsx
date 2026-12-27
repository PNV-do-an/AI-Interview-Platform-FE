import React from 'react';
import {
  APPLICATION_STATUS_LABELS, ApplicationDetail, ApplicationStatus,
} from '../../models/Program.model';
import { parseServerTimestamp } from '../../utils/date';

const formatDate = (value?: string | null) => {
  const date = value ? parseServerTimestamp(value) : null;
  return date ? date.toLocaleString('vi-VN') : 'Chưa rõ thời gian';
};

const statusLabel = (status: string) =>
  APPLICATION_STATUS_LABELS[status as ApplicationStatus] ?? status;

/** Hiển thị lịch sử đã lưu trên máy chủ; không suy diễn các bước chưa diễn ra. */
const ApplicationProgress: React.FC<{ detail: ApplicationDetail }> = ({ detail }) => {
  const history = detail.statusHistory ?? [];
  return (
    <section aria-label={`Tiến độ đơn ứng tuyển ${detail.id}`} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="m-0 text-lg font-semibold text-slate-900">Tiến độ đơn #{detail.id}</h4>
        <span className="rounded-full bg-indigo-100 px-3 py-1 text-sm font-semibold text-indigo-800">
          {statusLabel(detail.status)}
        </span>
      </div>
      <p className="m-0 text-sm text-slate-600">
        {detail.jobTitle} · {detail.companyName}
      </p>
      {detail.slot && !detail.slot.cancelled && (
        <p className="m-0 text-sm text-slate-700">
          Lịch phỏng vấn: {formatDate(detail.slot.startTime)} – {formatDate(detail.slot.endTime)}
        </p>
      )}
      <ol className="m-0 list-none space-y-3 border-l-2 border-indigo-200 pl-5">
        {history.length === 0 && (
          <li className="relative text-sm text-slate-700">
            <span className="absolute -left-[27px] top-1 h-3 w-3 rounded-full bg-indigo-600" />
            <strong>Đã nộp hồ sơ</strong> · {formatDate(detail.createdAt)}
            <p className="mb-0 mt-1 text-slate-500">Chưa có lịch sử thay đổi trạng thái.</p>
          </li>
        )}
        {history.map((entry, index) => (
          <li key={`${entry.actedAt}-${entry.toStatus}-${index}`} className="relative text-sm text-slate-700">
            <span className="absolute -left-[27px] top-1 h-3 w-3 rounded-full bg-indigo-600" />
            <strong>{statusLabel(entry.toStatus)}</strong>
            <span className="ml-2 text-slate-500">{formatDate(entry.actedAt)}</span>
            {entry.note && <p className="mb-0 mt-1 whitespace-pre-wrap text-slate-600">{entry.note}</p>}
          </li>
        ))}
      </ol>
      {detail.feedback && (
        <p className="m-0 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
          Phản hồi: {detail.feedback}
        </p>
      )}
    </section>
  );
};

export default ApplicationProgress;
