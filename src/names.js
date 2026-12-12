// How a person's name is shown (decision 0038): the Latin name, then the name in their own script.
// The site, the desk and the review page all use nameHtml, so one rule decides. No imports: the site and
// the desk both load this file.

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Country -> the language tag of the native form, and the script it must be written in to get it. A country
// not listed, or a form in another script, gets no lang: none is better than a wrong one.
const HAN = /\p{Script=Han}/u;
const NATIVE_LANG = {
  CN: ['zh-Hans', HAN],
  TW: ['zh-Hant', HAN],
  HK: ['zh-Hant', HAN],
  JP: ['ja', /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u],
  KR: ['ko', /[\p{Script=Hangul}\p{Script=Han}]/u],
  RU: ['ru', /\p{Script=Cyrillic}/u],
  ET: ['am', /\p{Script=Ethiopic}/u],
  ER: ['ti', /\p{Script=Ethiopic}/u],
};

/** The lang attribute for a native form, or null. */
export function nativeLang(country, text) {
  const entry = Object.hasOwn(NATIVE_LANG, country) ? NATIVE_LANG[country] : null;
  return entry && entry[1].test(String(text ?? '')) ? entry[0] : null;
}

/**
 * "Xi Jinping <bdi class="name-native" lang="zh-Hans">习近平</bdi>": the Latin name, then the native form, both escaped.
 * <bdi> isolates the form, so an Arabic or Hebrew name cannot reorder the text around it.
 */
export function nameHtml(name, native, country) {
  if (native === null || native === undefined || native === '') return esc(name);
  const lang = nativeLang(country, native);
  return `${esc(name)} <bdi class="name-native"${lang ? ` lang="${lang}"` : ''}>${esc(native)}</bdi>`;
}
