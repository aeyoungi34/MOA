/**
 * 설정 저장 (chrome.storage.local). 저장소 접근은 core/storage/에서만 한다.
 * 요약본 저장소(IndexedDB 유력)는 아직 정하지 않았고, 작은 설정 값만 여기에 둔다.
 * API 키는 이 기기에만 저장하고, 화면에 다시 보여 주지 않는다.
 */
import { SETTINGS_SCHEMA_VERSION, STORAGE_KEYS } from '../../shared/constants.js';
import { findFormat } from '../../shared/formats.js';
import { sanitizeAppearance } from '../../shared/theme/theme.js';

/**
 * @typedef {Object} GeminiSettings
 * @property {boolean} enabled
 * @property {boolean} consent
 * @property {string} apiKey
 */

const DEFAULT_GEMINI = Object.freeze({ enabled: false, consent: false, apiKey: '' });

/**
 * @param {unknown} value
 * @returns {GeminiSettings}
 */
function sanitizeGemini(value) {
  if (!value || typeof value !== 'object') return { ...DEFAULT_GEMINI };
  return {
    enabled: value.enabled === true,
    consent: value.consent === true,
    apiKey: typeof value.apiKey === 'string' ? value.apiKey.trim() : '',
  };
}

/**
 * @returns {Promise<GeminiSettings>}
 */
export async function loadGeminiSettings() {
  const stored = await chrome.storage.local.get(STORAGE_KEYS.GEMINI);
  return sanitizeGemini(stored[STORAGE_KEYS.GEMINI]);
}

/**
 * 넘긴 값만 바꾸고 나머지는 그대로 둔다.
 * @param {Partial<GeminiSettings>} changes
 * @returns {Promise<GeminiSettings>} 저장한 값
 */
export async function saveGeminiSettings(changes) {
  const current = await loadGeminiSettings();
  const next = sanitizeGemini({ ...current, ...changes });
  // 켜려면 동의와 키가 모두 있어야 한다. (prd.md F-904)
  if (next.enabled && (!next.consent || !next.apiKey)) next.enabled = false;
  await chrome.storage.local.set({
    [STORAGE_KEYS.GEMINI]: next,
    [STORAGE_KEYS.SETTINGS_VERSION]: SETTINGS_SCHEMA_VERSION,
  });
  return next;
}

/**
 * 저장한 화면 설정. 없거나 모양이 틀리면 기본값을 쓴다.
 * @returns {Promise<import('../../shared/theme/theme.js').Appearance>}
 */
export async function loadAppearance() {
  const stored = await chrome.storage.local.get(STORAGE_KEYS.APPEARANCE);
  return sanitizeAppearance(stored[STORAGE_KEYS.APPEARANCE]);
}

/**
 * @param {import('../../shared/theme/theme.js').Appearance} appearance
 * @returns {Promise<void>}
 */
export async function saveAppearance(appearance) {
  await chrome.storage.local.set({
    [STORAGE_KEYS.APPEARANCE]: sanitizeAppearance(appearance),
    [STORAGE_KEYS.SETTINGS_VERSION]: SETTINGS_SCHEMA_VERSION,
  });
}

/**
 * 다른 화면(대시보드)에서 화면 설정을 바꾸면 알려 준다. 열려 있는 사이드 패널이 바로 따라 바뀌게 한다.
 * @param {(appearance: import('../../shared/theme/theme.js').Appearance) => void} onChange
 * @returns {() => void} 감시를 멈추는 함수
 */
export function watchAppearance(onChange) {
  const listener = (changes, areaName) => {
    if (areaName !== 'local' || !changes[STORAGE_KEYS.APPEARANCE]) return;
    onChange(sanitizeAppearance(changes[STORAGE_KEYS.APPEARANCE].newValue));
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}

/**
 * @returns {Promise<string>} 마지막에 쓴 요약 형식 id (prd.md F-201). 없으면 빈 문자열
 */
export async function loadLastFormat() {
  const stored = await chrome.storage.local.get(STORAGE_KEYS.LAST_FORMAT);
  const formatId = stored[STORAGE_KEYS.LAST_FORMAT];
  return typeof formatId === 'string' && findFormat(formatId) ? formatId : '';
}

/**
 * @param {string} formatId
 * @returns {Promise<void>}
 */
export async function saveLastFormat(formatId) {
  if (!findFormat(formatId)) return;
  await chrome.storage.local.set({ [STORAGE_KEYS.LAST_FORMAT]: formatId });
}
