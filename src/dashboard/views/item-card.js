import { MESSAGES } from '../../shared/messages.js';
import { formatFullDate, toSafeHttpUrl } from '../../shared/utils.js';
import { ALL_CATEGORIES_ID, EXPORT_FORMATS, SAVE_LIMITS } from '../../shared/constants.js';
import { createConfirmBox, createElement, createKeywordList } from '../../shared/components.js';
import { splitByMatches } from '../../core/search/highlight.js';
import { createSelectMenu } from '../../shared/select-menu.js';
import { createKebabMenu } from './kebab-menu.js';

const M = MESSAGES.dashboard.library;

/**
 * 검색어와 일치한 부분을 <mark> 요소로 감싼다. HTML 문자열을 쓰지 않고 DOM으로 만든다.
 * @param {string} tag
 * @param {string} className
 * @param {string} text
 * @param {string} query
 * @param {Record<string, string | null>} [attrs]
 * @returns {HTMLElement}
 */
function createHighlightedText(tag, className, text, query, attrs = {}) {
  const element = createElement(tag, { className, attrs });
  for (const part of splitByMatches(text, query)) {
    element.append(part.isMatch ? createElement('mark', { text: part.text }) : part.text);
  }
  return element;
}

/**
 * @param {import('../../core/storage/item-model.js').Item} item
 * @param {string} query
 * @param {string | null} lang
 */
function renderSections(item, query, lang) {
  return createElement('dl', { className: 'item-card__sections', attrs: { lang } }, item.sections.flatMap((section) => [
    createElement('dt', { className: 'item-card__section-label', text: section.label }),
    createHighlightedText('dd', 'item-card__section-text', section.text, query),
  ]));
}

/**
 * 수정 양식. 입력하는 값은 editing 상태에 바로 적는다. (다시 그려도 적던 내용이 남도록)
 * @param {import('../../core/storage/item-model.js').Item} item
 * @param {import('../library-controller.js').EditState} editing
 * @param {import('../../core/storage/item-model.js').Category[]} categories
 * @param {Object} handlers
 * @returns {HTMLElement}
 */
function renderEditForm(item, editing, categories, handlers) {
  const id = item.id;
  const bind = (element, value, onInput) => {
    element.value = value;
    element.disabled = editing.busy;
    element.addEventListener('input', () => onInput(element.value));
    return element;
  };
  // control이 드롭다운이면 { id, element } 모양이다. 라벨 id는 드롭다운이 "라벨, 지금 값"으로 읽히게 쓴다.
  const field = (labelText, control, hint) => createElement('div', { className: 'stack stack--tight' }, [
    createElement('label', { className: 'field-label', text: labelText, attrs: { id: `${control.id}-label`, for: control.id } }),
    control.element ?? control,
    hint ? createElement('p', { className: 'hint', text: hint }) : null,
  ]);

  const title = bind(createElement('input', { className: 'field', attrs: { id: `edit-title-${id}`, type: 'text', maxlength: SAVE_LIMITS.TITLE } }),
    editing.title, (value) => { editing.title = value; });
  const sections = item.sections.map((section, index) => field(
    M.sectionEditLabel(section.label),
    bind(createElement('textarea', { className: 'field', attrs: { id: `edit-section-${id}-${index}`, rows: 3 } }),
      editing.sectionTexts[index] ?? '', (value) => { editing.sectionTexts[index] = value; }),
  ));
  const note = bind(createElement('textarea', { className: 'field', attrs: { id: `edit-note-${id}`, rows: 3, maxlength: SAVE_LIMITS.NOTE } }),
    editing.note, (value) => { editing.note = value; });
  const categoryId = `edit-category-${id}`;
  const category = {
    id: categoryId,
    element: createSelectMenu({
      id: categoryId,
      labelId: `${categoryId}-label`,
      options: categories.map((entry) => ({ value: entry.id, label: entry.name })),
      value: editing.categoryId,
      onChange: (value) => { editing.categoryId = value; },
    }).element,
  };

  const save = createElement('button', {
    className: 'btn btn--primary btn--small',
    text: editing.busy ? MESSAGES.common.saving : M.saveEdit,
    attrs: { type: 'submit', disabled: editing.busy },
  });
  const cancel = createElement('button', { className: 'btn btn--small', text: MESSAGES.common.cancel, attrs: { type: 'button', disabled: editing.busy } });
  cancel.addEventListener('click', handlers.cancelEdit);

  const form = createElement('form', { className: 'stack', attrs: { 'aria-label': M.editLabel(item.title) } }, [
    field(M.titleLabel, title, M.titleHint),
    ...sections,
    field(M.noteLabel, note),
    field(M.categoryLabel, category),
    editing.error ? createElement('p', { className: 'hint hint--warning', text: editing.error, attrs: { role: 'alert' } }) : null,
    createElement('div', { className: 'row' }, [save, cancel]),
  ]);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    handlers.saveEdit();
  });
  form.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !editing.busy) handlers.cancelEdit();
  });
  return form;
}

