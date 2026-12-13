import { ALL_CATEGORIES_ID } from '../../shared/constants.js';
import { MESSAGES } from '../../shared/messages.js';
import { createElement, createEmptyState } from '../../shared/components.js';
import { filterItems, normalizeQuery } from '../../core/search/search.js';
import { renderCategorySidebar } from './category-sidebar.js';
import { renderItemCard } from './item-card.js';

const M = MESSAGES.dashboard.library;

/**
 * 오른쪽 결과 영역 (제목 + 카드 목록 또는 빈 화면)
 * @param {Object} options
 * @param {import('../../core/storage/item-model.js').Item[]} options.items
 * @param {import('../../core/storage/item-model.js').Category[]} options.categories
 * @param {string} options.query
 * @param {import('../library-controller.js').LibraryUiState} options.ui
 * @param {Object} options.handlers
 * @param {number} options.skipped 모양이 맞지 않아 건너뛴 항목 수
 * @returns {HTMLElement}
 */
function renderResults({ items, categories, query, ui, handlers, skipped }) {
  const filterCategoryId = ui.categoryId === ALL_CATEGORIES_ID ? null : ui.categoryId;
  const results = filterItems(items, { categoryId: filterCategoryId, query });
  const categoryName = categories.find((category) => category.id === ui.categoryId)?.name ?? M.all;
  const hasQuery = Boolean(normalizeQuery(query));

  const heading = createElement('div', { className: 'library__heading' }, [
    createElement('h2', {
      className: 'section-title',
      text: hasQuery ? M.searchTitle(query.trim(), results.length) : M.listTitle(categoryName, results.length),
      attrs: { tabindex: '-1' },
    }),
    hasQuery ? createElement('p', { className: 'hint', text: M.searchMeta(categoryName) }) : null,
  ]);
  const notice = createElement('p', { className: 'library__notice', text: ui.notice, attrs: { role: 'status', tabindex: '-1' } });
  const skippedNote = skipped > 0 ? createElement('p', { className: 'hint hint--warning', text: M.skipped(skipped) }) : null;

  const body = results.length === 0
    ? [hasQuery
      ? createEmptyState({ title: M.noResultTitle, body: M.noResultBody })
      : createEmptyState({ title: M.emptyTitle, body: M.emptyBody })]
    : results.map((item) => renderItemCard(item, { categories, query, ui, handlers }));

  return createElement('section', { className: 'library__results' }, [heading, notice, skippedNote, ...body]);
}

/**
 * [저장소] 탭: 왼쪽 카테고리 목록, 오른쪽 요약 카드.
 * @param {Object} options
 * @param {{ status: 'loading' } | { status: 'error' } | { status: 'ready', items: Object[], categories: Object[], skipped: number }} options.data
 * @param {string} options.query
 * @param {import('../library-controller.js').LibraryUiState} options.ui
 * @param {Object} options.handlers library-controller.js의 handlers
 * @returns {HTMLElement}
 */
export function renderLibrary({ data, query, ui, handlers }) {
  if (data.status === 'loading') {
    return createElement('p', { className: 'hint', text: M.loading, attrs: { role: 'status' } });
  }
  if (data.status === 'error') {
    return createElement('p', { className: 'notice notice--pink', text: M.loadFailed, attrs: { role: 'alert' } });
  }
  const { items, categories, skipped } = data;
  return createElement('div', { className: 'library' }, [
    renderCategorySidebar({ items, categories, ui, handlers }),
    renderResults({ items, categories, query, ui, handlers, skipped }),
  ]);
}
