/**
 * 요약 과정을 콘솔에 남긴다. (사이드 패널에서 마우스 오른쪽 → 검사 → Console)
 *
 * - logStep: 항상 남긴다. 길이, 언어, 엔진, 시간 같은 정보만 넣고 글 내용은 넣지 않는다.
 * - logPreview: 개발 모드에서만 글·요약의 앞부분(LOG_PREVIEW_LENGTH자)을 남긴다. (AGENTS.md 3.6 예외)
 * - API 키는 어떤 경우에도 넘기지 않는다.
 */
import { LOG_PREVIEW_LENGTH } from './constants.js';

const PREFIX = '[MOA]';

/**
 * 폴더에서 직접 불러온(압축해제) 확장프로그램이면 개발 모드로 본다.
 * 웹 스토어로 설치하면 Chrome이 manifest에 update_url을 넣어 주므로, 그것이 없으면 개발 중이다.
 * (널리 쓰이는 판별법이며 공식 문서로 보장된 동작은 아니다)
 * @returns {boolean}
 */
function detectDevMode() {
  try {
    const manifest = globalThis.chrome?.runtime?.getManifest?.();
    return Boolean(manifest) && !('update_url' in manifest);
  } catch {
    return false;
  }
}

const DEV_MODE = detectDevMode();

/** @returns {boolean} */
export function isDevMode() {
  return DEV_MODE;
}

/**
 * 글의 앞부분만 잘라 보여 준다. 순수 함수.
 * @param {unknown} text
 * @param {number} [maxLength]
 * @returns {string} 예: "내년 팀 운영의 핵심은…" (총 1,280자)
 */
export function previewText(text, maxLength = LOG_PREVIEW_LENGTH) {
  if (typeof text !== 'string' || !text) return '(비어 있음)';
  const oneLine = text.replace(/\s+/g, ' ').trim();
  if (oneLine.length <= maxLength) return `"${oneLine}"`;
  return `"${oneLine.slice(0, maxLength)}…" (총 ${text.length.toLocaleString('ko-KR')}자)`;
}

/**
 * 단계 결과를 남긴다. details에는 글 내용을 넣지 않는다.
 * @param {string} message
 * @param {Record<string, unknown>} [details]
 */
export function logStep(message, details) {
  if (details) console.info(`${PREFIX} ${message}`, details);
  else console.info(`${PREFIX} ${message}`);
}

/**
 * 실패한 단계를 남긴다.
 * @param {string} message
 * @param {Record<string, unknown>} [details]
 */
export function logFailure(message, details) {
  if (details) console.warn(`${PREFIX} ✗ ${message}`, details);
  else console.warn(`${PREFIX} ✗ ${message}`);
}

/**
 * 개발 모드에서만 글의 앞부분을 남긴다.
 * @param {string} label
 * @param {unknown} text
 */
export function logPreview(label, text) {
  if (!DEV_MODE) return;
  console.info(`${PREFIX} [개발] ${label}: ${previewText(text)}`);
}

/**
 * 걸린 시간을 재는 함수를 돌려준다.
 * @returns {() => string} 예: "2.1초"
 */
export function startTimer() {
  const start = performance.now();
  return () => `${((performance.now() - start) / 1000).toFixed(1)}초`;
}
