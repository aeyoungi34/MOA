import { SAVE_LIMITS } from '../../shared/constants.js';
import { MESSAGES } from '../../shared/messages.js';
import { createElement, createNameForm } from '../../shared/components.js';
import { createSelectMenu } from '../../shared/select-menu.js';

const M = MESSAGES.panel.result;

/**
 * @typedef {{ ok: true, category: { id: string, name: string } } | { ok: false, message: string }} CreateCategoryResult
 */

/**
 * 요약본의 카테고리 고르기와 [+ 새로] 만들기. (prd.md F-404)
 * 다른 화면에서 카테고리가 바뀌면 setCategories로 목록만 바꾼다. (적던 내용과 포커스를 지키기 위해)
 * @param {Object} options
 * @param {import('./result-tab.js').Draft} options.draft  고른 값을 draft.categoryId에 바로 적는다
 * @param {{ id: string, name: string }[]} options.categories
 * @param {(name: string) => Promise<CreateCategoryResult>} options.onCreateCategory
 * @returns {{ element: HTMLElement, setCategories: (categories: { id: string, name: string }[]) => void }}
 */
export function createCategoryField({ draft, categories, onCreateCategory }) {
  let currentCategories = categories;
  const select = createSelectMenu({
    id: 'draft-category',
    labelId: 'draft-category-label',
    options: [],
    value: draft.categoryId,
    onChange: (value) => {
      draft.categoryId = value;
    },
  });

  function fillOptions() {
    // 고른 카테고리가 지워졌으면 첫 항목이 아니라 "미분류"(맨 뒤)로 돌린다.
    const exists = currentCategories.some((category) => category.id === draft.categoryId);
    if (!exists) draft.categoryId = currentCategories.find((category) => category.isDefault)?.id ?? draft.categoryId;
    select.setOptions(currentCategories.map((category) => ({ value: category.id, label: category.name })), draft.categoryId);
  }

  const newButton = createElement('button', {
    className: 'btn',
    text: M.newCategory,
    attrs: { type: 'button', 'aria-label': M.newCategoryLabel },
  });
  const pickRow = createElement('div', { className: 'row' }, [select.element, newButton]);
  const notice = createElement('p', { className: 'hint', attrs: { role: 'status' } });
  const body = createElement('div', {}, [pickRow]);

  /** @param {{ value?: string, error?: string, busy?: boolean }} formState */
  function showForm(formState = {}) {
    const form = createNameForm({
      id: 'draft-new-category',
      label: M.categoryNameLabel,
      submitLabel: M.createCategory,
      cancelLabel: MESSAGES.common.cancel,
      maxLength: SAVE_LIMITS.CATEGORY_NAME,
      ...formState,
      onSubmit: async (name) => {
        showForm({ value: name, busy: true });
        const result = await onCreateCategory(name);
        if (!result.ok) {
          showForm({ value: name, error: result.message });
          return;
        }
        if (!currentCategories.some((category) => category.id === result.category.id)) {
          currentCategories = [...currentCategories, result.category];
        }
        draft.categoryId = result.category.id;
        fillOptions();
        notice.textContent = M.categoryCreated(result.category.name);
        body.replaceChildren(pickRow);
        select.focus();
      },
      onCancel: () => {
        body.replaceChildren(pickRow);
        newButton.focus();
      },
    });
    body.replaceChildren(form.element);
    if (!formState.busy) form.focus();
  }

  newButton.addEventListener('click', () => {
    notice.textContent = '';
    showForm();
  });
  fillOptions();

  const element = createElement('div', {}, [
    createElement('label', { className: 'field-label', text: M.category, attrs: { id: 'draft-category-label', for: 'draft-category' } }),
    body,
    notice,
  ]);
  return {
    element,
    setCategories(next) {
      currentCategories = next;
      fillOptions();
    },
  };
}
