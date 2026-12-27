import { useCallback, useEffect, useSyncExternalStore } from 'react';
import httpService from '../services/http.service';

export type PublicSettings = {
  platformName: string;
  defaultLanguage: string;
  timezone: string;
  logoUrl: string | null;
};

const DEFAULTS: PublicSettings = {
  platformName: 'AI Interview Platform',
  defaultLanguage: 'vi-VN',
  timezone: 'GMT+7',
  logoUrl: null,
};

let cached: PublicSettings = { ...DEFAULTS };
let fetchedOnce = false;
let inflight: Promise<void> | null = null;
let revision = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const getSnapshot = () => cached;

/** Map stored timezone label to IANA zone for Intl APIs. */
export const timezoneToIana = (tz: string): string => {
  const map: Record<string, string> = {
    'GMT+7': 'Asia/Ho_Chi_Minh',
    'GMT+8': 'Asia/Singapore',
    'GMT+9': 'Asia/Tokyo',
    'GMT+0': 'UTC',
  };
  return map[tz] || 'Asia/Ho_Chi_Minh';
};

export const getCachedPublicSettings = (): PublicSettings => cached;

export const applyPublicSettings = (s: Partial<PublicSettings> | null | undefined) => {
  cached = { ...DEFAULTS, ...(s || {}) };
  revision += 1;
  if (cached.defaultLanguage) {
    document.documentElement.lang = cached.defaultLanguage;
  }
  emit();
};

const doFetch = async () => {
  const startedAtRevision = revision;
  try {
    const res = await httpService.get<{ data: PublicSettings }>('/api/v1/settings/public');
    const data = (res.data as any)?.data ?? res.data;
    // Một lần upload/xóa logo có thể hoàn tất trong lúc GET cũ vẫn đang chờ.
    if (startedAtRevision === revision) applyPublicSettings(data);
  } catch {
    // keep defaults/cache
  } finally {
    fetchedOnce = true;
  }
};

export const refreshPublicSettings = async () => {
  if (!inflight) {
    inflight = doFetch().finally(() => { inflight = null; });
  }
  return inflight;
};

export const usePublicSettings = () => {
  const settings = useSyncExternalStore(subscribe, getSnapshot);

  const refresh = useCallback(async () => {
    await refreshPublicSettings();
  }, []);

  useEffect(() => {
    if (!fetchedOnce) void refreshPublicSettings();
  }, []);

  return { settings, refresh };
};

export default usePublicSettings;
