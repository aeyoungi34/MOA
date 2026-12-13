/**
 * 카테고리 저장소. "미분류"는 이름을 바꾸거나 지울 수 없다. (prd.md F-601~F-603)
 */
import { DATABASE, DEFAULT_CATEGORY_ID } from '../../shared/constants.js';
import { MESSAGES } from '../../shared/messages.js';
import { requestResult, runTransaction } from './db.js';
import { notifyDataChanged } from './change-signal.js';
import { STORAGE_ERROR_CODES, StorageError } from './errors.js';
import { checkCategoryName, readStoredCategory, readStoredItem, sortCategories } from './item-model.js';

const { ITEMS, CATEGORIES } = DATABASE.STORES;

/**
 * @param {IDBTransaction} tx
 * @returns {Promise<import('./item-model.js').Category[]>}
 */
async function readCategories(tx) {
  const raw = await requestResult(tx.objectStore(CATEGORIES).getAll());
  return raw.map(readStoredCategory).filter(Boolean);
}

/**
 * @param {IDBTransaction} tx
 * @param {string} id
 * @returns {Promise<import('./item-model.js').Category>}
 */
async function readCategoryOrThrow(tx, id) {
  const category = readStoredCategory(await requestResult(tx.objectStore(CATEGORIES).get(id)));
  if (!category) throw new StorageError(STORAGE_ERROR_CODES.NOT_FOUND, '카테고리 없음');
  if (category.isDefault) throw new StorageError(STORAGE_ERROR_CODES.DEFAULT_LOCKED, '미분류는 바꿀 수 없음');
  return category;
}

/**
 * 모든 카테고리. "미분류"가 어떤 이유로 없으면 다시 만든다.
 * @returns {Promise<import('./item-model.js').Category[]>}
 */
export async function listCategories() {
  return runTransaction([CATEGORIES], 'readwrite', async (tx) => {
    const categories = await readCategories(tx);
    if (!categories.some((category) => category.isDefault)) {
      const restored = { id: DEFAULT_CATEGORY_ID, name: MESSAGES.common.defaultCategory, isDefault: true, createdAt: new Date().toISOString() };
      await requestResult(tx.objectStore(CATEGORIES).put(restored));
      categories.push(restored);
    }
    return sortCategories(categories);
  });
}

/**
 * @param {string} name
 * @returns {Promise<import('./item-model.js').Category>}
 */
export async function createCategory(name) {
  const created = await runTransaction([CATEGORIES], 'readwrite', async (tx) => {
    const check = checkCategoryName(name, await readCategories(tx));
    if (!check.ok) throw new StorageError(check.code);
    const category = { id: crypto.randomUUID(), name: check.name, isDefault: false, createdAt: new Date().toISOString() };
    await requestResult(tx.objectStore(CATEGORIES).add(category));
    return category;
  });
  await notifyDataChanged();
  return created;
}

/**
 * @param {string} id
 * @param {string} name
 * @returns {Promise<void>}
 */
export async function renameCategory(id, name) {
  await runTransaction([CATEGORIES], 'readwrite', async (tx) => {
    const category = await readCategoryOrThrow(tx, id);
    const check = checkCategoryName(name, await readCategories(tx), id);
    if (!check.ok) throw new StorageError(check.code);
    await requestResult(tx.objectStore(CATEGORIES).put({ ...category, name: check.name }));
  });
  await notifyDataChanged();
}

/**
 * 카테고리를 지우고, 안의 항목은 "미분류"로 옮긴다. 둘 다 되거나 둘 다 안 되게 한 트랜잭션으로 한다.
 * @param {string} id
 * @returns {Promise<number>} 옮긴 항목 수
 */
export async function deleteCategory(id) {
  const moved = await runTransaction([ITEMS, CATEGORIES], 'readwrite', async (tx) => {
    await readCategoryOrThrow(tx, id);
    const itemStore = tx.objectStore(ITEMS);
    const raws = await requestResult(itemStore.index(DATABASE.INDEXES.ITEMS_BY_CATEGORY).getAll(id));
    const now = new Date().toISOString();
    for (const raw of raws) {
      await requestResult(itemStore.put({ ...raw, categoryId: DEFAULT_CATEGORY_ID, updatedAt: now }));
    }
    await requestResult(tx.objectStore(CATEGORIES).delete(id));
    return raws.length;
  });
  await notifyDataChanged();
  return moved;
}

/**
 * 삭제 확인 문구에 쓸 항목 수.
 * @param {string} id
 * @returns {Promise<number>}
 */
export async function countItemsInCategory(id) {
  return runTransaction([ITEMS], 'readonly', async (tx) => {
    const raws = await requestResult(tx.objectStore(ITEMS).index(DATABASE.INDEXES.ITEMS_BY_CATEGORY).getAll(id));
    return raws.map(readStoredItem).filter(Boolean).length;
  });
}
