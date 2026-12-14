import { useChrome } from '@redhat-cloud-services/frontend-components/useChrome';

// Chrome renamed `language` to `locale` without an alias:
// https://issues.redhat.com/browse/RHCLOUD-53835
// Replace this hook with the shared one when frontend-components is upgraded.
export function useChromeLocale(): string {
  const chrome = useChrome() as { locale?: string } | undefined;
  return chrome?.locale ?? 'en';
}
