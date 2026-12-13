/**
 * 요약할 글 다듬기, 언어 판별, 길이 확인, 나누기. DOM과 chrome.*을 모르는 순수 함수.
 */

const HANGUL_PATTERN = /[가-힣ㄱ-ㆎ]/g;
const LATIN_PATTERN = /[A-Za-z]/g;
/** 한글이 글자 중 이 비율 이상이면 한국어 글로 본다. (영어 용어가 섞인 한국어 글을 위해 낮게 잡는다) */
const HANGUL_RATIO_FOR_KOREAN = 0.2;

/**
 * 줄 끝 공백과 3줄 이상 빈 줄을 정리한다.
 * 보이지 않는 공백(U+200B, U+FEFF)도 지운다. 네이버 블로그 등은 빈 줄을 이 문자로 채워서 빈 문단이 남기 때문이다.
 * (U+200D는 이모지를 이어 붙이는 문자라 지우지 않는다)
 * @param {unknown} text
 * @returns {string}
 */
export function normalizeText(text) {
  if (typeof text !== 'string') return '';
  return text
    .replace(/[​﻿]/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t ]+/g, ' ')
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * 글의 언어를 판별한다. 한국어(ko), 영어(en), 그 밖(unknown)만 구분한다.
 * @param {string} text
 * @returns {'ko' | 'en' | 'unknown'}
 */
export function detectLanguage(text) {
  const hangul = (text.match(HANGUL_PATTERN) ?? []).length;
  const latin = (text.match(LATIN_PATTERN) ?? []).length;
  if (hangul + latin === 0) return 'unknown';
  if (hangul / (hangul + latin) >= HANGUL_RATIO_FOR_KOREAN) return 'ko';
  return hangul === 0 && latin > 0 ? 'en' : 'unknown';
}

/**
 * @param {number} length
 * @param {{ MIN: number, MAX: number }} limit
 * @returns {'ok' | 'too-short' | 'too-long'}
 */
export function checkLength(length, limit) {
  if (length < limit.MIN) return 'too-short';
  if (length > limit.MAX) return 'too-long';
  return 'ok';
}

/**
 * 글을 maxLength 이하 조각으로 나눈다. 문단 → 문장 → 글자 순서로 자연스러운 자리에서 자른다.
 * @param {string} text
 * @param {number} maxLength
 * @returns {string[]}
 */
export function splitIntoChunks(text, maxLength) {
  if (text.length <= maxLength) return [text];
  const pieces = text
    .split(/\n{2,}/)
    .flatMap((paragraph) => (paragraph.length <= maxLength ? [paragraph] : splitLongParagraph(paragraph, maxLength)));

  const chunks = [];
  let current = '';
  for (const piece of pieces) {
    const joined = current ? `${current}\n\n${piece}` : piece;
    if (joined.length <= maxLength) {
      current = joined;
      continue;
    }
    if (current) chunks.push(current);
    current = piece;
  }
  if (current) chunks.push(current);
  return chunks;
}

/**
 * @param {string} paragraph
 * @param {number} maxLength
 * @returns {string[]}
 */
function splitLongParagraph(paragraph, maxLength) {
  const sentences = paragraph.match(/[^.!?。]+[.!?。]*\s*/g) ?? [paragraph];
  const result = [];
  let current = '';
  for (const sentence of sentences) {
    if (sentence.length > maxLength) {
      if (current) result.push(current);
      current = '';
      for (let start = 0; start < sentence.length; start += maxLength) {
        result.push(sentence.slice(start, start + maxLength));
      }
      continue;
    }
    if ((current + sentence).length > maxLength) {
      result.push(current);
      current = sentence;
    } else {
      current += sentence;
    }
  }
  if (current) result.push(current);
  return result.map((piece) => piece.trim()).filter(Boolean);
}
