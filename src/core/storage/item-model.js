/**
 * 저장 항목과 카테고리의 모양을 확인하고 다듬는 순수 함수. (DOM, chrome.*, IndexedDB를 모른다)
 * 저장소에서 읽은 값과 화면에서 온 값은 모두 외부 입력이므로 여기를 거친다. (prd.md 8장)
 */
import { DEFAULT_CATEGORY_ID, SAVE_LIMITS } from '../../shared/constants.js';
import { findStoredFormat, RAW_FORMAT } from '../../shared/formats.js';
import { toSafeHttpUrl } from '../../shared/utils.js';
import { STORAGE_ERROR_CODES } from './errors.js';

/**
 * @typedef {Object} Item
 * @property {string} id
 * @property {string} title
 * @property {boolean} titleIsCustom  사용자가 제목을 바꿨는지
 * @property {'web' | 'file'} sourceType
 * @property {string} sourceUrl       http·https 주소만 (아니면 빈 문자열)
 * @property {string} sourceTitle
 * @property {string} fileName
 * @property {string} format
 * @property {{ label: string, text: string }[]} sections
 * @property {string[]} keywords
 * @property {string} note            내 생각
 * @property {string} categoryId
 * @property {string} language
 * @property {string} engine          'builtin' | 'gemini' | 'none' (원문만 저장)
 * @property {string} createdAt       ISO 날짜
 * @property {string} updatedAt
 */

/**
 * @typedef {Object} Category
 * @property {string} id
 * @property {string} name
 * @property {boolean} isDefault  "미분류"만 true
 * @property {string} createdAt
 */

/**
 * @param {unknown} value
 * @param {number} maxLength
 * @returns {string}
 */
function cleanText(value, maxLength) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

/**
 * @param {unknown} value
 * @returns {{ label: string, text: string }[]}
 */
function cleanSections(value) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((section) => section && typeof section.label === 'string' && typeof section.text === 'string')
    .map((section) => ({ label: cleanText(section.label, SAVE_LIMITS.TITLE), text: cleanText(section.text, SAVE_LIMITS.SECTION_TEXT) }))
    .filter((section) => section.label);
}

/**
 * @param {unknown} value
 * @returns {string[]}
 */
function cleanKeywords(value) {
  if (!Array.isArray(value)) return [];
  const keywords = value.map((keyword) => cleanText(keyword, SAVE_LIMITS.KEYWORD)).filter(Boolean);
  return [...new Set(keywords)].slice(0, SAVE_LIMITS.KEYWORD_COUNT);
}

/**
 * 제목이 비면 원문 제목을 쓴다. (prd.md F-403)
 * @param {unknown} title
 * @param {string} sourceTitle
 * @param {string} fallback 둘 다 없을 때 쓸 제목
 * @returns {{ title: string, titleIsCustom: boolean }}
 */
export function resolveTitle(title, sourceTitle, fallback) {
  const typed = cleanText(title, SAVE_LIMITS.TITLE);
  if (!typed) return { title: sourceTitle || fallback, titleIsCustom: false };
  return { title: typed, titleIsCustom: typed !== sourceTitle };
}

/**
 * 원문은 AI를 쓰지 않았으므로 'none'이다.
 * @param {string} formatId
 * @param {unknown} engine
 * @returns {'builtin' | 'gemini' | 'none'}
 */
function readEngine(formatId, engine) {
  if (formatId === RAW_FORMAT.id) return 'none';
  return engine === 'gemini' ? 'gemini' : 'builtin';
}

/**
 * 요약본(Draft)으로 새 저장 항목을 만든다.
 * @param {Object} draft  사이드 패널의 요약본
 * @param {{ id: string, now: string, untitled: string, categoryIds: string[] }} context
 * @returns {{ ok: true, item: Item } | { ok: false, code: string }}
 */
export function buildNewItem(draft, { id, now, untitled, categoryIds }) {
  if (!draft || typeof draft !== 'object') return { ok: false, code: STORAGE_ERROR_CODES.INVALID_ITEM };
  const format = findStoredFormat(draft.format);
  const sections = cleanSections(draft.sections);
  if (!format || sections.length === 0) return { ok: false, code: STORAGE_ERROR_CODES.INVALID_ITEM };

  // 파일은 이름만 기록하고 주소는 두지 않는다. (원본 파일은 저장하지 않는다, AGENTS.md 3.4)
  const isFile = draft.sourceType === 'file';
  const fileName = isFile ? cleanText(draft.fileName, SAVE_LIMITS.TITLE) : '';
  if (isFile && !fileName) return { ok: false, code: STORAGE_ERROR_CODES.INVALID_ITEM };
  const sourceTitle = cleanText(draft.sourceTitle, SAVE_LIMITS.TITLE) || fileName;
  const categoryId = categoryIds.includes(draft.categoryId) ? draft.categoryId : DEFAULT_CATEGORY_ID;
  return {
    ok: true,
    item: {
      id,
      ...resolveTitle(draft.title, sourceTitle, untitled),
      sourceType: isFile ? 'file' : 'web',
      sourceUrl: isFile ? '' : toSafeHttpUrl(cleanText(draft.sourceUrl, SAVE_LIMITS.URL)),
      sourceTitle,
      fileName,
      format: format.id,
      sections,
      keywords: cleanKeywords(draft.keywords),
      note: cleanText(draft.note, SAVE_LIMITS.NOTE),
      categoryId,
      language: cleanText(draft.language, 10),
      engine: readEngine(format.id, draft.engine),
      createdAt: now,
      updatedAt: now,
    },
  };
}

