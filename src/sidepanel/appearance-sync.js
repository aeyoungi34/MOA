/**
 * 사이드 패널의 화면 설정: 대시보드 설정에서 고른 테마·밝기·포인트 색을 그대로 따른다.
 * 패널이 열려 있는 동안 설정이 바뀌면 바로 다시 적용한다.
 */
import { DEFAULT_APPEARANCE } from '../shared/constants.js';
import { applyAppearance, watchSystemMode } from '../shared/theme/theme.js';
import { loadAppearance, watchAppearance } from '../core/storage/settings.js';
import { logFailure } from '../shared/debug-log.js';

/**
 * 기본값을 먼저 적용해 화면이 바로 그려지게 하고, 저장된 설정을 읽으면 바꾼다.
 * @returns {Promise<void>}
 */
export async function startAppearanceSync() {
  let current = applyAppearance(DEFAULT_APPEARANCE);
  watchAppearance((appearance) => {
    current = applyAppearance(appearance);
  });
  // "시스템"을 고른 경우 기기의 밝기가 바뀌면 다시 적용한다.
  watchSystemMode(() => {
    current = applyAppearance(current);
  });
  try {
    current = applyAppearance(await loadAppearance());
  } catch (error) {
    logFailure('화면 설정 불러오기 실패 · 기본 화면으로 보여요', { 오류: error?.message });
  }
}
