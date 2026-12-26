import type { Lang } from './i18n';

const KEY = 'cota.lang';

/**
 * The interface language: the stored choice, otherwise English (author, 26/12/2026).
 * Until then the default was Vietnamese and only a change was stored, so a device that has
 * already been through the tutorial without a stored choice has been using Vietnamese: it keeps it.
 */
export function storedLang(): Lang {
  try {
    const v = localStorage.getItem(KEY);
    if (v) return JSON.parse(v) === 'vi' ? 'vi' : 'en';
    const lang: Lang = localStorage.getItem('cota.tutorialSeen') ? 'vi' : 'en';
    localStorage.setItem(KEY, JSON.stringify(lang));
    return lang;
  } catch {
    return 'en';
  }
}

export function storeLang(l: Lang) {
  try {
    localStorage.setItem(KEY, JSON.stringify(l));
  } catch {
    /* storage unavailable */
  }
}
