import { useCallback, useEffect, useSyncExternalStore } from 'react';
import AdminService from '../services/admin.service';
import { SettingsLogo } from '../models/AdminConsole.model';

let cachedLogo: SettingsLogo | null = null;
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
 * Logo hệ thống lấy từ GET /api/v1/admin/settings/logo (data URL trong
 * system_settings.general.logoUrl). Cache module-level + useSyncExternalStore để
 * nhiều BrandLogo (AppLayout, AdminLayout, PublicShell, ...) dùng chung một nguồn
 * dữ liệu và nhận cập nhật sau khi admin upload/xóa logo.
 */
export const useSystemLogo = () => {
  const logo = useSyncExternalStore(subscribe, getSnapshot);

  const refresh = useCallback(async () => {
    try {
      const res = await AdminService.getLogo();
      cachedLogo = res.data.data ?? null;
    } catch {
      cachedLogo = null;
    }
    emitChange();
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { logo, refresh };
};

export default useSystemLogo;
