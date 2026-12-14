/**
 * 저장소 탭에서 사용자가 하는 일(수정, 삭제, 카테고리 관리)의 진행 상태와 처리.
 * 화면은 이 상태를 그대로 그리고, 바뀔 때마다 다시 그린다. 다시 그린 뒤 포커스를 둘 곳도 여기서 정한다.
 */
import { ALL_CATEGORIES_ID } from '../shared/constants.js';
import { MESSAGES } from '../shared/messages.js';
import { libraryActions } from './library-actions.js';
import { buildExportFile } from '../core/export/export-file.js';
import { downloadFile } from './download.js';
import { logFailure, logStep } from '../shared/debug-log.js';

const M = MESSAGES.dashboard.library;

/**
 * @typedef {Object} EditState
 * @property {string} id
 * @property {string} title
 * @property {string[]} sectionTexts
 * @property {string} note
 * @property {string} categoryId
 * @property {boolean} busy
 * @property {string} error
 */

/**
 * @typedef {Object} CategoryFormState
 * @property {'new' | 'rename'} mode
 * @property {string} [id]  이름을 바꾸는 카테고리
 * @property {string} value
 * @property {boolean} busy
 * @property {string} error
 */

/**
 * @typedef {Object} LibraryUiState
 * @property {string} categoryId       고른 카테고리 (ALL_CATEGORIES_ID면 전체)
 * @property {EditState | null} editing
 * @property {{ id: string, busy: boolean, error: string } | null} deleting
 * @property {CategoryFormState | null} categoryForm
 * @property {boolean} managing        카테고리 관리 모드
 * @property {{ id: string, name: string, count: number, busy: boolean, error: string } | null} deletingCategory
 * @property {string} notice           방금 한 일의 결과 안내
 */

/**
 * @param {Object} options
 * @param {() => { items: import('../core/storage/item-model.js').Item[], categories: import('../core/storage/item-model.js').Category[] }} options.getData
 * @param {() => Promise<void>} options.reload  저장소를 다시 읽는다 (그리지는 않는다)
 * @param {(focusSelector?: string) => void} options.render 다시 그리고, 주면 그 요소에 포커스를 둔다
 */
