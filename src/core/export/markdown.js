import { EXPORT_LABELS, joinKeywords } from './export-document.js';

/**
 * 제목 줄에 줄바꿈이 들어가면 Markdown 제목이 깨지므로 한 줄로 만든다.
 * @param {string} text
 * @returns {string}
 */
function oneLine(text) {
  return String(text).replace(/\s*[\r\n]+\s*/g, ' ').trim();
}

/**
 * @param {import('./export-document.js').ExportDocument} doc
 * @returns {string}
 */
export function toMarkdown(doc) {
  const blocks = [`# ${oneLine(doc.title)}`];
  if (doc.meta.length > 0) blocks.push(doc.meta.map((entry) => `- ${entry.label}: ${oneLine(entry.value)}`).join('\n'));
  for (const section of doc.sections) blocks.push(`## ${oneLine(section.label)}`, section.text.trim());
  if (doc.keywords.length > 0) blocks.push(`## ${EXPORT_LABELS.keywords}`, joinKeywords(doc.keywords));
  if (doc.note.trim()) blocks.push(`## ${EXPORT_LABELS.note}`, doc.note.trim());
  return `${blocks.join('\n\n')}\n`;
}
