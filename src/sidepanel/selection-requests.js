/**
 * 페이지에서 온 드래그 신호 처리.
 * - 드래그하면: [요약하기] 버튼의 대상을 그 글로 바꾼다. (바로 요약하지는 않는다)
 * - [MOA 요약] 버튼을 누르면: 서비스 워커가 맡겨 둔 요청을 가져와 바로 요약한다.
 */
import { PANEL_TABS, SOURCE_MODES } from '../shared/constants.js';
import { takePendingSelection } from '../core/storage/pending-request.js';
import { normalizeText } from '../core/extract/text.js';
import { logFailure, logPreview, logStep } from '../shared/debug-log.js';
import { readSelectionMessage } from './page-source.js';
import { checkSource } from './views/setup-tab.js';

/**
 * @param {Object} context
 * @param {{ sourceState: import('./views/setup-tab.js').SourceState, windowId: number | null }} context.state 사이드 패널 상태 (직접 고친다)
 * @param {() => boolean} context.isBusy
 * @param {() => void} context.refreshSetup
 * @param {(tabId: string) => void} context.selectTab
 * @param {(request: import('./summary-flow.js').SummaryRequest) => Promise<void>} context.summarize
 */
export function createSelectionHandlers({ state, isBusy, refreshSetup, selectTab, summarize }) {
  /** 같은 요청을 두 번 요약하지 않도록 마지막으로 처리한 요청 id를 기억한다. */
  let lastHandledRequestId = '';

  /**
   * @param {unknown} message
   * @param {chrome.runtime.MessageSender} sender
   */
  function handleSelectionChanged(message, sender) {
    if (state.sourceState.status !== 'ready') return;
    const update = readSelectionMessage(message, sender, state.sourceState.value.tabId);
    if (!update) return;
    state.sourceState = { status: 'ready', value: { ...state.sourceState.value, ...update } };
    logStep('✓ 새로 드래그한 글 받음', { 선택한글: `${update.selectionLength.toLocaleString('ko-KR')}자` });
    logPreview('선택한 글', update.selectionText);
    refreshSetup();
  }

  async function consumeSelectionRequest() {
    let request;
    try {
      request = await takePendingSelection(state.windowId);
    } catch (error) {
      logFailure('페이지 버튼 요청 가져오기 실패', { 오류: error?.message });
      return;
    }
    if (!request || request.id === lastHandledRequestId) return;
    lastHandledRequestId = request.id;

    if (isBusy()) {
      logFailure('이미 요약하는 중이라 페이지 버튼 요청을 건너뜀');
      return;
    }
    const selectionText = normalizeText(request.text);
    const selectionLength = request.length > request.text.length ? request.length : selectionText.length;
    logStep('✓ 페이지의 [MOA 요약] 버튼 요청 받음', { 선택한글: `${selectionLength.toLocaleString('ko-KR')}자` });
    logPreview('선택한 글', selectionText);

    // [요약하기] 버튼의 대상도 같은 글로 맞춘다.
    if (state.sourceState.status === 'ready' && state.sourceState.value.tabId === request.tabId) {
      state.sourceState = { status: 'ready', value: { ...state.sourceState.value, selectionText, selectionLength } };
    }
    selectTab(PANEL_TABS.SETUP);
    await summarize({
      sourceMode: SOURCE_MODES.SELECTION,
      check: checkSource(SOURCE_MODES.SELECTION, { selectionText, selectionLength }),
      title: request.title,
      url: request.url,
    });
  }

  return { handleSelectionChanged, consumeSelectionRequest };
}
