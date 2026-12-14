import { EXPORT_LABELS, joinKeywords } from './export-document.js';

/**
 * 꾸밈 없는 글(.txt). 항목 이름은 [대괄호]로 구분한다.
 * @param {import('./export-document.js').ExportDocument} doc
 * @returns {string}
 */
export function toPlainText(doc) {
  const blocks = [doc.title.trim()];
  if (doc.meta.length > 0) blocks.push(doc.meta.map((entry) => `${entry.label}: ${entry.value}`).join('\n'));
  for (const section of doc.sections) blocks.push(`[${section.label}]\n${section.text.trim()}`);
  if (doc.keywords.length > 0) blocks.push(`[${EXPORT_LABELS.keywords}]\n${joinKeywords(doc.keywords)}`);
  if (doc.note.trim()) blocks.push(`[${EXPORT_LABELS.note}]\n${doc.note.trim()}`);
  return `${blocks.join('\n\n')}\n`;
}
