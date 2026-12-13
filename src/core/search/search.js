/**
 * 저장한 요약 검색. DOM과 chrome.*을 모르는 순수 함수.
 */

/**
 * @typedef {Object} Section
 * @property {string} label
 * @property {string} text
 */

/**
 * @typedef {Object} SearchableItem
 * @property {string} title
 * @property {Section[]} sections
 * @property {string[]} keywords
 * @property {string} note
 * @property {string} categoryId
 * @property {string} createdAt
 */

/**
 * @param {unknown} query
 * @returns {string} 앞뒤 공백을 지우고 소문자로 바꾼 검색어. 문자열이 아니면 빈 문자열
 */
export function normalizeQuery(query) {
  return typeof query === 'string' ? query.trim().toLowerCase() : '';
}

/**
 * @param {SearchableItem} item
 * @returns {string[]} 검색 대상 글 (제목, 요약, 내 생각, 키워드)
 */
export function getSearchableTexts(item) {
  return [
    item.title,
    ...item.sections.map((section) => section.text),
    item.note,
    ...item.keywords,
  ].filter((text) => typeof text === 'string');
}

/**
 * @param {SearchableItem} item
 * @param {string} normalizedQuery normalizeQuery를 거친 검색어
 * @returns {boolean}
 */
export function itemMatchesQuery(item, normalizedQuery) {
  if (!normalizedQuery) return true;
  return getSearchableTexts(item).some((text) => text.toLowerCase().includes(normalizedQuery));
}

/**
 * 카테고리와 검색어로 거른 뒤 최근 것부터 정렬한다.
 * @template {SearchableItem} T
 * @param {T[]} items
 * @param {{ categoryId: string | null, query: string }} filter
 *   categoryId가 null이면 모든 카테고리
 * @returns {T[]}
 */
export function filterItems(items, { categoryId, query }) {
  const normalizedQuery = normalizeQuery(query);
  return items
    .filter((item) => categoryId === null || item.categoryId === categoryId)
    .filter((item) => itemMatchesQuery(item, normalizedQuery))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
