import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { act } from 'react';
import { useDashboardResource } from './useDashboardResource';

test('one slow resource does not block a completed resource', async () => {
  let finishSlow!: (value: string) => void;
  const slow = jest.fn(() => new Promise<string>((resolve) => { finishSlow = resolve; }));
  const fast = jest.fn(() => Promise.resolve('Đã tải đơn'));
  const Cards = () => {
    const applications = useDashboardResource(fast, 'Lỗi đơn');
    const interviews = useDashboardResource(slow, 'Lỗi phiên');
    return <div>{applications.data ?? 'Đang tải đơn'} / {interviews.data ?? 'Đang tải phiên'}</div>;
  };

  render(<Cards />);
  expect(await screen.findByText(/Đã tải đơn \/ Đang tải phiên/)).toBeTruthy();
  await act(async () => { finishSlow('Đã tải phiên'); });
  expect(screen.getByText(/Đã tải đơn \/ Đã tải phiên/)).toBeTruthy();
  expect(fast).toHaveBeenCalledTimes(1);
});

test('failed source exposes retry and does not mistake error for empty data', async () => {
  const load = jest.fn()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce('Có dữ liệu');
  const Card = () => {
    const resource = useDashboardResource<string>(load, 'Không tải được');
    return <div>{resource.error || resource.data || 'Đang tải'}<button onClick={resource.retry}>Thử lại</button></div>;
  };
  render(<Card />);
  expect(await screen.findByText('Không tải được')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
  expect(await screen.findByText('Có dữ liệu')).toBeTruthy();
  expect(load).toHaveBeenCalledTimes(2);
});
