/**
 * "모든 사이트에서 자동으로 읽기" 선택 권한.
 * 허용하면 페이지를 이동해도 아이콘을 다시 누르지 않고 읽을 수 있다.
 */
import { ALL_SITES_ORIGINS } from '../shared/constants.js';
import { logFailure, logStep } from '../shared/debug-log.js';

/**
 * @returns {Promise<boolean>}
 */
export async function hasAllSitesAccess() {
  try {
    return await chrome.permissions.contains({ origins: [...ALL_SITES_ORIGINS] });
  } catch (error) {
    logFailure('사이트 접근 권한 확인 실패', { 오류: error?.message });
    return false;
  }
}

/**
 * Chrome이 사용자에게 허용 여부를 묻는다.
 * 사용자 동작(클릭) 안에서 다른 await보다 먼저 불러야 한다.
 * @returns {Promise<boolean>} 허용 여부
 */
export function requestAllSitesAccess() {
  return chrome.permissions.request({ origins: [...ALL_SITES_ORIGINS] });
}

/**
 * 사이드 패널의 권한 버튼과 권한 변화 처리.
 * @param {Object} options
 * @param {{ siteAccess: { granted: boolean, denied: boolean } }} options.state
 * @param {() => void} options.refreshSetup
 * @param {() => void} options.reloadSource 허용되면 현재 탭을 다시 읽는다
 * @returns {{ handleAllowAllSites: () => void, syncSiteAccess: () => Promise<void> }}
 */
export function createSiteAccessHandlers({ state, refreshSetup, reloadSource }) {
  /** [모든 사이트에서 자동으로 읽기] 버튼. 허용하면 바로 현재 탭을 다시 읽는다. */
  function handleAllowAllSites() {
    // Chrome 권한 요청은 클릭 직후여야 하므로 다른 작업보다 먼저 부른다.
    requestAllSitesAccess()
      .then((granted) => {
        state.siteAccess = { granted, denied: !granted };
        logStep(granted ? '✓ 모든 사이트 자동 읽기 허용됨' : '모든 사이트 자동 읽기를 허용하지 않음');
        if (granted) reloadSource();
        else refreshSetup();
      })
      .catch((error) => logFailure('사이트 접근 권한 요청 실패', { 오류: error?.message }));
  }

  async function syncSiteAccess() {
    state.siteAccess = { granted: await hasAllSitesAccess(), denied: false };
    logStep(`사이트 접근: ${state.siteAccess.granted ? '모든 사이트 자동 읽기' : '아이콘을 누른 페이지만 (activeTab)'}`);
    refreshSetup();
  }

  return { handleAllowAllSites, syncSiteAccess };
}
