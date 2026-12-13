import { TONES } from './constants.js';

const NUMBER_FORMAT = new Intl.NumberFormat('ko-KR');
const FULL_DATE_FORMAT = new Intl.DateTimeFormat('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' });

/**
 * @param {number} value
 * @returns {string} 예: 1,280
 */
export function formatNumber(value) {
  return NUMBER_FORMAT.format(value);
}

/**
 * @param {string} isoDate
 * @returns {string} 예: 2026년 12월 10일. 날짜가 잘못되면 빈 문자열
 */
export function formatFullDate(isoDate) {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  return FULL_DATE_FORMAT.format(date);
}

/**
 * 목록 순서대로 칩 색을 돌려 가며 고른다.
 * @param {number} index
 * @returns {string}
 */
export function toneAt(index) {
  return TONES[Math.abs(index) % TONES.length];
}

/**
 * 웹페이지에서 온 주소를 링크로 쓰기 전에 확인한다.
 * http·https만 허용한다. (javascript: 같은 주소가 링크가 되면 누를 때 코드가 실행될 수 있다)
 * @param {unknown} value
 * @returns {string} 안전한 주소, 아니면 빈 문자열
 */
export function toSafeHttpUrl(value) {
  if (typeof value !== 'string' || !value) return '';
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
}
