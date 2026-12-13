/**
 * 사이드 패널의 저장 동작: 요약본 저장, 카테고리 불러오기·만들기.
 * 저장소 오류를 사용자 문구로 바꾸고, 콘솔에는 글 내용 없이 결과만 남긴다.
 */
import { MESSAGES } from '../shared/messages.js';
import { listCategories, createCategory } from '../core/storage/categories.js';
import { saveNewItem } from '../core/storage/items.js';
import { logFailure, logStep } from '../shared/debug-log.js';

/**
 * @param {unknown} error
 * @returns {string}
 */
function toUserMessage(error) {
  return MESSAGES.storageErrors[error?.code] ?? MESSAGES.storageErrors.failed;
}

/** @returns {Promise<import('../core/storage/item-model.js').Category[] | null>} 실패하면 null */
export async function loadCategoryList() {
  try {
    return await listCategories();
  } catch (error) {
    logFailure('카테고리 불러오기 실패', { 오류코드: error?.code ?? error?.name });
    return null;
  }
}

/**
 * @param {import('./views/result-tab.js').Draft} draft
 * @returns {Promise<{ ok: true, item: import('../core/storage/item-model.js').Item } | { ok: false, message: string }>}
 */
export async function saveDraft(draft) {
  try {
    const item = await saveNewItem(draft);
    logStep('✓ 요약본 저장 완료', { 형식: item.format, 항목수: item.sections.length, 원문링크: Boolean(item.sourceUrl) });
    return { ok: true, item };
  } catch (error) {
    logFailure('요약본 저장 실패', { 오류코드: error?.code ?? error?.name });
    return { ok: false, message: toUserMessage(error) };
  }
}

/**
 * @param {string} name
 * @returns {Promise<import('./views/category-field.js').CreateCategoryResult>}
 */
export async function addCategory(name) {
  try {
    const category = await createCategory(name);
    logStep('✓ 카테고리 만듦');
    return { ok: true, category };
  } catch (error) {
    logFailure('카테고리 만들기 실패', { 오류코드: error?.code ?? error?.name });
    return { ok: false, message: toUserMessage(error) };
  }
}
