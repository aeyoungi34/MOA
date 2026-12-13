import { ALL_CATEGORIES_ID, SAVE_LIMITS } from '../../shared/constants.js';
import { MESSAGES } from '../../shared/messages.js';
import { createCatImage, createConfirmBox, createElement, createNameForm } from '../../shared/components.js';
import { countItemsByCategory } from '../../core/stats/aggregate.js';

const M = MESSAGES.dashboard.library;

/**
 * @param {string} action
 * @param {string} id
 * @param {string} text
 * @param {Record<string, string>} [attrs]
 */
function createSmallButton(action, id, text, attrs = {}) {
  return createElement('button', {
    className: 'btn btn--small',
    text,
    attrs: { type: 'button', 'data-action': action, 'data-id': id, ...attrs },
  });
}

/**
 * @param {import('../library-controller.js').CategoryFormState} form
 * @param {Object} handlers
 */
function renderCategoryForm(form, handlers) {
  return createNameForm({
    id: 'category-name-input',
    label: M.categoryNameLabel,
    submitLabel: form.mode === 'new' ? M.createCategory : M.renameSave,
    cancelLabel: MESSAGES.common.cancel,
    value: form.value,
    error: form.error,
    busy: form.busy,
    maxLength: SAVE_LIMITS.CATEGORY_NAME,
    onSubmit: handlers.submitCategoryForm,
    onCancel: handlers.cancelCategoryForm,
  }).element;
}

/**
 * 카테고리 한 줄. 관리 모드면 [이름 바꾸기] [삭제]가 붙는다. ("미분류"는 바꿀 수 없다)
 * @param {{ categoryId: string, name: string, count: number, isDefault: boolean }} entry
 * @param {import('../library-controller.js').LibraryUiState} ui
 * @param {Object} handlers
 */
function renderCategoryEntry(entry, ui, handlers) {
  const select = createElement('button', {
    className: 'category-button',
    attrs: { type: 'button', 'aria-pressed': String(entry.categoryId === ui.categoryId), 'data-action': 'select-category', 'data-id': entry.categoryId },
  }, [
    createElement('span', { text: entry.name }),
    createElement('span', { className: 'category-button__count', text: String(entry.count), attrs: { 'aria-label': M.countLabel(entry.count) } }),
  ]);
  select.addEventListener('click', () => handlers.selectCategory(entry.categoryId));

  const isAll = entry.categoryId === ALL_CATEGORIES_ID;
  if (ui.categoryForm?.mode === 'rename' && ui.categoryForm.id === entry.categoryId) {
    return createElement('li', { className: 'category-entry' }, [renderCategoryForm(ui.categoryForm, handlers)]);
  }
  if (ui.deletingCategory?.id === entry.categoryId) {
    const target = ui.deletingCategory;
    return createElement('li', { className: 'category-entry' }, [
      select,
      createConfirmBox({
        message: target.error || M.deleteCategoryConfirm(target.name, target.count),
        confirmLabel: M.deleteYes,
        cancelLabel: MESSAGES.common.cancel,
        busy: target.busy,
        onConfirm: handlers.confirmDeleteCategory,
        onCancel: handlers.cancelDeleteCategory,
      }).element,
    ]);
  }
  if (!ui.managing || isAll) return createElement('li', { className: 'category-entry' }, [select]);
  if (entry.isDefault) {
    return createElement('li', { className: 'category-entry' }, [select, createElement('p', { className: 'hint', text: M.defaultLockedHint })]);
  }

  const rename = createSmallButton('rename-category', entry.categoryId, M.rename, { 'aria-label': M.renameLabel(entry.name) });
  const remove = createSmallButton('delete-category', entry.categoryId, MESSAGES.common.delete, { 'aria-label': M.deleteCategoryLabel(entry.name) });
  rename.addEventListener('click', () => handlers.startRename(entry.categoryId));
  remove.addEventListener('click', () => handlers.startDeleteCategory(entry.categoryId));
  return createElement('li', { className: 'category-entry' }, [select, createElement('div', { className: 'row' }, [rename, remove])]);
}

/**
 * 저장소 탭 왼쪽: 카테고리 목록과 개수, 새로 만들기, 관리. (prd.md F-501, F-502, F-601~F-603)
 * @param {Object} options
 * @param {import('../../core/storage/item-model.js').Item[]} options.items
 * @param {import('../../core/storage/item-model.js').Category[]} options.categories
 * @param {import('../library-controller.js').LibraryUiState} options.ui
 * @param {Object} options.handlers
 * @returns {HTMLElement}
 */
export function renderCategorySidebar({ items, categories, ui, handlers }) {
  const defaults = new Set(categories.filter((category) => category.isDefault).map((category) => category.id));
  const entries = [
    { categoryId: ALL_CATEGORIES_ID, name: M.all, count: items.length, isDefault: false },
    ...countItemsByCategory(items, categories).map((entry) => ({ ...entry, isDefault: defaults.has(entry.categoryId) })),
  ];

  const newButton = createSmallButton('new-category', '', M.newCategory, { class: 'btn btn--small library__new' });
  const manage = createSmallButton('toggle-manage', '', ui.managing ? M.manageDone : M.manage, { 'aria-pressed': String(ui.managing) });
  newButton.addEventListener('click', handlers.startNewCategory);
  manage.addEventListener('click', handlers.toggleManage);

  return createElement('aside', { className: 'library__sidebar' }, [
    createElement('h2', { className: 'section-title', text: M.categoriesTitle }),
    createElement('ul', { className: 'category-list' }, entries.map((entry) => renderCategoryEntry(entry, ui, handlers))),
    ui.categoryForm?.mode === 'new'
      ? renderCategoryForm(ui.categoryForm, handlers)
      : createElement('div', { className: 'row' }, [newButton, manage]),
    createElement('div', { className: 'notice notice--pink decor' }, [
      createCatImage({ size: 48, className: 'notice__cat' }),
      createElement('span', { className: 'library__collected', text: M.collected(items.length) }),
    ]),
  ]);
}
