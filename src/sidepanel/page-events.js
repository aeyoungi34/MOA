/**
 * 사이드 패널 밖에서 오는 신호를 모아 받는다.
 * 탭 이동·페이지 이동, 권한 변화, 아이콘 클릭, 페이지의 드래그, 페이지의 [MOA 요약] 버튼.
 */
import { MESSAGE_TYPES } from '../shared/constants.js';
import { watchPendingSelection } from '../core/storage/pending-request.js';

/**
 * @param {Object} handlers
 * @param {() => number | null} handlers.getWindowId 패널이 붙은 창. 다른 창의 탭 변화는 무시한다.
 * @param {() => void} handlers.onPageChanged      탭을 옮겼거나 페이지가 바뀜
 * @param {() => void} handlers.onSiteAccessChanged
 * @param {() => void} handlers.onActionClicked    툴바 아이콘을 다시 누름 (권한이 새로 생김)
 * @param {(message: unknown, sender: chrome.runtime.MessageSender) => void} handlers.onSelectionChanged 페이지에서 드래그함
 * @param {() => void} handlers.onSelectionRequest 페이지의 [MOA 요약] 버튼으로 요약 요청이 맡겨짐
 */
export function listenPageEvents(handlers) {
  const isOtherWindow = (windowId) => {
    const panelWindowId = handlers.getWindowId();
    return panelWindowId !== null && windowId !== panelWindowId;
  };

  // 사이드 패널은 탭을 옮겨도 열려 있으므로, 탭이나 페이지가 바뀌면 다시 읽는다.
  chrome.tabs.onActivated.addListener(({ windowId }) => {
    if (!isOtherWindow(windowId)) handlers.onPageChanged();
  });
  chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (changeInfo.status !== 'complete' || !tab.active || isOtherWindow(tab.windowId)) return;
    handlers.onPageChanged();
  });

  // 사용자가 Chrome 설정에서 권한을 바꿀 수도 있으므로 따라간다.
  chrome.permissions.onAdded.addListener(handlers.onSiteAccessChanged);
  chrome.permissions.onRemoved.addListener(handlers.onSiteAccessChanged);

  // 응답할 것이 없으므로 false를 돌려준다. ([MOA 요약] 버튼 메시지는 서비스 워커가 응답한다)
  chrome.runtime.onMessage.addListener((message, sender) => {
    if (sender?.id !== chrome.runtime.id) return false;
    if (message?.type === MESSAGE_TYPES.ACTION_CLICKED && !sender.tab) handlers.onActionClicked();
    else if (message?.type === MESSAGE_TYPES.SELECTION_CHANGED) handlers.onSelectionChanged(message, sender);
    return false;
  });

  // [MOA 요약] 버튼 요청은 서비스 워커가 저장소에 맡겨 두므로, 패널이 열려 있을 때는 저장소 변화를 보고 가져간다.
  watchPendingSelection(handlers.onSelectionRequest);
}
