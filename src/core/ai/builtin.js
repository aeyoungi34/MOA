/**
 * Chrome 내장 AI (Prompt API, 전역 LanguageModel) 엔진.
 * 사이드 패널(확장프로그램 페이지)에서만 부른다. 공식 문서상 Web Worker에서는 쓸 수 없다.
 * API 이름과 옵션은 developer.chrome.com/docs/ai/prompt-api 기준 (2026-12-13 확인).
 */
import { logFailure, logStep, startTimer } from '../../shared/debug-log.js';
import { AiError, AI_ERROR_CODES } from './errors.js';

/**
 * 공식 문서는 availability()가 돌려주는 값을 모두 적어 두지 않았다.
 * 'available'과 'unavailable'만 확실히 다루고, 나머지(내려받기 필요·내려받는 중)는 'download'로 묶는다.
 * @typedef {'available' | 'download' | 'unavailable'} BuiltinStatus
 */

/**
 * @param {string} language
 */
function buildLanguageOptions(language) {
  // expectedInputs의 첫 언어는 시스템 지시문 언어다. 지시문은 영어로 쓴다.
  return {
    expectedInputs: [{ type: 'text', languages: ['en', language] }],
    expectedOutputs: [{ type: 'text', languages: [language] }],
  };
}

/** @returns {boolean} */
function hasPromptApi() {
  return typeof globalThis.LanguageModel?.availability === 'function';
}

/**
 * @param {string} language 요약할 글과 결과의 언어
 * @returns {Promise<BuiltinStatus>}
 */
export async function checkBuiltinStatus(language) {
  if (!hasPromptApi()) {
    logStep('내장 AI 확인: 이 Chrome에는 LanguageModel이 없음');
    return 'unavailable';
  }
  try {
    const status = await globalThis.LanguageModel.availability(buildLanguageOptions(language));
    // 문서에 모든 값이 나와 있지 않으므로 받은 값을 그대로 남겨 둔다.
    logStep(`내장 AI 확인: availability() = "${status}"`, { 언어: language });
    if (status === 'available') return 'available';
    if (status === 'unavailable') return 'unavailable';
    return 'download';
  } catch (error) {
    logFailure('내장 AI 확인 실패', { 오류: error?.name, 언어: language });
    return 'unavailable';
  }
}

/**
 * @param {string} language
 * @param {string} systemPrompt
 * @param {(ratio: number) => void} [onDownloadProgress] 0~1
 */
async function createSession(language, systemPrompt, onDownloadProgress) {
  try {
    return await globalThis.LanguageModel.create({
      ...buildLanguageOptions(language),
      initialPrompts: [{ role: 'system', content: systemPrompt }],
      monitor(monitor) {
        monitor.addEventListener('downloadprogress', (event) => {
          onDownloadProgress?.(Number(event.loaded) || 0);
        });
      },
    });
  } catch (error) {
    logFailure('내장 AI 세션 만들기 실패', { 오류: error?.name });
    throw new AiError(AI_ERROR_CODES.BUILTIN_FAILED, error?.name);
  }
}

/**
 * 모델을 내려받는다. 공식 문서상 내려받기는 사용자 동작(클릭)이 있어야 시작되므로,
 * 버튼 클릭 처리에서 다른 await보다 먼저 불러야 한다.
 * @param {string} language
 * @param {(ratio: number) => void} onProgress
 * @returns {Promise<void>}
 */
export async function downloadBuiltinModel(language, onProgress) {
  if (!hasPromptApi()) throw new AiError(AI_ERROR_CODES.BUILTIN_UNAVAILABLE);
  const session = await createSession(language, 'You are a helpful assistant.', onProgress);
  session.destroy();
}

/**
 * @typedef {Object} GenerateRequest
 * @property {string} system
 * @property {string} prompt
 * @property {object} [schema] JSON 스키마. 있으면 구조화 출력으로 받는다.
 */

/**
 * @typedef {Object} AiEngine
 * @property {'builtin' | 'gemini'} id
 * @property {number} chunkLength
 * @property {(request: GenerateRequest) => Promise<string>} generate
 */

/**
 * 요청마다 세션을 새로 만들고 끝나면 정리한다. (앞 요청의 내용이 다음 요약에 섞이지 않도록)
 * @param {string} language
 * @param {number} chunkLength
 * @returns {AiEngine}
 */
export function createBuiltinEngine(language, chunkLength) {
  return {
    id: 'builtin',
    chunkLength,
    async generate({ system, prompt, schema }) {
      const elapsed = startTimer();
      const session = await createSession(language, system);
      try {
        const options = schema ? { responseConstraint: schema } : undefined;
        const text = await session.prompt(prompt, options);
        logStep('✓ 내장 AI 응답 받음', { 응답길이: `${String(text).length}자`, 구조화출력: Boolean(schema), 시간: elapsed() });
        return text;
      } catch (error) {
        logFailure('내장 AI 요약 실패', { 오류: error?.name, 시간: elapsed() });
        throw new AiError(AI_ERROR_CODES.BUILTIN_FAILED, error?.name);
      } finally {
        session.destroy();
      }
    },
  };
}
