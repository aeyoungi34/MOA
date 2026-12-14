/**
 * 저장한 요약 한 개를, 파일 형식과 상관없는 "내보낼 내용"으로 정리한다.
 * 모든 내보내기 형식(hwpx, md, txt, docx)이 이 결과만 읽는다. 저장 항목의 필드를 골라서 옮기므로
 * 설정이나 API 키처럼 항목 밖의 값은 들어갈 수 없다.
 */
import { MESSAGES } from '../../shared/messages.js';
import { findStoredFormat } from '../../shared/formats.js';
import { formatFullDate } from '../../shared/utils.js';

/** 내보낸 파일 안의 항목 이름 */
export const EXPORT_LABELS = MESSAGES.exportFile;
const L = EXPORT_LABELS;

/**
 * @typedef {Object} ExportDocument
 * @property {string} title
 * @property {string} language 요약 언어 (예: 'ko', 'en')
 * @property {{ label: string, value: string }[]} meta 출처, 형식, 카테고리, 저장한 날 (값이 있는 것만)
 * @property {{ label: string, text: string }[]} sections
 * @property {string[]} keywords
 * @property {string} note 내 생각 (없으면 빈 문자열)
 */

/**
 * @param {import('../storage/item-model.js').Item} item
 * @param {{ categoryName: string }} context
 * @returns {ExportDocument}
 */
export function buildExportDocument(item, { categoryName }) {
  const source = item.sourceType === 'file' ? item.fileName : item.sourceUrl;
  const meta = [
    { label: L.source, value: source ?? '' },
    { label: L.format, value: findStoredFormat(item.format)?.label ?? '' },
    { label: L.category, value: categoryName ?? '' },
    { label: L.savedAt, value: formatFullDate(item.createdAt) },
  ].filter((entry) => entry.value);

  return {
    title: item.title || MESSAGES.common.untitled,
    language: item.language || 'ko',
    meta,
    sections: item.sections.map((section) => ({ label: section.label, text: section.text })),
    keywords: [...item.keywords],
    note: item.note ?? '',
  };
}

/**
 * 키워드를 "#키워드" 모양으로 한 줄에 잇는다. (화면의 키워드 표시와 같은 모양)
 * @param {string[]} keywords
 * @returns {string}
 */
export function joinKeywords(keywords) {
  return keywords.map((keyword) => `#${keyword}`).join(' ');
}
