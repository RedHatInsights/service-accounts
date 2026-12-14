import { renderHook } from '@testing-library/react';
import { useChromeLocale } from './useChromeLocale';

const mockUseChrome = jest.fn();

jest.mock('@redhat-cloud-services/frontend-components/useChrome', () => ({
  useChrome: () => mockUseChrome(),
}));

beforeEach(() => {
  jest.resetAllMocks();
});

test('returns the locale reported by Chrome', () => {
  mockUseChrome.mockReturnValue({ locale: 'fr' });

  expect(renderHook(useChromeLocale).result.current).toBe('fr');
});

test('defaults to English when Chrome locale is undefined', () => {
  mockUseChrome.mockReturnValue({ locale: undefined });

  expect(renderHook(useChromeLocale).result.current).toBe('en');
});
