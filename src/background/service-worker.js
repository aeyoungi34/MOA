/**
 * 서비스 워커: 사이드 패널 열기와 화면 간 메시지 중계만 한다. AI를 부르지 않는다.
 * 언제든 종료될 수 있으므로 전역 변수에 상태를 두지 않는다.
 */
import { DASHBOARD_VIEWS, MESSAGE_TYPES, PAGE_PATHS, SELECTION_WATCH } from '../shared/constants.js';
import { savePendingSelection } from '../core/storage/pending-request.js';

// 아이콘 클릭을 Chrome에 맡기지 않고 직접 받는다. (openPanelOnActionClick을 켜면 onClicked가 오지 않는다)
// 공식 문서상 activeTab은 "action 실행" 때 생기므로, onClicked를 받는 방식이 페이지 읽기 권한을 확실히 얻는다.
// 서비스 워커가 다시 시작될 때마다 불러도 문제없는 설정이다.
chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: false })
  .catch((error) => console.error('[MOA] 사이드 패널 동작 설정 실패', error));

chrome.action.onClicked.addListener((tab) => {
  // sidePanel.open()은 사용자 클릭 직후에만 허용되므로 다른 await보다 먼저 부른다.
  chrome.sidePanel
    .open({ windowId: tab.windowId })
    .catch((error) => console.error('[MOA] 사이드 패널 열기 실패', error));
  // 패널이 이미 열려 있으면 방금 권한이 생긴 탭을 다시 읽게 알린다.
  // 패널이 아직 열리는 중이면 받을 곳이 없어 실패하는데, 패널은 열리면서 스스로 읽으므로 무시한다.
  chrome.runtime
    .sendMessage({ type: MESSAGE_TYPES.ACTION_CLICKED, tabId: tab.id })
    .catch(() => {});
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // 우리 확장프로그램 화면에서 온 메시지만 받는다.
  if (sender.id !== chrome.runtime.id) return false;
  if (!message || typeof message.type !== 'string') return false;

  if (message.type === MESSAGE_TYPES.OPEN_DASHBOARD) {
    openDashboard(message.view)
      .then(() => sendResponse({ ok: true }))
      .catch((error) => {
        console.error('[MOA] 대시보드 열기 실패', error);
        sendResponse({ ok: false });
      });
    return true; // 비동기로 응답한다는 표시
  }

  if (message.type === MESSAGE_TYPES.SUMMARIZE_SELECTION && sender.tab) {
    handleSelectionRequest(message, sender.tab).then(sendResponse);
    return true;
  }
  return false;
});

/**
 * 페이지의 [MOA 요약] 버튼: 사이드 패널을 열고, 패널이 가져갈 수 있게 요청을 맡겨 둔다.
 * 공식 문서는 "콘텐츠 스크립트에서의 사용자 동작"으로 open()을 허용하지만,
 * 메시지를 거쳐 서비스 워커에서 불러도 되는지는 적혀 있지 않다. 실패하면 페이지에 안내가 나오게 응답한다.
 * @param {unknown} message
 * @param {chrome.tabs.Tab} tab
 * @returns {Promise<{ ok: boolean, opened: boolean }>}
 */
async function handleSelectionRequest(message, tab) {
  // 사용자 클릭의 효력이 사라지기 전에 await 없이 먼저 부른다.
  const opening = chrome.sidePanel.open({ windowId: tab.windowId });

  const text = typeof message.text === 'string' ? message.text.slice(0, SELECTION_WATCH.MAX_SEND_LENGTH) : '';
  if (!text.trim()) return { ok: false, opened: false };
  try {
    await savePendingSelection({
      windowId: tab.windowId,
      tabId: tab.id,
      title: typeof message.title === 'string' ? message.title : tab.title ?? '',
      url: typeof message.url === 'string' ? message.url : tab.url ?? '',
      text,
      length: Number.isInteger(message.length) ? message.length : text.length,
    });
  } catch (error) {
    console.error('[MOA] 요약 요청 맡기기 실패', error);
    return { ok: false, opened: false };
  }

  try {
    await opening;
    return { ok: true, opened: true };
  } catch (error) {
    console.warn('[MOA] 페이지 버튼으로 사이드 패널 열기 실패 · 아이콘을 눌러 열어야 해요', error?.message);
    return { ok: true, opened: false };
  }
}

/**
 * 대시보드를 새 탭으로 연다. view가 있으면 해당 화면(#stats, #settings)으로 연다.
 * @param {unknown} view
 * @returns {Promise<void>}
 */
async function openDashboard(view) {
  const knownViews = Object.values(DASHBOARD_VIEWS);
  const hash = knownViews.includes(view) && view !== DASHBOARD_VIEWS.LIBRARY ? `#${view}` : '';
  await chrome.tabs.create({ url: chrome.runtime.getURL(`${PAGE_PATHS.DASHBOARD}${hash}`) });
}
