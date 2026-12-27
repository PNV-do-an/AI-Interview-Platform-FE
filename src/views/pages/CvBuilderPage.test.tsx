import React from 'react';
import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import CvBuilderPage from './CvBuilderPage';
import CvService from '../../services/cv.service';
import { useAuth } from '../../context/AuthContext';
import { GeneratedCv } from '../../models/Cv.model';

jest.mock('../../context/AuthContext', () => ({
  useAuth: jest.fn(),
}));

jest.mock('../../services/cv.service', () => ({
  __esModule: true,
  default: {
    getTemplates: jest.fn(),
    getMyGeneratedCvs: jest.fn(),
    saveGeneratedCv: jest.fn(),
    updateGeneratedCv: jest.fn(),
    deleteGeneratedCv: jest.fn(),
  },
}));

const mockedUseAuth = useAuth as jest.Mock;
const mockedCvService = CvService as jest.Mocked<typeof CvService>;

const AUTH_USER = { role: 'ROLE_USER', fullName: 'Nguyễn Minh An', email: 'an@example.com' };

const renderPage = () => render(
  <MemoryRouter>
    <CvBuilderPage />
  </MemoryRouter>,
);

const openClassicTemplate = () => {
  fireEvent.click(screen.getByRole('button', { name: /Chọn mẫu này Classic/ }));
};

beforeEach(() => {
  jest.clearAllMocks();
  window.localStorage.clear();
  mockedUseAuth.mockReturnValue({ user: AUTH_USER, isAuthenticated: false });
  mockedCvService.getTemplates.mockResolvedValue({ data: { data: [] } } as any);
  mockedCvService.getMyGeneratedCvs.mockResolvedValue({ data: { data: [] } } as any);
});

