/**
 * PowerPoint(.pptx) 파일 바이트에서 슬라이드 글을 꺼낸다. 길이 확인과 자르기는 file-source.js가 한다.
 */
import { FILE_LIMITS } from '../shared/constants.js';
import { MESSAGES } from '../shared/messages.js';
import { extractPptxSlides, formatSlides, PPTX_ERRORS } from '../core/extract/pptx.js';

const M = MESSAGES.panel.setup.file;

/**
 * @typedef {{ ok: true, text: string, plainText: string, contentLength: number, unitCount: number, notesCount: number, emptyCount: number, stoppedEarly: boolean }
 *   | { ok: false, error: string, detail: string }} FileReadResult
 * plainText: "슬라이드 N:" 같은 머리말을 뺀 글. 언어 판별에 쓴다. (한국어 머리말 때문에 영어 파일을 한국어로 보지 않도록)
 * contentLength: 머리말을 뺀 실제 글 길이. (머리말만으로 최소 길이를 넘기지 않도록)
 */

/**
 * XML을 DOMParser의 XML 모드로 읽는다. 스크립트를 실행하거나 외부 자원을 불러오지 않는다.
 * @param {string} text
 * @returns {Document | null} 해석에 실패하면 null
 */
function parseXml(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  return doc.getElementsByTagName('parsererror').length > 0 ? null : doc;
}

/**
 * 추출 오류 코드를 화면 안내 키로 바꾼다.
 * 옛 Office 형식(CFB)은 확장자가 .pptx면 비밀번호가 걸린 파일이다. (PowerPoint는 암호 파일을 이 형식으로 감싼다)
 * @param {string} code
 * @returns {string}
 */
function toFileError(code) {
  if (code === PPTX_ERRORS.OFFICE_LEGACY_CONTAINER) return PPTX_ERRORS.ENCRYPTED;
  // zip의 too-large는 파일 크기가 아니라 압축을 푼 내용이 한도를 넘은 경우다.
  if (code === PPTX_ERRORS.TOO_LARGE) return 'content-too-large';
  return code in M.errors ? code : 'read-failed';
}

/**
 * @param {Uint8Array} bytes
 * @returns {Promise<FileReadResult>}
 */
export async function readPptxText(bytes) {
  const result = await extractPptxSlides(bytes, {
    parseXml,
    limits: { maxSlides: FILE_LIMITS.PPTX_MAX_SLIDES, maxXmlBytes: FILE_LIMITS.PPTX_MAX_XML_BYTES },
    includeNotes: true,
  });
  if (!result.ok) return { ok: false, error: toFileError(result.code), detail: result.detail };
  const withText = result.slides.filter((slide) => slide.lines.length > 0 || slide.notes.length > 0);
  return {
    ok: true,
    text: formatSlides(result.slides, { slide: M.slideLabel, notes: M.notesLabel }),
    plainText: withText.map((slide) => [...slide.lines, ...slide.notes].join('\n')).join('\n'),
    contentLength: withText.reduce((sum, slide) => sum + [...slide.lines, ...slide.notes].join('').length, 0),
    unitCount: result.slides.length,
    notesCount: result.slides.filter((slide) => slide.notes.length > 0).length,
    emptyCount: result.slides.length - withText.length,
    stoppedEarly: false,
  };
}
