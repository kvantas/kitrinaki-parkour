// Languages. The Greek text in the code is the original and the key; en.js holds the English one.
//   t('Πίσω')                       a fixed text
//   t`Χρόνος ${a} (στόχος ${b})`    a text with values: its key is 'Χρόνος {0} (στόχος {1})'
// A text without a translation is shown in Greek (tests/i18n.test.js finds those).

import { EN } from './en.js';

export const LANGUAGES = { el: 'Ελληνικά', en: 'English' };

let lang = 'el';
export const setLanguage = l => { lang = LANGUAGES[l] ? l : 'el'; };
export const language = () => lang;
export const otherLanguage = () => (lang === 'el' ? 'en' : 'el');

export function t(text, ...values) {
  const key = typeof text === 'string' ? text : text.reduce((s, part, i) => s + part + (i < values.length ? `{${i}}` : ''), '');
  return (lang === 'en' && EN[key] || key).replace(/\{(\d)\}/g, (all, i) => values[i] ?? all);
}
