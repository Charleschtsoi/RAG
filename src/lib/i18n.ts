import { createSignal } from 'solid-js';
import * as m from '../paraglide/messages';
import { getLocale, setLocale as setParaglideLocale, type Locale } from '../paraglide/runtime';

export type AppLocale = Locale;

const [localeSignal, setLocaleSignal] = createSignal<AppLocale>(getLocale());

export const currentLocale = localeSignal;

export function switchLocale(next: AppLocale) {
  setParaglideLocale(next, { reload: false });
  setLocaleSignal(next);
  if (typeof document !== 'undefined') {
    document.documentElement.lang = next;
  }
}

/**
 * Reactive message reader for SolidJS backed by compiled Paraglide messages.
 * Calling `t('app_name')` inside JSX subscribes to `currentLocale()`.
 */
export type MessageKey = keyof typeof m;

export function t(key: MessageKey): string {
  const activeLocale = localeSignal();
  const fn = m[key] as (inputs?: Record<string, never>, options?: { locale?: AppLocale }) => string;
  return fn({}, { locale: activeLocale });
}
