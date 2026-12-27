import React from 'react';
import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useCandidateController } from '../../controllers/useCandidateController';
import { useAuth } from '../../context/AuthContext';
import ProgramService from '../../services/program.service';
import MyApplicationsPage from './MyApplicationsPage';

jest.mock('../../controllers/useCandidateController', () => ({ useCandidateController: jest.fn() }));
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../services/program.service', () => ({
  __esModule: true,
  default: { getApplicationDetail: jest.fn() },
  saveApplicationCv: jest.fn(),
}));

const controller = (content: any[] = [], error = '') => ({
  applications: error ? null : {
    content, totalElements: content.length, totalPages: 1, number: 0, size: 10,
  },
  loading: false,
  error,
  successMsg: '',
  fetchMyApplications: jest.fn(),
  cancelApplication: jest.fn(),
});

beforeEach(() => {
  jest.clearAllMocks();
  (useAuth as jest.Mock).mockReturnValue({ user: { role: 'ROLE_USER', fullName: 'Ứng viên Test' } });
});

it('shows a real empty state without demo metrics or AI claims', () => {
  (useCandidateController as jest.Mock).mockReturnValue(controller());
  render(<MemoryRouter><MyApplicationsPage /></MemoryRouter>);
  expect(screen.getByText('Chưa có đơn ứng tuyển nào')).toBeInTheDocument();
  expect(screen.queryByText(/Khối demo|AI Copilot|AI Coach|Tỷ lệ thành công/)).not.toBeInTheDocument();
});

it('shows an API error rather than incorrectly claiming no applications', () => {
  (useCandidateController as jest.Mock).mockReturnValue(controller([], 'Không tải được đơn ứng tuyển'));
  render(<MemoryRouter><MyApplicationsPage /></MemoryRouter>);
  expect(screen.getByText('Không tải được đơn ứng tuyển')).toBeInTheDocument();
  expect(screen.queryByText('Chưa có đơn ứng tuyển nào')).not.toBeInTheDocument();
});

it('opens the stored timeline for a selected application', async () => {
  const application = {
    id: 42, jobId: 3, jobTitle: 'Backend Developer', companyName: 'Công ty A',
    status: 'SHORTLISTED', createdAt: '2026-12-25T08:00:00', cvFileName: null,
  };
  (useCandidateController as jest.Mock).mockReturnValue(controller([application]));
  (ProgramService.getApplicationDetail as jest.Mock).mockResolvedValue({
    data: { data: {
      ...application, candidateId: 1, candidateName: 'Ứng viên Test',
      statusHistory: [
        { toStatus: 'PENDING', actedAt: '2026-12-25T08:00:00' },
        { toStatus: 'SHORTLISTED', actedAt: '2026-12-26T08:00:00' },
      ],
    } },
  });
  const { container } = render(<MemoryRouter><MyApplicationsPage /></MemoryRouter>);
  expect(screen.getAllByRole('button', { name: 'Rút đơn ứng tuyển' }).length).toBeGreaterThan(0);
  expect(container.querySelector('svg[aria-hidden="true"]')).toBeInTheDocument();
  expect(screen.queryByText('user_cancel')).not.toBeInTheDocument();
  fireEvent.click(screen.getAllByRole('button', { name: /Xem tiến độ/ })[0]);
  expect(await screen.findByRole('region', { name: 'Tiến độ đơn ứng tuyển 42' })).toBeInTheDocument();
  expect(ProgramService.getApplicationDetail).toHaveBeenCalledWith(42);
});
