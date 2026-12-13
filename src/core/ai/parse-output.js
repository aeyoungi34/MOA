/**
 * AI 출력(JSON 문자열)을 검증해 저장용 구조로 바꾼다. 순수 함수.
 * AI 출력은 믿을 수 없는 외부 입력이므로 모양과 값을 모두 확인한다.
 */
import { KEYWORD_COUNT } from '../../shared/constants.js';
import { getNotFoundText } from '../../shared/formats.js';

/**
 * @typedef {Object} ParsedSummary
 * @property {{ label: string, text: string }[]} sections
 * @property {string[]} keywords
 */

/**
 * @param {unknown} raw AI가 돌려준 글
 * @param {import('../../shared/formats.js').SummaryFormat} format
 * @param {string} outputLanguage
 * @returns {{ ok: true, value: ParsedSummary } | { ok: false, reason: string }}
 */
export function parseSummaryOutput(raw, format, outputLanguage) {
  if (typeof raw !== 'string' || !raw.trim()) return { ok: false, reason: 'empty' };

  let data;
  try {
    data = JSON.parse(stripCodeFence(raw));
  } catch {
    return { ok: false, reason: 'not-json' };
  }
  if (!isPlainObject(data) || !isPlainObject(data.sections)) return { ok: false, reason: 'no-sections' };

  const notFound = getNotFoundText(outputLanguage);
  const sections = format.sections.map((section) => {
    const value = data.sections[section.key];
    const text = typeof value === 'string' ? value.trim() : '';
    return { label: section.label, text: text || notFound };
  });
  if (sections.every((section) => section.text === notFound)) return { ok: false, reason: 'all-empty' };

  const keywords = Array.isArray(data.keywords)
    ? [...new Set(data.keywords.filter((k) => typeof k === 'string').map((k) => k.trim()).filter(Boolean))]
    : [];
  if (keywords.length === 0) return { ok: false, reason: 'no-keywords' };

  return { ok: true, value: { sections, keywords: keywords.slice(0, KEYWORD_COUNT.MAX) } };
}

/**
 * 구조화 출력을 지정해도 ```json 으로 감싸 보내는 경우가 있어 벗겨 낸다.
 * @param {string} text
 * @returns {string}
 */
function stripCodeFence(text) {
  const match = text.trim().match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  return match ? match[1] : text;
}

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
