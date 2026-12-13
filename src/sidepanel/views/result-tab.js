import { findStoredFormat } from '../../shared/formats.js';
import { MESSAGES } from '../../shared/messages.js';
import { formatNumber, toSafeHttpUrl } from '../../shared/utils.js';
import { createCatImage, createChip, createConfirmBox, createElement, createEmptyState, createKeywordList } from '../../shared/components.js';
import { createCategoryField } from './category-field.js';

const M = MESSAGES.panel.result;

/**
 * @typedef {Object} Draft
 * @property {string} title
 * @property {string} sourceTitle
 * @property {string} sourceUrl
 * @property {'web' | 'file'} sourceType
 * @property {string} fileName  파일을 요약했을 때만
 * @property {string} format
 * @property {{ label: string, text: string }[]} sections
 * @property {string[]} keywords
 * @property {string} note
 * @property {string} categoryId
 * @property {string} language
 * @property {'builtin' | 'gemini' | 'none'} engine 원문만 저장하면 'none'
 */

/**
 * 요약 글자 수: 항목 내용의 길이를 모두 더한다. (항목 이름과 키워드는 세지 않는다)
 * @param {Draft} draft
 * @returns {string}
 */
function describeLength(draft) {
  const length = formatNumber(draft.sections.reduce((sum, section) => sum + section.text.length, 0));
  return draft.engine === 'none' ? M.rawLength(length) : M.summaryLength(length);
}

/**
 * 요약 항목 카드 목록. 수정 모드면 글상자로 보여 준다.
 * @param {Draft} draft
 * @param {boolean} isEditing
 * @param {() => void} onEdit 수정할 때마다 불린다 (글자 수를 다시 세기 위해)
 * @returns {HTMLElement}
 */
function renderSections(draft, isEditing, onEdit) {
  // 한국어가 아닌 요약은 화면 읽기 프로그램이 올바른 발음을 쓰도록 lang을 붙인다.
  const lang = draft.language && draft.language !== 'ko' ? draft.language : null;
  const list = createElement('div', { className: 'stack stack--tight' });
  draft.sections.forEach((section, index) => {
    const content = isEditing
      ? createElement('textarea', {
          className: 'field section-card__editor',
          attrs: { rows: 3, lang, 'aria-label': M.sectionEditLabel(section.label) },
        })
      : createElement('p', { className: 'section-card__text', text: section.text, attrs: { lang } });
    if (isEditing) {
      content.value = section.text;
      content.addEventListener('input', () => {
        draft.sections[index].text = content.value;
        onEdit();
      });
    }
    list.append(
      createElement('article', { className: 'section-card' }, [createChip(section.label, 'yellow'), content]),
    );
  });
  return list;
}

/**
 * 제목 칸. 수정 모드일 때만 입력칸이고, 평소에는 글자로만 보여 준다.
 * @param {Draft} draft
 * @param {boolean} isEditing
 * @returns {HTMLElement}
 */
function renderTitleField(draft, isEditing) {
  const labelChildren = [M.titleLabel, ' ', createElement('span', { className: 'field-label__hint', text: M.titleHint })];
  let body;
  let label;
  if (isEditing) {
    body = createElement('input', {
      className: 'field',
      attrs: { id: 'draft-title', type: 'text', autocomplete: 'off' },
    });
    body.value = draft.title;
    body.addEventListener('input', () => {
      draft.title = body.value;
    });
    label = createElement('label', { className: 'field-label', attrs: { for: 'draft-title' } }, labelChildren);
  } else {
    // 비어 있으면 저장할 때처럼 원문 제목, 그것도 없으면 "제목 없음"을 보여 준다.
    const shown = draft.title.trim() || draft.sourceTitle || MESSAGES.common.untitled;
    body = createElement('p', { className: 'draft-title', text: shown, attrs: { id: 'draft-title' } });
    label = createElement('span', { className: 'field-label' }, labelChildren);
  }

  return createElement('div', {}, [
    createElement('div', { className: 'row row--between' }, [
      label,
      // 파일은 이름만 보여 준다. 페이지에서 온 주소는 http·https일 때만 링크로 만든다.
      draft.sourceType === 'file'
        ? createElement('span', { className: 'hint', text: MESSAGES.common.fileSource(draft.fileName) })
        : toSafeHttpUrl(draft.sourceUrl)
        ? createElement('a', {
          className: 'source-link',
          text: MESSAGES.common.viewSource,
          attrs: { href: toSafeHttpUrl(draft.sourceUrl), target: '_blank', rel: 'noopener noreferrer', title: MESSAGES.common.newTabHint },
        })
        : null,
    ]),
    body,
  ]);
}

/**
 * @param {Draft} draft
 * @returns {HTMLElement}
 */
function renderNoteField(draft) {
  const textarea = createElement('textarea', {
    className: 'field',
    attrs: { id: 'draft-note', rows: 3, placeholder: M.notePlaceholder },
  });
  textarea.value = draft.note;
  textarea.addEventListener('input', () => {
    draft.note = textarea.value;
  });
  return createElement('div', {}, [
    createElement('label', { className: 'field-label', text: M.note, attrs: { for: 'draft-note' } }),
    textarea,
  ]);
}

/**
 * 저장을 마친 뒤의 화면.
 * @param {{ title: string, categoryName: string }} saved
 * @param {{ onOpenDashboard: () => void, onGoSetup: () => void }} handlers
 * @returns {HTMLElement}
 */
