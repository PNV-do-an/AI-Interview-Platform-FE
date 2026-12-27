import React from 'react';
import '@testing-library/jest-dom';
import { act, render, screen, waitFor } from '@testing-library/react';
import BrandLogo, { LogoMark } from './BrandLogo';
import httpService from '../../services/http.service';
import { applyPublicSettings, getCachedPublicSettings, refreshPublicSettings } from '../../hooks/usePublicSettings';

jest.mock('../../services/http.service', () => ({
  __esModule: true,
  default: { get: jest.fn() },
}));

it('updates both shared and standalone brand marks when the system logo changes', async () => {
  (httpService.get as jest.Mock).mockResolvedValue({
    data: { data: { platformName: 'AI Interview Platform', defaultLanguage: 'vi-VN', timezone: 'GMT+7', logoUrl: null } },
  });
  render(<><BrandLogo /><LogoMark /></>);
  await waitFor(() => expect(httpService.get).toHaveBeenCalledWith('/api/v1/settings/public'));

  const logo = 'data:image/png;base64,iVBORw0KGgo=';
  act(() => applyPublicSettings({ logoUrl: logo }));
  screen.getAllByAltText('AI Interview').forEach((mark) => expect(mark).toHaveAttribute('src', logo));

  act(() => applyPublicSettings({ logoUrl: null }));
  screen.getAllByAltText('AI Interview').forEach((mark) => expect(mark).not.toHaveAttribute('src', logo));
});

it('does not replace a newly uploaded logo with an older public-settings response', async () => {
  await refreshPublicSettings();
  let resolveGet!: (value: unknown) => void;
  (httpService.get as jest.Mock).mockImplementationOnce(() => new Promise((resolve) => { resolveGet = resolve; }));
  const refresh = refreshPublicSettings();

  const logo = 'data:image/jpeg;base64,new';
  act(() => applyPublicSettings({ logoUrl: logo }));
  resolveGet({ data: { data: { logoUrl: 'data:image/png;base64,old' } } });
  await refresh;
  expect(getCachedPublicSettings().logoUrl).toBe(logo);
});
