/**
 * IndexedDB 구조 변경 단계. 배열의 n번째 함수가 버전 n+1로 올린다.
 * 구조를 바꿀 때는 기존 함수를 고치지 말고 새 함수를 뒤에 붙인다. (이미 설치한 사용자의 데이터를 지키기 위해)
 */
import { DATABASE, DEFAULT_CATEGORY_ID } from '../../shared/constants.js';
import { MESSAGES } from '../../shared/messages.js';

/** @type {Array<(db: IDBDatabase, tx: IDBTransaction) => void>} */
const MIGRATIONS = [
  // 1: 요약 항목과 카테고리. 기본 카테고리 "미분류"를 만든다.
  (db, tx) => {
    const items = db.createObjectStore(DATABASE.STORES.ITEMS, { keyPath: 'id' });
    items.createIndex(DATABASE.INDEXES.ITEMS_BY_CATEGORY, 'categoryId');
    db.createObjectStore(DATABASE.STORES.CATEGORIES, { keyPath: 'id' });
    tx.objectStore(DATABASE.STORES.CATEGORIES).put({
      id: DEFAULT_CATEGORY_ID,
      name: MESSAGES.common.defaultCategory,
      isDefault: true,
      createdAt: new Date().toISOString(),
    });
  },
  // 2: 요약 실행 기록 (통계의 요약 횟수). 시각 순으로 찾고 오래된 것을 지우려고 시각 색인을 둔다.
  (db) => {
    const events = db.createObjectStore(DATABASE.STORES.SUMMARY_EVENTS, { keyPath: 'id', autoIncrement: true });
    events.createIndex(DATABASE.INDEXES.EVENTS_BY_TIME, 'at');
  },
];

/** 저장소 스키마 버전 */
export const DATABASE_VERSION = MIGRATIONS.length;

/**
 * @param {IDBDatabase} db
 * @param {IDBTransaction} tx 버전 변경 트랜잭션
 * @param {number} oldVersion 처음 만들면 0
 */
export function applyMigrations(db, tx, oldVersion) {
  for (let version = oldVersion; version < MIGRATIONS.length; version += 1) {
    MIGRATIONS[version](db, tx);
  }
}