describe('CvBuilderPage', () => {
  it.each(['Modern', 'Editorial', 'Sidebar', 'Executive'])('selects the %s layout and keeps it in the preview', (name) => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`Chọn mẫu này ${name}`) }));

    expect(screen.getByLabelText('Bản xem trước CV được cập nhật theo nội dung biểu mẫu'))
      .toHaveClass(`cv-template-${name.toLowerCase()}`);
    const preview = screen.getByLabelText('Bản xem trước CV được cập nhật theo nội dung biểu mẫu');
    expect(preview.querySelector('.cv-resume-body > .cv-resume-main')).toBeInTheDocument();
    expect(preview.querySelector('.cv-resume-body > .cv-resume-side')).toBeInTheDocument();
  });

  it('places experience and skills in separate columns in the Sidebar layout', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Chọn mẫu này Sidebar/ }));
    fireEvent.change(screen.getByLabelText('Kỹ năng chuyên môn'), { target: { value: 'Figma, UX Research' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Thêm' })[0]);
    fireEvent.change(screen.getByLabelText('Chức danh'), { target: { value: 'UX Designer' } });

    const preview = screen.getByLabelText('Bản xem trước CV được cập nhật theo nội dung biểu mẫu');
    expect(preview.querySelector('.cv-resume-main')).toHaveTextContent('UX Designer');
    expect(preview.querySelector('.cv-resume-side')).toHaveTextContent('Figma');
    expect(preview.querySelector('.cv-resume-side')).not.toHaveTextContent('UX Designer');
  });

  it('updates the live CV preview as profile fields change', () => {
    renderPage();
    openClassicTemplate();

    expect(screen.getByRole('heading', { name: 'Nguyễn Minh An' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Họ và tên'), { target: { value: 'Linh Nguyễn' } });
    fireEvent.change(screen.getByLabelText('Vị trí mong muốn'), { target: { value: 'Product Designer' } });

    expect(screen.getByRole('heading', { name: 'Linh Nguyễn' })).toBeInTheDocument();
    expect(screen.getByText('Product Designer')).toBeInTheDocument();
  });

  it('adds experience entries and reflects them in the preview', () => {
    renderPage();
    openClassicTemplate();

    fireEvent.click(screen.getAllByRole('button', { name: 'Thêm' })[0]);
    fireEvent.change(screen.getByLabelText('Chức danh'), { target: { value: 'UX Designer' } });
    fireEvent.change(screen.getByLabelText('Công ty'), { target: { value: 'Studio North' } });

    expect(screen.getByRole('heading', { name: 'UX Designer' })).toBeInTheDocument();
    expect(screen.getByText('Studio North')).toBeInTheDocument();
  });

  it('opens the browser print dialog from the PDF action', () => {
    const print = jest.spyOn(window, 'print').mockImplementation(() => undefined);
    renderPage();
    openClassicTemplate();

    fireEvent.click(screen.getByRole('button', { name: 'In / lưu PDF' }));

    expect(print).toHaveBeenCalledTimes(1);
    print.mockRestore();
  });

  it('asks anonymous visitors to log in instead of calling the save API', async () => {
    renderPage();
    openClassicTemplate();

    fireEvent.click(screen.getByRole('button', { name: 'Lưu CV' }));

    expect(await screen.findByText(/Bạn cần đăng nhập để lưu CV/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Đăng nhập' })).toHaveAttribute('href', '/login');
    expect(mockedCvService.saveGeneratedCv).not.toHaveBeenCalled();
  });

  it('creates a new CV through the API when the user is authenticated', async () => {
    mockedUseAuth.mockReturnValue({ user: AUTH_USER, isAuthenticated: true });
    mockedCvService.saveGeneratedCv.mockResolvedValue({
      data: {
        data: {
          id: 11,
          templateId: 'classic',
          title: 'CV - Nguyễn Minh An',
          content: '',
          data: null,
          createdAt: '2026-12-04T09:00:00',
          updatedAt: '2026-12-04T09:00:00',
        },
        message: 'Đã lưu CV',
      },
    } as any);

    renderPage();
    openClassicTemplate();
    fireEvent.change(screen.getByLabelText('Vị trí mong muốn'), { target: { value: 'Product Designer' } });

    fireEvent.click(screen.getByRole('button', { name: 'Lưu CV' }));

    await waitFor(() => expect(mockedCvService.saveGeneratedCv).toHaveBeenCalledTimes(1));
    expect(mockedCvService.saveGeneratedCv).toHaveBeenCalledWith(expect.objectContaining({
      templateId: 'classic',
      title: 'CV - Nguyễn Minh An',
      data: expect.objectContaining({ name: 'Nguyễn Minh An', title: 'Product Designer' }),
    }));
    expect(await screen.findByText('Đã lưu CV')).toBeInTheDocument();
  });

  it('opens a saved CV and updates it instead of creating a duplicate', async () => {
    const saved: GeneratedCv = {
      id: 7,
      templateId: 'modern',
      title: 'CV - Linh Nguyễn',
      content: 'Linh Nguyễn',
      data: {
        name: 'Linh Nguyễn',
        email: 'linh@example.com',
        phone: '',
        location: '',
        title: 'UX Designer',
        portfolio: '',
        summary: '',
        skills: 'Figma',
        experiences: [],
        education: [],
      },
      createdAt: '2026-12-01T10:00:00',
      updatedAt: '2026-12-01T10:00:00',
    };
    mockedUseAuth.mockReturnValue({ user: AUTH_USER, isAuthenticated: true });
    mockedCvService.getMyGeneratedCvs.mockResolvedValue({ data: { data: [saved] } } as any);
    mockedCvService.updateGeneratedCv.mockResolvedValue({
      data: { data: saved, message: 'Đã cập nhật CV' },
    } as any);

    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Mở/ }));

    expect(screen.getByRole('heading', { name: 'Linh Nguyễn' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cập nhật CV' }));

    await waitFor(() => expect(mockedCvService.updateGeneratedCv).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ templateId: 'modern', data: expect.objectContaining({ name: 'Linh Nguyễn' }) }),
    ));
    expect(mockedCvService.saveGeneratedCv).not.toHaveBeenCalled();
  });
});