/**
 * @typedef {Object} ItemChanges
 * @property {string} [title]
 * @property {string[]} [sectionTexts] 항목 순서대로 바꾼 내용 (항목 이름은 형식이 정하므로 바꾸지 않는다)
 * @property {string} [note]
 * @property {string} [categoryId]
 */

/**
 * 저장한 항목을 고친다. 바꿀 수 있는 것은 제목, 요약 내용, 내 생각, 카테고리뿐이다.
 * @param {Item} item
 * @param {ItemChanges} changes
 * @param {{ now: string, untitled: string, categoryIds: string[] }} context
 * @returns {Item}
 */
export function applyItemChanges(item, changes, { now, untitled, categoryIds }) {
  const next = { ...item, updatedAt: now };
  if (changes.title !== undefined) Object.assign(next, resolveTitle(changes.title, item.sourceTitle, untitled));
  if (Array.isArray(changes.sectionTexts)) {
    next.sections = item.sections.map((section, index) => ({
      label: section.label,
      text: typeof changes.sectionTexts[index] === 'string'
        ? cleanText(changes.sectionTexts[index], SAVE_LIMITS.SECTION_TEXT)
        : section.text,
    }));
  }
  if (changes.note !== undefined) next.note = cleanText(changes.note, SAVE_LIMITS.NOTE);
  if (changes.categoryId !== undefined) {
    next.categoryId = categoryIds.includes(changes.categoryId) ? changes.categoryId : DEFAULT_CATEGORY_ID;
  }
  return next;
}

/**
 * 저장소에서 읽은 항목을 확인한다. 모양이 맞지 않으면 null (화면에 보이지 않게 건너뛴다).
 * @param {unknown} raw
 * @returns {Item | null}
 */
export function readStoredItem(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string') return null;
  const sections = cleanSections(raw.sections);
  const format = findStoredFormat(raw.format);
  if (!format || sections.length === 0) return null;
  const createdAt = typeof raw.createdAt === 'string' ? raw.createdAt : '';
  return {
    id: raw.id,
    title: cleanText(raw.title, SAVE_LIMITS.TITLE),
    titleIsCustom: raw.titleIsCustom === true,
    sourceType: raw.sourceType === 'file' ? 'file' : 'web',
    sourceUrl: toSafeHttpUrl(raw.sourceUrl),
    sourceTitle: cleanText(raw.sourceTitle, SAVE_LIMITS.TITLE),
    fileName: cleanText(raw.fileName, SAVE_LIMITS.TITLE),
    format: raw.format,
    sections,
    keywords: cleanKeywords(raw.keywords),
    note: cleanText(raw.note, SAVE_LIMITS.NOTE),
    categoryId: typeof raw.categoryId === 'string' ? raw.categoryId : DEFAULT_CATEGORY_ID,
    language: cleanText(raw.language, 10),
    engine: readEngine(format.id, raw.engine),
    createdAt,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : createdAt,
  };
}

/**
 * @param {unknown} raw
 * @returns {Category | null}
 */
export function readStoredCategory(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string') return null;
  const name = cleanText(raw.name, SAVE_LIMITS.CATEGORY_NAME * 2);
  if (!name) return null;
  return {
    id: raw.id,
    name,
    isDefault: raw.id === DEFAULT_CATEGORY_ID,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : '',
  };
}

/**
 * 카테고리 이름을 확인한다. 같은 이름(대소문자 무시)은 하나만 둔다.
 * @param {unknown} name
 * @param {Category[]} categories 지금 있는 카테고리
 * @param {string} [exceptId] 이름을 바꾸는 카테고리 자신
 * @returns {{ ok: true, name: string } | { ok: false, code: string }}
 */
export function checkCategoryName(name, categories, exceptId = '') {
  const trimmed = typeof name === 'string' ? name.trim().replace(/\s+/g, ' ') : '';
  if (!trimmed) return { ok: false, code: STORAGE_ERROR_CODES.EMPTY_NAME };
  if (trimmed.length > SAVE_LIMITS.CATEGORY_NAME) return { ok: false, code: STORAGE_ERROR_CODES.NAME_TOO_LONG };
  const lowered = trimmed.toLowerCase();
  const isDuplicate = categories.some((category) => category.id !== exceptId && category.name.toLowerCase() === lowered);
  if (isDuplicate) return { ok: false, code: STORAGE_ERROR_CODES.DUPLICATE_NAME };
  return { ok: true, name: trimmed };
}

/**
 * 카테고리 순서: 만든 순서대로, "미분류"는 맨 뒤.
 * @param {Category[]} categories
 * @returns {Category[]}
 */
export function sortCategories(categories) {
  return [...categories].sort((a, b) => {
    if (a.isDefault !== b.isDefault) return a.isDefault ? 1 : -1;
    return a.createdAt.localeCompare(b.createdAt);
  });
}
