/**
 * IndexedDB 연결과 트랜잭션 도우미. 사이드 패널과 대시보드는 같은 확장프로그램 주소라 같은 저장소를 쓴다.
 * 저장소 접근은 core/storage/에서만 한다.
 */
import { DATABASE } from '../../shared/constants.js';
import { applyMigrations, DATABASE_VERSION } from './migrations.js';
import { STORAGE_ERROR_CODES, StorageError } from './errors.js';

/** @type {Promise<IDBDatabase> | null} */
let databasePromise = null;

/** @returns {Promise<IDBDatabase>} */
export function openDatabase() {
  if (databasePromise) return databasePromise;
  databasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE.NAME, DATABASE_VERSION);
    request.onupgradeneeded = (event) => applyMigrations(request.result, request.transaction, event.oldVersion);
    request.onsuccess = () => {
      const db = request.result;
      // 다른 화면이 새 버전으로 올리려 하면 연결을 닫아 막지 않는다. 다음 작업 때 다시 연다.
      db.onversionchange = () => {
        db.close();
        databasePromise = null;
      };
      resolve(db);
    };
    request.onerror = () => reject(new StorageError(STORAGE_ERROR_CODES.FAILED, `저장소 열기 실패: ${request.error?.name}`));
    request.onblocked = () => reject(new StorageError(STORAGE_ERROR_CODES.FAILED, '저장소 열기 막힘: 다른 MOA 화면을 닫아 주세요'));
  });
  databasePromise.catch(() => { databasePromise = null; });
  return databasePromise;
}

/**
 * IDBRequest를 Promise로 바꾼다.
 * @template T
 * @param {IDBRequest<T>} request
 * @returns {Promise<T>}
 */
export function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * 트랜잭션 하나로 작업하고, 모두 기록된 뒤(complete) 결과를 돌려준다.
 * work 안에서는 IndexedDB 요청만 await해야 한다. 다른 것을 기다리면 트랜잭션이 먼저 끝나 버린다.
 * work가 오류를 던지면 트랜잭션을 되돌리고 그 오류를 그대로 돌려준다.
 * @template T
 * @param {string[]} storeNames
 * @param {IDBTransactionMode} mode
 * @param {(tx: IDBTransaction) => Promise<T>} work
 * @returns {Promise<T>}
 */
export async function runTransaction(storeNames, mode, work) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeNames, mode);
    let result;
    let workError = null;
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(workError ?? new StorageError(STORAGE_ERROR_CODES.FAILED, `저장 취소됨: ${tx.error?.name}`));
    work(tx).then(
      (value) => { result = value; },
      (error) => {
        workError = error instanceof StorageError ? error : new StorageError(STORAGE_ERROR_CODES.FAILED, error?.name);
        try {
          tx.abort();
        } catch {
          // 이미 끝난 트랜잭션은 되돌릴 수 없다. onabort가 오지 않으므로 여기서 알린다.
          reject(workError);
        }
      },
    );
  });
}
