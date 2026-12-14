import { EXPORT_FILE_NAME } from '../../shared/constants.js';

// 윈도에서 파일 이름에 쓸 수 없는 문자와 제어 문자
const UNSAFE_CHARS = /[\\/:*?"<>|\u0000-\u001F\u007F]/g;
// 윈도가 장치 이름으로 예약해 둔 이름 (확장자를 붙여도 만들 수 없다)
const RESERVED_NAMES = /^(con|prn|aux|nul|com\d|lpt\d)$/i;

/**
 * 요약 제목으로 내려받을 파일 이름을 만든다.
 * @param {string} title
 * @param {string} extension 점 없이 (예: 'docx')
 * @returns {string}
 */
export function toSafeFileName(title, extension) {
  let base = String(title ?? '')
    .replace(UNSAFE_CHARS, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // 글자 수로 자르되, 이모지처럼 두 칸짜리 글자가 반으로 잘리지 않게 한다.
  base = [...base].slice(0, EXPORT_FILE_NAME.MAX_LENGTH).join('');
  // 윈도는 끝의 점과 공백을 지워 버리므로 미리 뺀다.
  base = base.replace(/[.\s]+$/, '');
  if (!base) base = EXPORT_FILE_NAME.FALLBACK;
  if (RESERVED_NAMES.test(base)) base = `_${base}`;
  return `${base}.${extension}`;
}
