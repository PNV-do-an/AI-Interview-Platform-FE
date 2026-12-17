import React from 'react';
import '@testing-library/jest-dom';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import GoogleSignInButton from './GoogleSignInButton';

afterEach(() => {
  delete window.google;
  document.querySelectorAll('script[src="https://accounts.google.com/gsi/client"]').forEach((script) => script.remove());
});

test('renders the visible official Google button and forwards its credential', async () => {
  let callback: (response: { credential: string }) => void = () => {};
  const renderButton = jest.fn((mount: HTMLDivElement) => {
    const iframe = document.createElement('iframe');
    iframe.title = 'Google official';
    mount.appendChild(iframe);
  });
  window.google = {
    accounts: {
      id: {
        initialize: jest.fn((options: { callback: typeof callback }) => { callback = options.callback; }),
        renderButton,
      },
    },
  };
  const onCredential = jest.fn();
  render(
    <GoogleSignInButton clientId="test-client" label="Đăng nhập với Google"
      onCredential={onCredential} onUnavailable={jest.fn()} />
  );

  await waitFor(() => expect(screen.getByTitle('Google official')).toBeVisible());
  expect(screen.queryByRole('button', { name: 'Đăng nhập với Google' })).toBeNull();
  expect(renderButton).toHaveBeenCalledWith(expect.any(HTMLDivElement), expect.objectContaining({ locale: 'vi' }));
  callback({ credential: 'test-id-token' });
  expect(onCredential).toHaveBeenCalledWith('test-id-token');
});

test('explains unavailable Google login when there is no client ID', async () => {
  const onUnavailable = jest.fn();
  render(
    <GoogleSignInButton clientId="" label="Đăng nhập với Google"
      onCredential={jest.fn()} onUnavailable={onUnavailable} />
  );

  const button = await screen.findByRole('button', { name: 'Đăng nhập với Google' });
  fireEvent.click(button);
  expect(onUnavailable).toHaveBeenCalledTimes(1);
});

test('falls back when the Google SDK fails to load', async () => {
  const onUnavailable = jest.fn();
  render(
    <GoogleSignInButton clientId="test-client" label="Đăng nhập với Google"
      onCredential={jest.fn()} onUnavailable={onUnavailable} />
  );
  const script = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
  expect(script).not.toBeNull();
  fireEvent.error(script!);

  const button = await screen.findByRole('button', { name: 'Đăng nhập với Google' });
  fireEvent.click(button);
  expect(onUnavailable).toHaveBeenCalledTimes(1);
});

test('does not hide fallback when GIS produces no iframe', async () => {
  jest.useFakeTimers();
  window.google = {
    accounts: { id: { initialize: jest.fn(), renderButton: jest.fn() } },
  };
  try {
    render(
      <GoogleSignInButton clientId="test-client" label="Đăng nhập với Google"
        onCredential={jest.fn()} onUnavailable={jest.fn()} />
    );
    await act(async () => { await Promise.resolve(); });
    act(() => { jest.advanceTimersByTime(8000); });
    expect(screen.getByRole('button', { name: 'Đăng nhập với Google' })).toBeEnabled();
  } finally {
    jest.useRealTimers();
  }
});

test('enables fallback if the Google SDK never finishes loading', () => {
  jest.useFakeTimers();
  try {
    render(
      <GoogleSignInButton clientId="test-client" label="Đăng nhập với Google"
        onCredential={jest.fn()} onUnavailable={jest.fn()} />
    );
    expect(screen.getByRole('button', { name: 'Đang tải Google...' })).toBeDisabled();
    act(() => { jest.advanceTimersByTime(8000); });
    expect(screen.getByRole('button', { name: 'Đăng nhập với Google' })).toBeEnabled();
  } finally {
    jest.useRealTimers();
  }
});
