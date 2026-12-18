import AdminService from './admin.service';
import httpService from './http.service';

jest.mock('./http.service', () => ({ __esModule: true, default: { get: jest.fn() } }));

const get = httpService.get as jest.Mock;

afterEach(() => {
  get.mockReset();
  sessionStorage.clear();
  localStorage.clear();
});

test('shares only simultaneous admin dashboard reads for the same session and range', async () => {
  let finish!: (result: unknown) => void;
  get.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }))
    .mockResolvedValue({ data: { data: {} } });
  sessionStorage.setItem('accessToken', 'session-A');

  const first = AdminService.getDashboard(30);
  const duplicate = AdminService.getDashboard(30);
  expect(first).toBe(duplicate);
  expect(get).toHaveBeenCalledTimes(1);
  expect(get).toHaveBeenCalledWith('/api/v1/admin/dashboard', { params: { days: 30 } });

  await AdminService.getDashboard(7);
  expect(get).toHaveBeenCalledTimes(2);
  finish({ data: { data: {} } });
  await first;
  await Promise.resolve();
  await AdminService.getDashboard(30);
  expect(get).toHaveBeenCalledTimes(3);
});

test('does not share a pending admin response after changing account', async () => {
  let finish!: (result: unknown) => void;
  get.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }))
    .mockResolvedValue({ data: { data: {} } });
  sessionStorage.setItem('accessToken', 'session-A');
  const previous = AdminService.getDashboard(30);
  sessionStorage.setItem('accessToken', 'session-B');
  await AdminService.getDashboard(30);
  expect(get).toHaveBeenCalledTimes(2);
  finish({ data: { data: {} } });
  await previous;
});
