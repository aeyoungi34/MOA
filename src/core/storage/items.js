/**
 * 저장한 요약 항목. 저장 버튼을 눌렀을 때만 부른다. (자동 저장 없음, prd.md F-405)
 */
import { DATABASE } from '../../shared/constants.js';
import { MESSAGES } from '../../shared/messages.js';
import { requestResult, runTransaction } from './db.js';
import { notifyDataChanged } from './change-signal.js';
import { STORAGE_ERROR_CODES, StorageError } from './errors.js';
import { applyItemChanges, buildNewItem, readStoredCategory, readStoredItem } from './item-model.js';

const { ITEMS, CATEGORIES } = DATABASE.STORES;

/**
 * @param {IDBTransaction} tx
 * @returns {Promise<string[]>}
 */
async function readCategoryIds(tx) {
  const raw = await requestResult(tx.objectStore(CATEGORIES).getAll());
  return raw.map(readStoredCategory).filter(Boolean).map((category) => category.id);
}

/**
 * 요약본을 새 항목으로 저장한다. 고른 카테고리가 그새 지워졌으면 "미분류"에 넣는다.
 * @param {Object} draft 사이드 패널의 요약본
 * @returns {Promise<import('./item-model.js').Item>}
 */
export async function saveNewItem(draft) {
  const item = await runTransaction([ITEMS, CATEGORIES], 'readwrite', async (tx) => {
    const built = buildNewItem(draft, {
      id: crypto.randomUUID(),
      now: new Date().toISOString(),
      untitled: MESSAGES.common.untitled,
      categoryIds: await readCategoryIds(tx),
    });
    if (!built.ok) throw new StorageError(built.code, '요약본 모양이 맞지 않음');
    await requestResult(tx.objectStore(ITEMS).add(built.item));
    return built.item;
  });
  await notifyDataChanged();
  return item;
}

/**
 * 모든 항목. 모양이 맞지 않는 항목은 건너뛴다.
 * @returns {Promise<{ items: import('./item-model.js').Item[], skipped: number }>}
 */
export async function listItems() {
  return runTransaction([ITEMS], 'readonly', async (tx) => {
    const raws = await requestResult(tx.objectStore(ITEMS).getAll());
    const items = raws.map(readStoredItem).filter(Boolean);
    return { items, skipped: raws.length - items.length };
  });
}

/**
 * @param {string} id
 * @param {import('./item-model.js').ItemChanges} changes
 * @returns {Promise<import('./item-model.js').Item>}
 */
export async function updateItem(id, changes) {
  const updated = await runTransaction([ITEMS, CATEGORIES], 'readwrite', async (tx) => {
    const store = tx.objectStore(ITEMS);
    const item = readStoredItem(await requestResult(store.get(id)));
    if (!item) throw new StorageError(STORAGE_ERROR_CODES.NOT_FOUND, '항목 없음');
    const next = applyItemChanges(item, changes, {
      now: new Date().toISOString(),
      untitled: MESSAGES.common.untitled,
      categoryIds: await readCategoryIds(tx),
    });
    await requestResult(store.put(next));
    return next;
  });
  await notifyDataChanged();
  return updated;
}

/**
 * @param {string} id
 * @returns {Promise<void>}
 */
export async function deleteItem(id) {
  await runTransaction([ITEMS], 'readwrite', async (tx) => {
    const store = tx.objectStore(ITEMS);
    if (!(await requestResult(store.get(id)))) throw new StorageError(STORAGE_ERROR_CODES.NOT_FOUND, '항목 없음');
    await requestResult(store.delete(id));
  });
  await notifyDataChanged();
}
