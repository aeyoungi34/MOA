/**
 * PDF에서 쪽 순서대로 글을 꺼낸다. 해석은 PDF.js(vendor/pdfjs)가 하고, 여기서는 쪽 글을 모으고 합친다.
 * PDF.js 모듈은 부르는 쪽이 넘긴다. (core는 vendor 파일의 위치와 워커 설정을 모른다)
 *
 * 글자 정보가 없는 PDF(스캔본, 사진으로 만든 PDF)는 쪽마다 글이 거의 비어 나온다. 글자 인식(OCR)은 하지 않는다.
 */
import { logFailure } from '../../shared/debug-log.js';

export const PDF_ERRORS = Object.freeze({
  ENCRYPTED: 'pdf-encrypted',
  CORRUPT: 'pdf-corrupt',
  TOO_MANY_PAGES: 'pdf-too-many-pages',
  READ_FAILED: 'read-failed',
});

/**
 * @typedef {Object} PdfPageText
 * @property {number} number  쪽 번호 (1부터)
 * @property {string} text    쪽 글 (앞뒤 공백 정리)
 */

/**
 * @typedef {Object} PdfLimits
 * @property {number} maxPages
 * @property {number} maxChars  이만큼 모이면 뒤쪽은 읽지 않는다 (요약에 쓰는 글 한도)
 */

/**
 * PDF.js 글 조각을 한 쪽의 글로 잇는다. 줄 끝(hasEOL)에서 줄을 바꾼다.
 * @param {Array<{ str?: string, hasEOL?: boolean }>} items getTextContent()의 items
 * @returns {string}
 */
export function joinTextItems(items) {
  return items
    // 문서 구조 표시(TextMarkedContent)에는 str이 없다.
    .filter((item) => typeof item.str === 'string')
    .map((item) => item.str + (item.hasEOL ? '\n' : ''))
    .join('')
    .trim();
}

/**
 * 쪽 글을 하나의 글로 합친다. 형식: "1쪽: 글" (쪽 사이에는 빈 줄). 글이 없는 쪽은 건너뛰고 번호는 원래대로 둔다.
 * @param {PdfPageText[]} pages
 * @param {{ page: (number: number) => string }} labels 화면 문구 (messages.js)
 * @returns {string}
 */
export function formatPages(pages, labels) {
  return pages
    .filter((page) => page.text)
    .map((page) => `${labels.page(page.number)} ${page.text}`)
    .join('\n\n');
}

/**
 * PDF.js 오류를 오류 코드로 바꾼다. (PDF.js는 오류 종류를 name으로 알려 준다)
 * @param {unknown} error
 * @returns {string}
 */
function toPdfError(error) {
  const name = /** @type {{ name?: string }} */ (error)?.name;
  if (name === 'PasswordException') return PDF_ERRORS.ENCRYPTED;
  if (name === 'InvalidPDFException') return PDF_ERRORS.CORRUPT;
  return PDF_ERRORS.READ_FAILED;
}

/**
 * @param {Uint8Array} bytes  PDF.js가 워커로 넘기므로 이후에 다시 쓰지 않는다
 * @param {Object} options
 * @param {{ getDocument: Function }} options.pdfjs  불러온 PDF.js 모듈
 * @param {Record<string, unknown>} options.documentOptions  getDocument에 함께 넘길 설정 (cMap 주소 등)
 * @param {PdfLimits} options.limits
 * @returns {Promise<{ ok: true, pageCount: number, pages: PdfPageText[], stoppedEarly: boolean }
 *   | { ok: false, code: string, detail: string }>}
 */
export async function extractPdfPages(bytes, { pdfjs, documentOptions, limits }) {
  let loadingTask = null;
  try {
    loadingTask = pdfjs.getDocument({ ...documentOptions, data: bytes });
    const doc = await loadingTask.promise;
    const pageCount = doc.numPages;
    if (pageCount > limits.maxPages) {
      return { ok: false, code: PDF_ERRORS.TOO_MANY_PAGES, detail: `${pageCount}쪽` };
    }
    const pages = [];
    let collected = 0;
    for (let number = 1; number <= pageCount; number += 1) {
      const page = await doc.getPage(number);
      const content = await page.getTextContent();
      const text = joinTextItems(content.items);
      page.cleanup();
      pages.push({ number, text });
      collected += text.length;
      // 요약에 쓰는 글은 maxChars까지라 그 뒤 쪽은 읽지 않는다. (큰 PDF에서 시간을 아낀다)
      if (collected > limits.maxChars) return { ok: true, pageCount, pages, stoppedEarly: number < pageCount };
    }
    return { ok: true, pageCount, pages, stoppedEarly: false };
  } catch (error) {
    return { ok: false, code: toPdfError(error), detail: /** @type {{ name?: string }} */ (error)?.name ?? 'unknown' };
  } finally {
    // 워커와 문서 메모리를 놓아준다. 정리에 실패해도 꺼낸 글은 그대로 쓸 수 있으므로 기록만 남긴다.
    await loadingTask?.destroy().catch((error) => logFailure('PDF 정리 실패', { 오류: error?.name }));
  }
}
