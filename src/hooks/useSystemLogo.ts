import { SettingsLogo } from '../models/AdminConsole.model';
import { usePublicSettings } from './usePublicSettings';

/** Compatibility hook: every logo reads the same public-settings store. */
export const useSystemLogo = (): { logo: SettingsLogo; refresh: () => Promise<void> } => {
  const { settings, refresh } = usePublicSettings();
  return {
    logo: { logoUrl: settings.logoUrl, updatedAt: null, updatedBy: null },
    refresh,
  };
};

export default useSystemLogo;
