/**
 * Gemini 엔진 (Interactions API, REST).
 * 요청 모양은 aistudio.google.com/docs 기준 (2026-12-13 확인).
 * API 키는 로그, 오류 문구, 화면에 넣지 않는다.
 */
import { GEMINI } from '../../shared/constants.js';
import { logFailure, logStep, startTimer } from '../../shared/debug-log.js';
import { AiError, AI_ERROR_CODES } from './errors.js';

/** 공식 오류 코드(error.code) → MOA 오류 */
const ERROR_CODE_MAP = Object.freeze({
  authentication: AI_ERROR_CODES.GEMINI_AUTH,
  permission_denied: AI_ERROR_CODES.GEMINI_PERMISSION,
  rate_limit_exceeded: AI_ERROR_CODES.GEMINI_RATE_LIMIT,
  quota_exceeded: AI_ERROR_CODES.GEMINI_RATE_LIMIT,
});

/** 오류 본문이 없을 때 HTTP 상태로 고른다. */
const STATUS_MAP = Object.freeze({
  401: AI_ERROR_CODES.GEMINI_AUTH,
  403: AI_ERROR_CODES.GEMINI_PERMISSION,
  429: AI_ERROR_CODES.GEMINI_RATE_LIMIT,
});

/**
 * Gemini 주소에 접근할 권한이 있는지 확인한다.
 * 이 권한이 있어야 확장프로그램 화면에서 CORS 제한 없이 요청할 수 있다.
 * @returns {Promise<boolean>}
 */
export async function hasGeminiPermission() {
  try {
    return await chrome.permissions.contains({ origins: [GEMINI.ORIGIN] });
  } catch (error) {
    console.warn('[MOA] Gemini 권한 확인 실패', error?.message);
    return false;
  }
}

/**
 * Gemini 주소 접근 권한을 요청한다. Chrome이 사용자에게 묻는다.
 * 사용자 동작(클릭) 안에서 다른 await보다 먼저 불러야 한다.
 * @returns {Promise<boolean>} 허용 여부
 */
export function requestGeminiPermission() {
  return chrome.permissions.request({ origins: [GEMINI.ORIGIN] });
}

/**
 * 응답에서 모델이 쓴 글을 꺼낸다.
 * @param {unknown} body
 * @returns {string}
 */
function readOutputText(body) {
  if (!body || typeof body !== 'object') return '';
  const steps = Array.isArray(body.steps) ? body.steps : [];
  return steps
    .filter((step) => step?.type === 'model_output' && Array.isArray(step.content))
    .flatMap((step) => step.content)
    .filter((part) => part?.type === 'text' && typeof part.text === 'string')
    .map((part) => part.text)
    .join('');
}

/**
 * @param {Response} response
 * @returns {Promise<string>} 공식 오류 코드 (error.code), 없으면 빈 문자열
 */
async function readErrorCode(response) {
  try {
    const body = await response.json();
    return typeof body?.error?.code === 'string' ? body.error.code : '';
  } catch {
    // 오류 본문이 JSON이 아니면 HTTP 상태만 쓴다.
    return '';
  }
}

/**
 * 잠시 뒤 다시 보내면 될 수 있는 오류인지. 하루 한도 초과(quota_exceeded)는 기다려도 풀리지 않는다.
 * @param {number} status
 * @param {string} code
 * @returns {boolean}
 */
function isTemporaryError(status, code) {
  return GEMINI.RETRYABLE_STATUSES.includes(status) && code !== 'quota_exceeded';
}

/**
 * @param {number} status
 * @param {string} code
 * @returns {AiError}
 */
function toAiError(status, code) {
  // 다시 시도해도 실패한 일시적 오류는 "서버가 바빠요"로 안내한다.
  const mapped = isTemporaryError(status, code)
    ? AI_ERROR_CODES.GEMINI_BUSY
    : ERROR_CODE_MAP[code] ?? STATUS_MAP[status] ?? AI_ERROR_CODES.GEMINI_FAILED;
  return new AiError(mapped, `HTTP ${status} ${code}`.trim());
}

/** @param {number} ms */
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/**
 * 요청을 보낸다. 일시적 오류(503, 429 등)면 GEMINI.RETRY_DELAYS_MS 간격으로 다시 보낸다.
 * @param {string} apiKey
 * @param {object} body
 * @param {() => string} elapsed
 * @returns {Promise<Response>} 성공한 응답
 * @throws {AiError}
 */
async function postWithRetry(apiKey, body, elapsed) {
  const maxAttempts = GEMINI.RETRY_DELAYS_MS.length + 1;
  for (let attempt = 1; ; attempt += 1) {
    let response;
    try {
      response = await fetch(GEMINI.ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
          'Api-Revision': GEMINI.API_REVISION,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(GEMINI.TIMEOUT_MS),
      });
    } catch (error) {
      logFailure('Gemini 연결 실패', { 오류: error?.name, 시간: elapsed() });
      if (error?.name === 'TimeoutError') throw new AiError(AI_ERROR_CODES.TIMEOUT);
      throw new AiError(AI_ERROR_CODES.NETWORK, error?.name);
    }
    if (response.ok) return response;

    const code = await readErrorCode(response);
    const canRetry = isTemporaryError(response.status, code) && attempt < maxAttempts;
    logFailure(canRetry ? 'Gemini 일시적 오류 · 잠시 뒤 다시 시도' : 'Gemini 오류 응답', {
      상태: response.status,
      코드: code || '없음',
      시도: `${attempt}/${maxAttempts}`,
      시간: elapsed(),
    });
    if (!canRetry) throw toAiError(response.status, code);
    await wait(GEMINI.RETRY_DELAYS_MS[attempt - 1]);
  }
}

/**
 * @param {string} apiKey
 * @param {number} chunkLength
 * @returns {import('./builtin.js').AiEngine}
 */
export function createGeminiEngine(apiKey, chunkLength) {
  return {
    id: 'gemini',
    chunkLength,
    async generate({ system, prompt, schema }) {
      const body = {
        model: GEMINI.MODEL,
        system_instruction: system,
        input: prompt,
        // 요약할 글을 Google 서버에 남기지 않도록 저장을 끈다.
        store: false,
      };
      if (schema) {
        body.response_format = { type: 'text', mime_type: 'application/json', schema };
      }

      const elapsed = startTimer();
      const response = await postWithRetry(apiKey, body, elapsed);

      let data;
      try {
        data = await response.json();
      } catch {
        logFailure('Gemini 응답이 JSON이 아님', { 상태: response.status, 시간: elapsed() });
        throw new AiError(AI_ERROR_CODES.INVALID_OUTPUT, 'response not json');
      }
      if (data?.status && data.status !== 'completed') {
        logFailure('Gemini가 요약을 끝내지 못함', { 상태: data.status, 시간: elapsed() });
        throw new AiError(AI_ERROR_CODES.GEMINI_FAILED, `status ${data.status}`);
      }
      const text = readOutputText(data);
      logStep('✓ Gemini 응답 받음', {
        모델: GEMINI.MODEL,
        상태: response.status,
        응답길이: `${text.length}자`,
        구조화출력: Boolean(schema),
        시간: elapsed(),
      });
      return text;
    },
  };
}
