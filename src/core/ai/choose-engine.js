/**
 * 글의 언어와 준비 상태를 보고 요약 엔진을 고른다. 순수 함수.
 * 규칙: 영어 글은 내장 AI, 한국어(와 그 밖) 글은 Gemini. 내장 AI를 못 쓰면 Gemini로 대신한다.
 */
import { BUILTIN_LANGUAGES } from '../../shared/constants.js';

/**
 * @typedef {Object} GeminiReadiness
 * @property {boolean} enabled       설정에서 켰는지
 * @property {boolean} consent       외부 전송에 동의했는지
 * @property {boolean} hasKey        API 키가 있는지
 * @property {boolean} hasPermission Chrome 접근 권한이 있는지
 */

/**
 * @typedef {Object} EngineChoice
 * @property {'builtin' | 'gemini' | 'download' | 'none'} engine
 *   download: 내장 AI 모델을 내려받아야 함 (사용자 클릭 필요)
 * @property {'language-needs-gemini' | 'builtin-unavailable' | null} reason engine이 none일 때 이유
 */

/**
 * @param {GeminiReadiness} gemini
 * @returns {boolean}
 */
export function isGeminiReady(gemini) {
  return gemini.enabled && gemini.consent && gemini.hasKey && gemini.hasPermission;
}

/**
 * @param {Object} input
 * @param {string} input.language 글의 언어 (ko | en | unknown)
 * @param {import('./builtin.js').BuiltinStatus | null} input.builtinStatus 내장 AI 상태 (내장 AI 대상 언어가 아니면 null)
 * @param {GeminiReadiness} input.gemini
 * @returns {EngineChoice}
 */
export function chooseEngine({ language, builtinStatus, gemini }) {
  const geminiReady = isGeminiReady(gemini);

  if (!BUILTIN_LANGUAGES.includes(language)) {
    return geminiReady ? { engine: 'gemini', reason: null } : { engine: 'none', reason: 'language-needs-gemini' };
  }
  if (builtinStatus === 'available') return { engine: 'builtin', reason: null };
  if (builtinStatus === 'download') return { engine: 'download', reason: null };
  return geminiReady ? { engine: 'gemini', reason: null } : { engine: 'none', reason: 'builtin-unavailable' };
}
