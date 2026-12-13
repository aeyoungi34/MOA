/**
 * AI를 쓸 수 없을 때 [원문 저장하기]로 만드는 요약본(Draft). (prd.md F-906)
 * 요약하려던 글을 SECTION_TEXT씩 나누어 "원문 1", "원문 2" 항목으로 둔다. 키워드는 비운다.
 * 파일은 원본 파일이 아니라 꺼낸 글만 넣고 파일 이름을 함께 기록한다. (2026-12-13 사용자 결정)
 */
import { DEFAULT_CATEGORY_ID, SAVE_LIMITS } from '../shared/constants.js';
import { RAW_FORMAT } from '../shared/formats.js';
import { MESSAGES } from '../shared/messages.js';
import { splitIntoChunks } from '../core/extract/text.js';

/**
 * @param {string} text
 * @returns {{ label: string, text: string }[]}
 */
export function splitRawSections(text) {
  const chunks = splitIntoChunks(text.slice(0, SAVE_LIMITS.RAW_TEXT), SAVE_LIMITS.SECTION_TEXT).filter(Boolean);
  return chunks.map((chunk, index) => ({ label: MESSAGES.panel.result.rawSectionLabel(index + 1, chunks.length), text: chunk }));
}

/**
 * @param {import('./summary-flow.js').SummaryRequest} request 요약하려던 요청
 * @returns {import('./views/result-tab.js').Draft | null} 저장할 글이 없으면 null
 */
export function buildRawDraft(request) {
  const sections = splitRawSections(request.check.text);
  if (sections.length === 0) return null;
  const isFile = Boolean(request.fileName);
  return {
    title: request.title,
    sourceTitle: request.title,
    sourceUrl: isFile ? '' : request.url,
    sourceType: isFile ? 'file' : 'web',
    fileName: request.fileName ?? '',
    format: RAW_FORMAT.id,
    sections,
    keywords: [],
    note: '',
    categoryId: DEFAULT_CATEGORY_ID,
    language: request.check.language,
    engine: 'none',
  };
}
