import { useCallback, useEffect, useSyncExternalStore } from 'react';
import httpService from '../services/http.service';
import { SettingsLogo } from '../models/AdminConsole.model';

let cachedLogo: SettingsLogo | null = null;
let fetchedOnce = false;
const listeners = new Set<() => void>();

const emitChange = () => {
  listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const getSnapshot = () => cachedLogo;

/**
 * Logo hệ thống lấy từ GET /api/v1/settings/public (không cần auth) để hiển thị
 * được ở mọi layout (admin/candidate/employer/public). Cache module-level +
 * useSyncExternalStore để nhiều BrandLogo dùng chung một nguồn dữ liệu.
 */
export const useSystemLogo = () => {
  const logo = useSyncExternalStore(subscribe, getSnapshot);

  const refresh = useCallback(async () => {
    try {
      const res = await httpService.get<{ data: { logoUrl?: string | null } }>('/api/v1/settings/public');
      const data = (res.data as any)?.data ?? res.data;
      cachedLogo = { logoUrl: data?.logoUrl ?? null, updatedAt: null, updatedBy: null };
    } catch {
      cachedLogo = null;
    }
    fetchedOnce = true;
    emitChange();
  }, []);

  useEffect(() => {
    if (!fetchedOnce) void refresh();
  }, [refresh]);

  return { logo, refresh };
};

export default useSystemLogo;
