/**
 * 사이드 패널에 올린 파일에서 요약할 글을 꺼낸다. PowerPoint(.pptx)와 PDF를 읽는다. (prd.md F-108)
 * 파일은 이 기기 안에서만 읽고 어디에도 저장하지 않는다. 기록하는 것은 파일 이름뿐이다. (AGENTS.md 3.4)
 */
import { FILE_LIMITS, PAGE_TEXT_MAX_LENGTH, SUPPORTED_FILE_TYPES, TEXT_LENGTH_LIMIT } from '../shared/constants.js';
import { MESSAGES } from '../shared/messages.js';
import { logFailure, logPreview, logStep, startTimer } from '../shared/debug-log.js';
import { formatNumber } from '../shared/utils.js';
import { detectLanguage, normalizeText } from '../core/extract/text.js';
import { readPptxText } from './pptx-reader.js';
import { readPdfText } from './pdf-reader.js';

/** 화면 안내(messages.js panel.setup.file.errors)의 키 */
export const FILE_ERRORS = Object.freeze({
  UNSUPPORTED: 'unsupported',
  LEGACY_PPT: 'legacy-ppt',
  EMPTY: 'empty',
  TOO_LARGE: 'too-large',
  NO_TEXT: 'no-text',
  PDF_SCANNED: 'pdf-scanned',
  TOO_SHORT: 'too-short',
  READ_FAILED: 'read-failed',
});

/** @typedef {'pptx' | 'pdf'} FileKind */

/**
 * @typedef {Object} FileSource
 * @property {FileKind} kind
 * @property {string} fileName
 * @property {string} text        요약할 글 ("슬라이드 1: …", "1쪽: …" 형식)
 * @property {number} unitCount   슬라이드 수 또는 쪽수
 * @property {number} notesCount  노트가 있는 슬라이드 수 (PDF는 0)
 * @property {number} emptyCount  글이 없는 슬라이드·쪽 수
 * @property {string} language    머리말을 뺀 글로 판별한 언어
 * @property {number} length      꺼낸 글 길이 (자르기 전)
 * @property {boolean} truncated  PAGE_TEXT_MAX_LENGTH에서 잘랐거나 뒤쪽을 읽지 않았는지
 */

const READERS = Object.freeze({ pptx: readPptxText, pdf: readPdfText });
const KIND_LABELS = Object.freeze({ pptx: 'PowerPoint', pdf: 'PDF' });

/**
 * @param {string} name
 * @returns {string} 소문자 확장자 (예: ".pptx"), 없으면 빈 문자열
 */
function extensionOf(name) {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot).toLowerCase() : '';
}

/**
 * @param {string} extension
 * @returns {FileKind | null}
 */
function kindOf(extension) {
  if (extension === SUPPORTED_FILE_TYPES.PPTX.extension) return 'pptx';
  if (extension === SUPPORTED_FILE_TYPES.PDF.extension) return 'pdf';
  return null;
}

/**
 * 파일을 열어 보기 전에 이름과 크기만으로 거를 수 있는 것을 거른다.
 * @param {File} file
 * @returns {{ ok: true, kind: FileKind } | { ok: false, error: string }}
 */
export function checkFileBeforeReading(file) {
  const extension = extensionOf(file.name);
  if (extension === '.ppt') return { ok: false, error: FILE_ERRORS.LEGACY_PPT };
  const kind = kindOf(extension);
  if (!kind) return { ok: false, error: FILE_ERRORS.UNSUPPORTED };
  if (file.size === 0) return { ok: false, error: FILE_ERRORS.EMPTY };
  if (file.size > FILE_LIMITS.MAX_BYTES) return { ok: false, error: FILE_ERRORS.TOO_LARGE };
  return { ok: true, kind };
}

/**
 * 글이 너무 적을 때의 안내. PDF는 쪽마다 글이 거의 없으면 스캔본으로 본다.
 * @param {FileKind} kind
 * @param {{ contentLength: number, unitCount: number }} result
 * @returns {string | null} 오류 키, 충분하면 null
 */
function checkTextAmount(kind, result) {
  if (result.contentLength >= TEXT_LENGTH_LIMIT.MIN) return null;
  if (kind === 'pdf' && result.contentLength < result.unitCount * FILE_LIMITS.PDF_SCAN_CHARS_PER_PAGE) return FILE_ERRORS.PDF_SCANNED;
  if (result.contentLength === 0) return FILE_ERRORS.NO_TEXT;
  return FILE_ERRORS.TOO_SHORT;
}

/**
 * 파일에서 요약할 글을 꺼낸다.
 * @param {File} file
 * @returns {Promise<{ ok: true, value: FileSource } | { ok: false, error: string }>}
 */
export async function readFileSource(file) {
  const elapsed = startTimer();
  const fileName = file.name.trim().slice(0, FILE_LIMITS.FILE_NAME);
  logPreview('올린 파일 이름', fileName);
  const fail = (error, detail) => {
    logFailure(`파일 읽기 실패 (${elapsed()})`, { 이유: error, 상세: detail, 크기: `${file.size.toLocaleString('ko-KR')}바이트` });
    return { ok: false, error };
  };

  const checked = checkFileBeforeReading(file);
  if (!checked.ok) return fail(checked.error, '이름·크기 확인');
  const { kind } = checked;

  let bytes;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch (error) {
    return fail(FILE_ERRORS.READ_FAILED, error?.name ?? 'unknown');
  }

  const result = await READERS[kind](bytes);
  if (!result.ok) return fail(result.error, result.detail);
  const amountError = checkTextAmount(kind, result);
  if (amountError) return fail(amountError, `${result.unitCount}개 중 글 ${result.contentLength}자`);

  const text = normalizeText(result.text);
  const value = {
    kind,
    fileName,
    text: text.slice(0, PAGE_TEXT_MAX_LENGTH),
    unitCount: result.unitCount,
    notesCount: result.notesCount,
    emptyCount: result.emptyCount,
    language: detectLanguage(result.plainText),
    length: text.length,
    truncated: result.stoppedEarly || text.length > PAGE_TEXT_MAX_LENGTH,
  };
  logStep(`✓ ${KIND_LABELS[kind]} 글 읽기 (${elapsed()})`, {
    [kind === 'pdf' ? '쪽' : '슬라이드']: value.unitCount,
    글없는곳: value.emptyCount,
    노트: value.notesCount,
    글길이: `${value.length.toLocaleString('ko-KR')}자`,
    언어: value.language,
    잘림: value.truncated,
  });
  logPreview('파일 글', value.text);
  return { ok: true, value };
}

/**
 * 파일에서 꺼낸 글을 확인한다. 짧은 글은 읽을 때 이미 걸렀다. (readFileSource)
 * @param {FileSource} file
 * @returns {import('./views/setup-tab.js').SourceCheck}
 */
export function checkFileSource(file) {
  const n = (value) => formatNumber(value);
  const S = MESSAGES.panel.setup;
  const meta = file.truncated ? `${S.pageLine(n(file.length))} · ${S.partialLine}` : S.pageLine(n(file.length));
  return { text: file.text, language: file.language, meta, isWarning: false };
}