function renderSavedView(saved, { onOpenDashboard, onGoSetup }) {
  const open = createElement('button', { className: 'btn btn--primary', text: M.viewInDashboard, attrs: { type: 'button' } });
  const again = createElement('button', { className: 'btn', text: M.summarizeAnother, attrs: { type: 'button' } });
  open.addEventListener('click', onOpenDashboard);
  again.addEventListener('click', onGoSetup);
  return createElement('div', { className: 'empty-state saved-view', attrs: { role: 'status' } }, [
    createCatImage({ size: 96, className: 'empty-state__cat' }),
    createElement('h2', { className: 'empty-state__title', text: M.savedTitle, attrs: { tabindex: '-1' } }),
    createElement('p', { className: 'hint', text: M.savedBody(saved.title, saved.categoryName) }),
    createElement('div', { className: 'row row--center' }, [open, again]),
  ]);
}

/**
 * [저장] [버리기] 줄. 버리기는 확인을 거친다.
 * @param {Draft} draft
 * @param {{ onSave: (draft: Draft) => Promise<{ ok: boolean, message?: string }>, onDiscard: () => void }} handlers
 * @returns {HTMLElement}
 */
function renderActions(draft, { onSave, onDiscard }) {
  const status = createElement('p', { className: 'hint hint--warning', attrs: { role: 'alert' } });
  const discard = createElement('button', { className: 'btn', text: M.discard, attrs: { type: 'button' } });
  const save = createElement('button', { className: 'btn btn--primary btn--large', text: M.save, attrs: { type: 'button' } });
  const row = createElement('div', { className: 'action-row' }, [discard, save]);
  const wrapper = createElement('div', { className: 'stack stack--tight' }, [row, status]);

  discard.addEventListener('click', () => {
    const confirm = createConfirmBox({
      message: M.discardConfirm,
      confirmLabel: M.discard,
      cancelLabel: MESSAGES.common.cancel,
      onConfirm: onDiscard,
      onCancel: () => {
        confirm.element.replaceWith(row);
        discard.focus();
      },
    });
    row.replaceWith(confirm.element);
    confirm.focus();
  });

  save.addEventListener('click', async () => {
    status.textContent = '';
    save.disabled = true;
    discard.disabled = true;
    save.textContent = MESSAGES.common.saving;
    const result = await onSave(draft);
    // 성공하면 패널이 저장 완료 화면으로 바꾼다. 실패했을 때만 이 자리에서 안내한다.
    if (result.ok) return;
    save.disabled = false;
    discard.disabled = false;
    save.textContent = M.save;
    status.textContent = result.message ?? '';
  });
  return wrapper;
}

/**
 * [요약본] 탭: "다듬고 저장". 요약본이 없으면 빈 화면, 저장을 마쳤으면 저장 완료 화면을 보여 준다.
 * @param {Object} options
 * @param {Draft | null} options.draft
 * @param {{ title: string, categoryName: string } | null} options.saved 방금 저장한 항목
 * @param {{ id: string, name: string, isDefault?: boolean }[]} options.categories
 * @param {(draft: Draft) => Promise<{ ok: boolean, message?: string }>} options.onSave
 * @param {() => void} options.onDiscard
 * @param {(name: string) => Promise<import('./category-field.js').CreateCategoryResult>} options.onCreateCategory
 * @param {() => void} options.onGoSetup
 * @param {() => void} options.onOpenDashboard
 * @returns {{ element: HTMLElement, setCategories: (categories: { id: string, name: string }[]) => void }}
 */
export function renderResultTab(options) {
  const { draft, saved, categories, onGoSetup } = options;
  const noop = () => {};
  if (saved) return { element: renderSavedView(saved, options), setCategories: noop };
  if (!draft) {
    const goSetup = createElement('button', { className: 'btn btn--primary', text: M.goSetup, attrs: { type: 'button' } });
    goSetup.addEventListener('click', onGoSetup);
    return { element: createEmptyState({ title: M.emptyTitle, body: M.emptyBody, action: goSetup }), setCategories: noop };
  }

  const format = findStoredFormat(draft.format);
  let isEditing = false;
  const lengthLabel = createElement('span', { className: 'hint', text: describeLength(draft) });
  const updateLength = () => { lengthLabel.textContent = describeLength(draft); };
  let sections = renderSections(draft, isEditing, updateLength);
  let titleField = renderTitleField(draft, isEditing);

  const editButton = createElement('button', {
    className: 'btn btn--small',
    text: M.editSummary,
    attrs: { type: 'button', 'aria-pressed': 'false' },
  });
  editButton.addEventListener('click', () => {
    isEditing = !isEditing;
    editButton.textContent = isEditing ? M.doneEditing : M.editSummary;
    editButton.setAttribute('aria-pressed', String(isEditing));
    // 제목과 항목 내용을 함께 수정 모드로 바꾼다.
    const nextTitle = renderTitleField(draft, isEditing);
    titleField.replaceWith(nextTitle);
    titleField = nextTitle;
    const next = renderSections(draft, isEditing, updateLength);
    sections.replaceWith(next);
    sections = next;
    if (isEditing) nextTitle.querySelector('input')?.focus();
  });

  const categoryField = createCategoryField({ draft, categories, onCreateCategory: options.onCreateCategory });
  const element = createElement('div', { className: 'stack' }, [
    titleField,
    createElement('div', { className: 'row row--between' }, [
      createElement('div', { className: 'chip-list' }, [
        format ? createChip(format.label, format.tone) : null,
        lengthLabel,
        draft.engine === 'none' ? createChip(M.rawBadge, 'yellow') : null,
      ]),
      editButton,
    ]),
    sections,
    // 원문만 저장할 때는 키워드가 없다.
    draft.keywords.length > 0 ? createKeywordList(draft.keywords, { label: M.keywords }) : null,
    renderNoteField(draft),
    categoryField.element,
    renderActions(draft, options),
  ]);
  return { element, setCategories: categoryField.setCategories };
}
