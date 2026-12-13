import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import PasswordResetAction from './PasswordResetAction';
import AuthService from '../../services/auth.service';

jest.mock('../../services/auth.service', () => ({ __esModule: true, default: { forgotPassword: jest.fn() } }));
const forgotPassword = AuthService.forgotPassword as jest.Mock;
beforeEach(() => forgotPassword.mockReset());

test('sends only on click, blocks duplicate requests and shows server confirmation', async () => {
  let resolve: (value: unknown) => void = () => {};
  forgotPassword.mockImplementation(() => new Promise(done => { resolve = done; }));
  render(<PasswordResetAction email="person@example.com" />);
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(forgotPassword).not.toHaveBeenCalled();
  const button = screen.getByRole('button');
  fireEvent.click(button);
  fireEvent.click(button);
  expect(forgotPassword).toHaveBeenCalledTimes(1);
  expect(forgotPassword).toHaveBeenCalledWith('person@example.com');
  expect((button as HTMLButtonElement).disabled).toBe(true);
  await act(async () => { resolve({ data: { message: 'Request accepted' } }); });
  expect(screen.getByRole('status').textContent).toBe('Request accepted');
  expect((button as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(button);
  expect(forgotPassword).toHaveBeenCalledTimes(1);
});

test('shows API errors and allows retry without reporting success', async () => {
  forgotPassword.mockRejectedValue(new Error('Network unavailable'));
  render(<PasswordResetAction email="person@example.com" />);
  fireEvent.click(screen.getByRole('button'));
  await screen.findByRole('alert');
  expect(screen.queryByRole('status')).toBeNull();
  expect((screen.getByRole('button') as HTMLButtonElement).disabled).toBe(false);
});

test('does not submit when account email is unavailable', () => {
  render(<PasswordResetAction email="" />);
  fireEvent.click(screen.getByRole('button'));
  expect(forgotPassword).not.toHaveBeenCalled();
});

