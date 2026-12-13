/**
 * 저장소 작업의 실패 이유. 화면은 code로 messages.js의 문구를 고른다.
 */
export const STORAGE_ERROR_CODES = Object.freeze({
  INVALID_ITEM: 'invalid-item',
  NOT_FOUND: 'not-found',
  EMPTY_NAME: 'empty-name',
  NAME_TOO_LONG: 'name-too-long',
  DUPLICATE_NAME: 'duplicate-name',
  DEFAULT_LOCKED: 'default-locked',
  FAILED: 'failed',
});

export class StorageError extends Error {
  /**
   * @param {string} code STORAGE_ERROR_CODES 중 하나
   * @param {string} [detail] 개발용 설명 (글 내용은 넣지 않는다)
   */
  constructor(code, detail = '') {
    super(detail || code);
    this.name = 'StorageError';
    this.code = code;
  }
}
