/**
 * PDF 파일 바이트에서 쪽 글을 꺼낸다. PDF.js(vendor/pdfjs)는 PDF를 처음 올릴 때 한 번만 불러온다.
 * 확장프로그램 안의 파일만 쓴다: 본체·워커·cMap 모두 패키지 안의 주소다. (원격 코드 금지, AGENTS.md 3.2)
 */
import { FILE_LIMITS, PAGE_TEXT_MAX_LENGTH } from '../shared/constants.js';
import { MESSAGES } from '../shared/messages.js';
import { extractPdfPages, formatPages } from '../core/extract/pdf.js';

const M = MESSAGES.panel.setup.file;
const PDFJS_URL = new URL('../../vendor/pdfjs/pdf.min.mjs', import.meta.url).href;
const PDFJS_WORKER_URL = new URL('../../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
const PDFJS_CMAP_URL = new URL('../../vendor/pdfjs/cmaps/', import.meta.url).href;

/**
 * 글 꺼내기에 필요 없는 기능은 끈다.
 * - useWasm: 그림 해독용 wasm 파일을 넣지 않았다. (vendor/README.md)
 * - disableFontFace, useSystemFonts: 화면에 그리지 않으므로 글꼴을 만들지 않는다.
 * - enableXfa: XFA 양식은 읽지 않는다.
 * - verbosity 0: PDF.js 자체 경고를 콘솔에 남기지 않는다. (오류는 MOA 기록으로 남긴다)
 */
const DOCUMENT_OPTIONS = Object.freeze({
  cMapUrl: PDFJS_CMAP_URL,
  cMapPacked: true,
  useWasm: false,
  disableFontFace: true,
  useSystemFonts: false,
  enableXfa: false,
  stopAtErrors: false,
  verbosity: 0,
});

/** @type {Promise<{ getDocument: Function, GlobalWorkerOptions: { workerSrc: string } }> | null} */
let pdfjsPromise = null;

/** PDF를 올릴 때만 불러와 사이드 패널을 여는 속도에 영향을 주지 않는다. */
function loadPdfjs() {
  pdfjsPromise ??= import(PDFJS_URL).then((pdfjs) => {
    pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;
    return pdfjs;
  });
  // 불러오기에 실패하면 다음 시도에서 다시 불러온다.
  pdfjsPromise.catch(() => { pdfjsPromise = null; });
  return pdfjsPromise;
}

/**
 * @param {Uint8Array} bytes
 * @returns {Promise<import('./pptx-reader.js').FileReadResult>}
 */
export async function readPdfText(bytes) {
  let pdfjs;
  try {
    pdfjs = await loadPdfjs();
  } catch (error) {
    return { ok: false, error: 'read-failed', detail: `PDF.js 불러오기 실패: ${error?.name ?? 'unknown'}` };
  }
  const result = await extractPdfPages(bytes, {
    pdfjs,
    documentOptions: DOCUMENT_OPTIONS,
    limits: { maxPages: FILE_LIMITS.PDF_MAX_PAGES, maxChars: PAGE_TEXT_MAX_LENGTH },
  });
  if (!result.ok) return { ok: false, error: result.code, detail: result.detail };
  const contentLength = result.pages.reduce((sum, page) => sum + page.text.length, 0);
  return {
    ok: true,
    text: formatPages(result.pages, { page: M.pageLabel }),
    plainText: result.pages.map((page) => page.text).join('\n'),
    contentLength,
    unitCount: result.pageCount,
    notesCount: 0,
    emptyCount: result.pages.filter((page) => !page.text).length,
    stoppedEarly: result.stoppedEarly,
  };
}
