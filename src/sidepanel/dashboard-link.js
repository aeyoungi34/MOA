/**
 * 사이드 패널에서 대시보드를 연다. 화면 간 통신은 서비스 워커를 거친다. (AGENTS.md 3.2)
 */
import { DASHBOARD_VIEWS, MESSAGE_TYPES } from '../shared/constants.js';
import { MESSAGES } from '../shared/messages.js';

/**
 * @param {HTMLElement} statusElement 실패를 알릴 자리
 * @param {string} [view]
 */
export async function requestOpenDashboard(statusElement, view = DASHBOARD_VIEWS.LIBRARY) {
  statusElement.textContent = '';
  try {
    const response = await chrome.runtime.sendMessage({ type: MESSAGE_TYPES.OPEN_DASHBOARD, view });
    if (!response?.ok) statusElement.textContent = MESSAGES.panel.errors.openDashboard;
  } catch (error) {
    console.error('[MOA] 대시보드 열기 요청 실패', error);
    statusElement.textContent = MESSAGES.panel.errors.openDashboard;
  }
}
