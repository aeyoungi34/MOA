/**
 * 저장한 요약 한 개를 내려받을 파일로 만든다. 화면(DOM)과 chrome.*를 쓰지 않는 순수 함수다.
 * 내려받기(파일 저장)는 화면 쪽(dashboard/download.js)에서 한다.
 */
import { EXPORT_FORMATS, EXPORT_MIME_TYPES } from '../../shared/constants.js';
import { buildExportDocument } from './export-document.js';
import { toMarkdown } from './markdown.js';
import { toPlainText } from './text.js';
import { toDocx } from './docx.js';
import { toHwpx } from './hwpx.js';
import { toSafeFileName } from './file-name.js';

/** @type {Record<string, (doc: import('./export-document.js').ExportDocument, now: Date) => string | Uint8Array>} */
const BUILDERS = Object.freeze({
  hwpx: toHwpx,
  md: toMarkdown,
  txt: toPlainText,
  docx: toDocx,
});

/**
 * @typedef {Object} ExportFile
 * @property {string} fileName
 * @property {string} mimeType
 * @property {string | Uint8Array} data
 */

/**
 * @param {import('../storage/item-model.js').Item} item
 * @param {string} formatId EXPORT_FORMATS 중 하나 (파일 확장자와 같다)
 * @param {{ categoryName: string, now: Date }} context
 * @returns {{ ok: true, value: ExportFile } | { ok: false, code: 'unknown-format' | 'build-failed' }}
 */
export function buildExportFile(item, formatId, { categoryName, now }) {
  if (!EXPORT_FORMATS.includes(formatId)) return { ok: false, code: 'unknown-format' };
  try {
    const doc = buildExportDocument(item, { categoryName });
    return {
      ok: true,
      value: {
        fileName: toSafeFileName(doc.title, formatId),
        mimeType: EXPORT_MIME_TYPES[formatId],
        data: BUILDERS[formatId](doc, now),
      },
    };
  } catch {
    // 저장소에서 읽은 항목이 예상과 다른 모양일 때 (예: sections가 배열이 아님)
    return { ok: false, code: 'build-failed' };
  }
}
