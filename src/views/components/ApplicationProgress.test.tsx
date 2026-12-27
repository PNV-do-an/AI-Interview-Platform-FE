import React from 'react';
import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import ApplicationProgress from './ApplicationProgress';
import { ApplicationDetail } from '../../models/Program.model';

const detail: ApplicationDetail = {
  id: 42,
  jobId: 3,
  jobTitle: 'Backend Developer',
  companyName: 'Công ty A',
  status: 'SHORTLISTED',
  createdAt: '2026-12-25T08:00:00',
  candidateId: 7,
  candidateName: 'Ứng viên A',
  statusHistory: [
    { toStatus: 'PENDING', actedAt: '2026-12-25T08:00:00' },
    { fromStatus: 'PENDING', toStatus: 'SHORTLISTED', actedAt: '2026-12-26T09:00:00' },
  ],
};

it('shows the stored server timeline and current status without inventing future stages', () => {
  render(<ApplicationProgress detail={detail} />);
  expect(screen.getByRole('region', { name: 'Tiến độ đơn ứng tuyển 42' })).toBeInTheDocument();
  expect(screen.getByText('Đang xét')).toBeInTheDocument();
  expect(screen.getAllByText('Qua sơ loại')).toHaveLength(2);
  expect(screen.queryByText('Trúng tuyển')).not.toBeInTheDocument();
});

it('shows a submitted fallback when historical rows are unavailable', () => {
  render(<ApplicationProgress detail={{ ...detail, statusHistory: [] }} />);
  expect(screen.getByText('Đã nộp hồ sơ')).toBeInTheDocument();
  expect(screen.getByText('Chưa có lịch sử thay đổi trạng thái.')).toBeInTheDocument();
});
