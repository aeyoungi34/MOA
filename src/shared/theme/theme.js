import { APPEARANCE_OPTIONS, DEFAULT_APPEARANCE } from '../constants.js';

const DARK_SCHEME_QUERY = '(prefers-color-scheme: dark)';

/**
 * @typedef {Object} Appearance
 * @property {string} theme    clean | pastel
 * @property {string} mode     light | dark | system
 * @property {string} accent   포인트 색 이름
 * @property {string} fontSize small | normal | large
 * @property {boolean} decor   캐릭터와 장식 보기
 */

/**
 * 저장소나 화면에서 받은 값을 허용된 값으로만 고친다. 잘못된 값은 기본값을 쓴다.
 * @param {Partial<Appearance> | null | undefined} input
 * @returns {Appearance}
 */
export function sanitizeAppearance(input) {
  const source = input ?? {};
  const pick = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback);
  return {
    theme: pick(source.theme, APPEARANCE_OPTIONS.themes, DEFAULT_APPEARANCE.theme),
    mode: pick(source.mode, APPEARANCE_OPTIONS.modes, DEFAULT_APPEARANCE.mode),
    accent: pick(source.accent, APPEARANCE_OPTIONS.accents, DEFAULT_APPEARANCE.accent),
    fontSize: pick(source.fontSize, APPEARANCE_OPTIONS.fontSizes, DEFAULT_APPEARANCE.fontSize),
    decor: typeof source.decor === 'boolean' ? source.decor : DEFAULT_APPEARANCE.decor,
  };
}

/**
 * "시스템 따르기"를 실제 밝기(light | dark)로 바꾼다.
 * CSS는 light와 dark 두 가지만 알면 되도록 여기서 정한다.
 * @param {string} mode
 * @returns {'light' | 'dark'}
 */
export function resolveMode(mode) {
  if (mode === 'dark') return 'dark';
  if (mode === 'light') return 'light';
  return window.matchMedia(DARK_SCHEME_QUERY).matches ? 'dark' : 'light';
}

/**
 * <html>의 data-* 속성으로 테마를 적용한다. 레이아웃은 바뀌지 않고 CSS 변수 값만 바뀐다.
 * @param {Partial<Appearance>} appearance
 * @param {HTMLElement} [root]
 * @returns {Appearance} 실제로 적용한 값
 */
export function applyAppearance(appearance, root = document.documentElement) {
  const safe = sanitizeAppearance(appearance);
  root.dataset.theme = safe.theme;
  root.dataset.mode = resolveMode(safe.mode);
  root.dataset.accent = safe.accent;
  root.dataset.fontSize = safe.fontSize;
  root.dataset.decor = safe.decor ? 'on' : 'off';
  return safe;
}

/**
 * 기기의 밝기 설정이 바뀌면 알려 준다. "시스템 따르기"일 때 다시 적용하는 데 쓴다.
 * @param {() => void} onChange
 * @returns {() => void} 감시를 멈추는 함수
 */
export function watchSystemMode(onChange) {
  const query = window.matchMedia(DARK_SCHEME_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}
