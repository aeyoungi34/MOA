/**
 * 내보내기 XML(docx, hwpx)에 글을 넣을 때 쓰는 도우미.
 * 요약과 내 생각은 사용자가 고친 글이라 무엇이든 들어 있을 수 있으므로, 항상 이 함수를 거쳐 넣는다.
 */

// XML 1.0에서 쓸 수 없는 제어 문자. (탭·줄바꿈은 허용) 들어 있으면 Word와 한글이 파일을 열지 못한다.
const INVALID_XML_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g;

const XML_ESCAPES = Object.freeze({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' });

/**
 * @param {string} text
 * @returns {string}
 */
export function escapeXml(text) {
  return String(text).replace(INVALID_XML_CHARS, '').replace(/[&<>"']/g, (char) => XML_ESCAPES[char]);
}

/**
 * 글을 줄 단위로 나눈다. (윈도·맥 줄바꿈도 같은 줄바꿈으로 본다)
 * @param {string} text
 * @returns {string[]}
 */
export function splitLines(text) {
  return String(text).replace(/\r\n?/g, '\n').split('\n');
}

export const XML_DECLARATION = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