/**
 * 케밥 메뉴(⋮): [원본 보기] [수정하기] [이동하기 › 카테고리 목록] [내보내기 › 파일 형식] [삭제하기].
 * 원본 보기는 안전한 http·https 주소가 있는 웹 글에만 둔다. (파일은 원본을 저장하지 않는다)
 * @param {import('../../core/storage/item-model.js').Item} item
 * @param {import('../../core/storage/item-model.js').Category[]} categories
 * @param {Object} handlers
 * @returns {HTMLElement}
 */
function renderItemMenu(item, categories, handlers) {
  const url = item.sourceType === 'file' ? null : toSafeHttpUrl(item.sourceUrl);
  return createKebabMenu({
    label: M.moreActions(item.title),
    buttonAttrs: { 'data-action': 'menu', 'data-id': item.id },
    items: [
      url ? { label: M.menuOpenSource, href: url, title: MESSAGES.common.newTabHint } : null,
      { label: M.menuEdit, onSelect: () => handlers.startEdit(item.id) },
      {
        label: M.menuMove,
        children: categories.map((category) => ({
          label: category.name,
          checked: category.id === item.categoryId,
          onSelect: () => handlers.moveItem(item.id, category.id),
        })),
      },
      {
        label: M.menuExport,
        children: EXPORT_FORMATS.map((formatId) => ({
          label: M.exportFormats[formatId],
          onSelect: () => handlers.exportItem(item.id, formatId),
        })),
      },
      { label: M.menuDelete, onSelect: () => handlers.startDelete(item.id) },
    ].filter(Boolean),
  });
}

/**
 * 카드 아래쪽 오른편: 파일이면 파일 이름, 삭제 중이면 확인 상자를 보여 준다.
 * @param {import('../../core/storage/item-model.js').Item} item
 * @param {{ id: string, busy: boolean } | null} deleting
 * @param {Object} handlers
 * @returns {HTMLElement | null}
 */
function renderFootSide(item, deleting, handlers) {
  if (deleting?.id === item.id) {
    return createConfirmBox({
      message: M.deleteConfirm(item.title),
      confirmLabel: M.deleteYes,
      cancelLabel: MESSAGES.common.cancel,
      busy: deleting.busy,
      onConfirm: handlers.confirmDelete,
      onCancel: handlers.cancelDelete,
    }).element;
  }
  if (item.sourceType === 'file') return createElement('span', { className: 'hint', text: MESSAGES.common.fileSource(item.fileName) });
  return null;
}

/**
 * 저장한 요약 카드. 보기, 수정, 삭제 확인 세 가지 모습이 있다.
 * @param {import('../../core/storage/item-model.js').Item} item
 * @param {Object} options
 * @param {import('../../core/storage/item-model.js').Category[]} options.categories
 * @param {string} options.query
 * @param {import('../library-controller.js').LibraryUiState} options.ui
 * @param {Object} options.handlers
 * @returns {HTMLElement}
 */
export function renderItemCard(item, { categories, query, ui, handlers }) {
  // 카테고리 이름은 [전체]를 볼 때만 보여 준다. 한 카테고리만 볼 때는 모두 같아서 뺀다.
  const category = ui.categoryId === ALL_CATEGORIES_ID
    ? categories.find((candidate) => candidate.id === item.categoryId)
    : null;
  // 한국어가 아닌 요약은 화면 낭독기가 올바른 발음을 쓰도록 lang을 붙인다.
  const lang = item.language && item.language !== 'ko' ? item.language : null;

  // 제목 위: 카테고리 이름(전체 보기에서만), 제목 아래: 저장한 연도와 날짜만.
  const head = createElement('header', { className: 'item-card__head' }, [
    category ? createElement('p', { className: 'item-card__category', text: category.name }) : null,
    createHighlightedText('h3', 'item-card__title', item.title, query, { lang }),
    createElement('time', { className: 'item-card__date', text: formatFullDate(item.createdAt), attrs: { datetime: item.createdAt } }),
  ]);

  if (ui.editing?.id === item.id) {
    return createElement('article', { className: 'item-card item-card--editing' }, [head, renderEditForm(item, ui.editing, categories, handlers)]);
  }

  return createElement('article', { className: 'item-card' }, [
    createElement('div', { className: 'item-card__top' }, [head, renderItemMenu(item, categories, handlers)]),
    renderSections(item, query, lang),
    item.note
      ? createElement('p', { className: 'item-card__note' }, [
        createElement('span', { className: 'item-card__note-label', text: M.noteLabel }),
        createHighlightedText('span', '', item.note, query),
      ])
      : null,
    createElement('footer', { className: 'item-card__foot' }, [
      // 검색어와 맞는 부분은 다른 글처럼 <mark>로 강조한다.
      createKeywordList(item.keywords, {
        label: M.keywordsLabel,
        renderText: (text) => createHighlightedText('span', '', text, query),
      }),
      renderFootSide(item, ui.deleting, handlers),
    ]),
  ]);
}
