import React from 'react';
import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import AdminAccountSettingsPage from './AdminAccountSettingsPage';
import AdminService from '../../services/admin.service';
import AuthService from '../../services/auth.service';
import { useAuth } from '../../context/AuthContext';
import { UserDetail } from '../../models/User.model';

jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../services/admin.service', () => ({
  __esModule: true,
  default: { getUserDetail: jest.fn(), updateProfile: jest.fn() },
}));
jest.mock('../../services/auth.service', () => ({
  __esModule: true,
  default: { getSessions: jest.fn(), uploadAvatar: jest.fn(), deleteAvatar: jest.fn(), revokeSession: jest.fn() },
}));
jest.mock('../components/PasswordResetAction', () => () => null);

const admin = {
  id: 1,
  email: 'admin@aiinterview.com',
  fullName: 'Super Admin',
  phone: null,
  avatar: null,
  role: 'ROLE_ADMIN',
  status: 'ACTIVE',
  createdAt: '2026-11-30T10:00:00',
  updatedAt: '2026-12-27T10:00:00',
} as UserDetail;

const mockedAdmin = AdminService as jest.Mocked<typeof AdminService>;
const mockedAuth = AuthService as jest.Mocked<typeof AuthService>;

const renderPage = async (avatar: string | null = null) => {
  mockedAdmin.getUserDetail.mockResolvedValue({ data: { data: { ...admin, avatar } } } as any);
  const view = render(<AdminAccountSettingsPage />);
  await screen.findByText('ID: #1');
  return view;
};

const chooseImage = (container: HTMLElement) => {
  const input = container.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [new File(['image'], 'photo.png', { type: 'image/png' })] } });
};

beforeEach(() => {
  jest.clearAllMocks();
  (useAuth as jest.Mock).mockReturnValue({ user: admin, logout: jest.fn() });
  mockedAuth.getSessions.mockResolvedValue({ data: { data: [] } } as any);
  mockedAuth.uploadAvatar.mockResolvedValue({ data: { message: 'Đã cập nhật ảnh đại diện' } } as any);
  mockedAuth.deleteAvatar.mockResolvedValue({ data: { message: 'Đã xóa ảnh đại diện' } } as any);
});

it('enables save for an image-only change and sends the image only when saving', async () => {
  const { container } = await renderPage();
  const save = screen.getByRole('button', { name: /Lưu thông tin cá nhân/ });
  expect(save).toBeDisabled();
  chooseImage(container);

  await waitFor(() => expect(save).toBeEnabled());
  expect(mockedAuth.uploadAvatar).not.toHaveBeenCalled();
  expect(mockedAdmin.updateProfile).not.toHaveBeenCalled();
  expect(screen.getByAltText('Super Admin')).toHaveAttribute('src', expect.stringContaining('data:image/png;base64,'));

  fireEvent.click(save);
  await waitFor(() => expect(mockedAuth.uploadAvatar).toHaveBeenCalledTimes(1));
  expect(mockedAdmin.updateProfile).not.toHaveBeenCalled();
  await waitFor(() => expect(save).toBeDisabled());
  expect(await screen.findByText('Đã lưu ảnh đại diện mới.')).toBeInTheDocument();
});

it('cancels a selected image without sending it to the server', async () => {
  const { container } = await renderPage();
  chooseImage(container);
  await waitFor(() => expect(screen.getByRole('button', { name: /Lưu thông tin cá nhân/ })).toBeEnabled());

  fireEvent.click(screen.getByRole('button', { name: 'Hủy thay đổi' }));
  expect(screen.getByRole('button', { name: /Lưu thông tin cá nhân/ })).toBeDisabled();
  expect(screen.queryByAltText('Super Admin')).not.toBeInTheDocument();
  expect(mockedAuth.uploadAvatar).not.toHaveBeenCalled();
});

it('saves an avatar removal only after pressing save', async () => {
  await renderPage('data:image/png;base64,old');
  fireEvent.click(screen.getByRole('button', { name: /Xóa ảnh/ }));
  expect(mockedAuth.deleteAvatar).not.toHaveBeenCalled();
  const save = screen.getByRole('button', { name: /Lưu thông tin cá nhân/ });
  expect(save).toBeEnabled();

  fireEvent.click(save);
  await waitFor(() => expect(mockedAuth.deleteAvatar).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(save).toBeDisabled());
  expect(mockedAdmin.updateProfile).not.toHaveBeenCalled();
});

it('keeps the image pending for retry when text saves but avatar upload fails', async () => {
  const { container } = await renderPage();
  mockedAdmin.updateProfile.mockResolvedValue({
    data: { data: { user: { ...admin, fullName: 'Admin Updated' } } },
  } as any);
  mockedAuth.uploadAvatar.mockRejectedValueOnce(new Error('Upload failed'));
  fireEvent.change(screen.getByPlaceholderText('Nhập họ và tên đầy đủ'), { target: { value: 'Admin Updated' } });
  chooseImage(container);
  const save = screen.getByRole('button', { name: /Lưu thông tin cá nhân/ });
  await waitFor(() => expect(save).toBeEnabled());

  fireEvent.click(save);
  expect(await screen.findByText(/Họ tên\/số điện thoại đã lưu, nhưng ảnh chưa lưu/)).toBeInTheDocument();
  expect(save).toBeEnabled();
  fireEvent.click(save);
  await waitFor(() => expect(mockedAuth.uploadAvatar).toHaveBeenCalledTimes(2));
  expect(mockedAdmin.updateProfile).toHaveBeenCalledTimes(1);
  expect(await screen.findByText('Đã lưu ảnh đại diện mới.')).toBeInTheDocument();
});
