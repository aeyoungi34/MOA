import { normalizeQuery } from './search.js';

/**
 * @typedef {Object} TextPart
 * @property {string} text
 * @property {boolean} isMatch 검색어와 일치한 부분인지
 */

/**
 * 글을 검색어와 일치한 부분과 아닌 부분으로 나눈다. 화면은 일치한 부분만 <mark>로 감싼다.
 * 대소문자는 구분하지 않는다.
 * (소문자로 바꾸면 길이가 달라지는 일부 특수 문자는 위치가 어긋날 수 있어, 그런 글은 강조하지 않는다.)
 * @param {unknown} text
 * @param {unknown} query
 * @returns {TextPart[]}
 */
export function splitByMatches(text, query) {
  const source = typeof text === 'string' ? text : '';
  const needle = normalizeQuery(query);
  const lowered = source.toLowerCase();
  if (!source) return [];
  if (!needle || lowered.length !== source.length) return [{ text: source, isMatch: false }];

  const parts = [];
  let cursor = 0;
  let index = lowered.indexOf(needle, cursor);
  while (index !== -1) {
    if (index > cursor) parts.push({ text: source.slice(cursor, index), isMatch: false });
    parts.push({ text: source.slice(index, index + needle.length), isMatch: true });
    cursor = index + needle.length;
    index = lowered.indexOf(needle, cursor);
  }
  if (cursor < source.length) parts.push({ text: source.slice(cursor), isMatch: false });
  return parts;
}
