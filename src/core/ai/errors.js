/**
 * AI 요약 중 생기는 오류. 화면은 code를 보고 사용자 문구를 고른다. (messages.js)
 */
export const AI_ERROR_CODES = Object.freeze({
  BUILTIN_UNAVAILABLE: 'builtin-unavailable',
  BUILTIN_FAILED: 'builtin-failed',
  INVALID_OUTPUT: 'invalid-output',
  GEMINI_NOT_READY: 'gemini-not-ready',
  GEMINI_AUTH: 'gemini-auth',
  GEMINI_PERMISSION: 'gemini-permission',
  GEMINI_RATE_LIMIT: 'gemini-rate-limit',
  GEMINI_BUSY: 'gemini-busy',
  GEMINI_FAILED: 'gemini-failed',
  NETWORK: 'network',
  TIMEOUT: 'timeout',
});

export class AiError extends Error {
  /**
   * @param {string} code AI_ERROR_CODES 중 하나
   * @param {string} [detail] 개발용 설명. 사용자 글이나 API 키를 넣지 않는다.
   */
  constructor(code, detail = '') {
    super(detail || code);
    this.name = 'AiError';
    this.code = code;
  }
}
