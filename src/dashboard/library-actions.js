/**
 * 대시보드 저장소 탭의 저장 동작. 저장소 오류를 사용자 문구로 바꾸고, 콘솔에는 결과만 남긴다.
 */
import { MESSAGES } from '../shared/messages.js';
import { deleteItem, listItems, updateItem } from '../core/storage/items.js';
import { countItemsInCategory, createCategory, deleteCategory, listCategories, renameCategory } from '../core/storage/categories.js';
import { listSummaryEvents } from '../core/storage/events.js';
import { logFailure, logStep } from '../shared/debug-log.js';

/**
 * @template T
 * @typedef {{ ok: true, value: T } | { ok: false, code: string, message: string }} ActionResult
 */

/**
 * 저장소 작업을 실행하고 결과를 ActionResult로 감싼다.
 * @template T
 * @param {string} label 콘솔에 남길 작업 이름
 * @param {() => Promise<T>} work
 * @returns {Promise<ActionResult<T>>}
 */
async function attempt(label, work) {
  try {
    const value = await work();
    logStep(`✓ ${label}`);
    return { ok: true, value };
  } catch (error) {
    const code = error?.code ?? 'failed';
    logFailure(`${label} 실패`, { 오류코드: code });
    return { ok: false, code, message: MESSAGES.storageErrors[code] ?? MESSAGES.storageErrors.failed };
  }
}

export const libraryActions = Object.freeze({
  /** @returns {Promise<ActionResult<{ items: import('../core/storage/item-model.js').Item[], categories: import('../core/storage/item-model.js').Category[], skipped: number }>>} */
  load: () => attempt('저장한 요약 불러오기', async () => {
    const categories = await listCategories();
    const { items, skipped } = await listItems();
    return { items, categories, skipped };
  }),
  /**
   * @param {string} id
   * @param {import('../core/storage/item-model.js').ItemChanges} changes
   */
  updateItem: (id, changes) => attempt('요약 수정', () => updateItem(id, changes)),
  /** @param {string} id */
  deleteItem: (id) => attempt('요약 삭제', () => deleteItem(id)),
  /** @param {string} name */
  createCategory: (name) => attempt('카테고리 만들기', () => createCategory(name)),
  /** @param {string} id @param {string} name */
  renameCategory: (id, name) => attempt('카테고리 이름 바꾸기', () => renameCategory(id, name)),
  /** @param {string} id */
  deleteCategory: (id) => attempt('카테고리 삭제', () => deleteCategory(id)),
  /** 통계의 요약 실행 기록 (보관 기간 안의 것만) */
  loadSummaryEvents: () => attempt('요약 실행 기록 불러오기', listSummaryEvents),
  /** @param {string} id */
  countItems: (id) => attempt('카테고리 항목 수 세기', () => countItemsInCategory(id)),
});