export function createLibraryController({ getData, reload, render }) {
  /** @type {LibraryUiState} */
  const ui = {
    categoryId: ALL_CATEGORIES_ID,
    editing: null,
    deleting: null,
    categoryForm: null,
    managing: false,
    deletingCategory: null,
    notice: '',
  };

  // 옮기는 중에 다른 카테고리를 또 눌러도 한 번만 처리한다.
  let moving = false;
  const findItem = (id) => getData().items.find((item) => item.id === id);
  const findCategory = (id) => getData().categories.find((category) => category.id === id);
  // 수정·삭제는 카드의 케밥 메뉴(⋮)에서 시작하므로, 끝나면 그 버튼으로 포커스를 돌려준다.
  const itemButton = (id) => `[data-action="menu"][data-id="${id}"]`;

  /** 지워진 항목·카테고리를 가리키는 진행 상태를 정리한다. (다른 화면에서 지웠을 때) */
  function dropStaleState() {
    if (ui.editing && !findItem(ui.editing.id)) ui.editing = null;
    if (ui.deleting && !findItem(ui.deleting.id)) ui.deleting = null;
    if (ui.deletingCategory && !findCategory(ui.deletingCategory.id)) ui.deletingCategory = null;
    if (ui.categoryId !== ALL_CATEGORIES_ID && !findCategory(ui.categoryId)) ui.categoryId = ALL_CATEGORIES_ID;
  }

  const handlers = {
    /** @param {string} categoryId */
    selectCategory(categoryId) {
      ui.categoryId = categoryId;
      render(`[data-action="select-category"][data-id="${categoryId}"]`);
    },

    // ── 요약 수정 ──
    /** @param {string} id */
    startEdit(id) {
      const item = findItem(id);
      if (!item) return;
      ui.deleting = null;
      ui.notice = '';
      ui.editing = {
        id,
        title: item.title,
        sectionTexts: item.sections.map((section) => section.text),
        note: item.note,
        categoryId: item.categoryId,
        busy: false,
        error: '',
      };
      render(`#edit-title-${id}`);
    },
    cancelEdit() {
      const id = ui.editing?.id;
      ui.editing = null;
      render(id ? itemButton(id) : undefined);
    },
    async saveEdit() {
      const editing = ui.editing;
      if (!editing || editing.busy) return;
      editing.busy = true;
      editing.error = '';
      render();
      const result = await libraryActions.updateItem(editing.id, {
        title: editing.title,
        sectionTexts: editing.sectionTexts,
        note: editing.note,
        categoryId: editing.categoryId,
      });
      if (!result.ok) {
        editing.busy = false;
        editing.error = result.message;
        if (result.code === 'not-found') {
          ui.editing = null;
          ui.notice = result.message;
        }
        await reload();
        render(ui.editing ? `#edit-title-${editing.id}` : '.library__notice');
        return;
      }
      ui.editing = null;
      ui.notice = M.updated;
      await reload();
      render(itemButton(editing.id));
    },

    // ── 카테고리 옮기기 (케밥 메뉴의 [이동하기]) ──
    /**
     * @param {string} id
     * @param {string} categoryId
     */
    async moveItem(id, categoryId) {
      const item = findItem(id);
      const category = findCategory(categoryId);
      if (!item || !category || moving) return;
      if (item.categoryId === categoryId) {
        render(itemButton(id));
        return;
      }
      moving = true;
      ui.editing = null;
      ui.deleting = null;
      const result = await libraryActions.updateItem(id, { categoryId });
      moving = false;
      ui.notice = result.ok ? M.moved(item.title, category.name) : result.message;
      await reload();
      // 고른 카테고리만 보고 있으면 옮긴 글이 목록에서 빠지므로, 안내 문구로 포커스를 옮긴다.
      const stillShown = ui.categoryId === ALL_CATEGORIES_ID || ui.categoryId === categoryId;
      render(result.ok && stillShown ? itemButton(id) : '.library__notice');
    },

    // ── 내보내기 (케밥 메뉴의 [내보내기]) ──
    /**
     * @param {string} id
     * @param {string} formatId EXPORT_FORMATS 중 하나
     */
    exportItem(id, formatId) {
      const item = findItem(id);
      if (!item) return;
      const result = buildExportFile(item, formatId, {
        categoryName: findCategory(item.categoryId)?.name ?? '',
        now: new Date(),
      });
      if (!result.ok) {
        logFailure('내보내기 파일 만들기 실패', { 형식: formatId, 오류코드: result.code });
        ui.notice = M.exportFailed;
        render(itemButton(id));
        return;
      }
      try {
        downloadFile(result.value);
      } catch (error) {
        logFailure('내려받기 실패', { 형식: formatId, 오류: error?.name });
        ui.notice = M.exportFailed;
        render(itemButton(id));
        return;
      }
      logStep('✓ 내보내기', { 형식: formatId });
      ui.notice = M.exported(item.title, M.exportFormats[formatId]);
      render(itemButton(id));
    },

    // ── 요약 삭제 ──
    /** @param {string} id */
    startDelete(id) {
      ui.editing = null;
      ui.notice = '';
      ui.deleting = { id, busy: false, error: '' };
      render('.item-card .confirm-box button:last-child');
    },
    cancelDelete() {
      const id = ui.deleting?.id;
      ui.deleting = null;
      render(id ? itemButton(id) : undefined);
    },
    async confirmDelete() {
      const deleting = ui.deleting;
      if (!deleting || deleting.busy) return;
      const title = findItem(deleting.id)?.title ?? '';
      deleting.busy = true;
      render();
      const result = await libraryActions.deleteItem(deleting.id);
      ui.deleting = null;
      ui.notice = result.ok || result.code === 'not-found' ? M.deleted(title) : result.message;
      await reload();
      render('.library__notice');
    },

    // ── 카테고리 ──
    startNewCategory() {
      ui.deletingCategory = null;
      ui.notice = '';
      ui.categoryForm = { mode: 'new', value: '', busy: false, error: '' };
      render('#category-name-input');
    },
    /** @param {string} id */
    startRename(id) {
      const category = findCategory(id);
      if (!category || category.isDefault) return;
      ui.deletingCategory = null;
      ui.notice = '';
      ui.categoryForm = { mode: 'rename', id, value: category.name, busy: false, error: '' };
      render('#category-name-input');
    },
    cancelCategoryForm() {
      const form = ui.categoryForm;
      ui.categoryForm = null;
      render(form?.mode === 'rename' ? `[data-action="rename-category"][data-id="${form.id}"]` : '[data-action="new-category"]');
    },
    /** @param {string} value */
    async submitCategoryForm(value) {
      const form = ui.categoryForm;
      if (!form || form.busy) return;
      form.value = value;
      form.busy = true;
      form.error = '';
      render();
      const result = form.mode === 'new'
        ? await libraryActions.createCategory(value)
        : await libraryActions.renameCategory(form.id, value);
      form.busy = false;
      if (!result.ok) {
        form.error = result.message;
        render('#category-name-input');
        return;
      }
      ui.categoryForm = null;
      ui.notice = form.mode === 'new' ? M.categoryCreated(result.value.name) : M.categoryRenamed(value.trim());
      await reload();
      render('.library__notice');
    },
    toggleManage() {
      ui.managing = !ui.managing;
      ui.categoryForm = null;
      ui.deletingCategory = null;
      render('[data-action="toggle-manage"]');
    },
    /** @param {string} id */
    async startDeleteCategory(id) {
      const category = findCategory(id);
      if (!category || category.isDefault) return;
      ui.categoryForm = null;
      ui.notice = '';
      // 삭제 전에 옮겨질 개수를 알린다. (prd.md F-603)
      const counted = await libraryActions.countItems(id);
      ui.deletingCategory = {
        id,
        name: category.name,
        count: counted.ok ? counted.value : 0,
        busy: false,
        error: counted.ok ? '' : counted.message,
      };
      render('.library__sidebar .confirm-box button:last-child');
    },
    cancelDeleteCategory() {
      const id = ui.deletingCategory?.id;
      ui.deletingCategory = null;
      render(id ? `[data-action="delete-category"][data-id="${id}"]` : undefined);
    },
    async confirmDeleteCategory() {
      const target = ui.deletingCategory;
      if (!target || target.busy) return;
      target.busy = true;
      render();
      const result = await libraryActions.deleteCategory(target.id);
      ui.deletingCategory = null;
      ui.notice = result.ok ? M.categoryDeleted(target.name, result.value) : result.message;
      await reload();
      render('.library__notice');
    },
  };

  return { ui, handlers, dropStaleState };
}
