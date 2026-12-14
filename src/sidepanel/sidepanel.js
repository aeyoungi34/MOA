import { DASHBOARD_VIEWS, PANEL_TABS, SOURCE_CHOICES } from '../shared/constants.js';
import { DEFAULT_FORMAT_ID } from '../shared/formats.js';
import { MESSAGES } from '../shared/messages.js';
import { startAppearanceSync } from './appearance-sync.js';
import { createTabs, fillMessageText } from '../shared/components.js';
import { loadLastFormat } from '../core/storage/settings.js';
import { watchDataChanged } from '../core/storage/change-signal.js';
import { isDevMode, logFailure, logStep } from '../shared/debug-log.js';
import { readActivePage } from './page-source.js';
import { createSelectionHandlers } from './selection-requests.js';
import { createFileHandlers, preventStrayFileDrops } from './file-requests.js';
import { createSiteAccessHandlers } from './site-access.js';
import { listenPageEvents } from './page-events.js';
import { createSummaryFlow } from './summary-flow.js';
import { requestOpenDashboard } from './dashboard-link.js';
import { buildRawDraft } from './raw-draft.js';
import { addCategory, loadCategoryList, saveDraft } from './draft-storage.js';
import { checkSource, renderSetupTab } from './views/setup-tab.js';
import { renderResultTab } from './views/result-tab.js';
import { renderUnavailableView } from './views/unavailable-view.js';

const M = MESSAGES.panel;
const BUSY_RUN_STATES = Object.freeze(['preparing', 'running', 'downloading']);

const state = {
  tab: PANEL_TABS.SETUP,
  formatId: DEFAULT_FORMAT_ID,
  /** [이 페이지]·[파일] 중 고른 것. 탭을 오가도 유지한다. */
  sourceChoice: SOURCE_CHOICES.PAGE,
  /** @type {import('./views/setup-tab.js').SourceState} */
  sourceState: { status: 'loading' },
  /** @type {import('./views/setup-tab.js').RunState} */
  runState: { status: 'idle' },
  /** @type {import('./views/result-tab.js').Draft | null} */
  draft: null,
  /** 방금 저장한 항목 (저장 완료 화면용) */
  saved: /** @type {{ title: string, categoryName: string } | null} */ (null),
  /** @type {import('../core/storage/item-model.js').Category[]} */
  categories: [],
  /** @type {import('./views/setup-tab.js').SiteAccessState} */
  siteAccess: { granted: false, denied: false },
  /** @type {import('./views/file-card.js').FileState} */
  fileState: { status: 'empty' },
  /** 사이드 패널이 붙어 있는 창. 다른 창의 탭 변화와 요청은 무시한다. */
  windowId: /** @type {number | null} */ (null),
};

const elements = {
  tabs: document.getElementById('panel-tabs'),
  content: document.getElementById('panel-content'),
  status: document.getElementById('panel-status'),
  openDashboard: document.getElementById('open-dashboard'),
  brand: document.getElementById('open-dashboard-brand'),
};

/** @type {ReturnType<typeof createTabs> | null} */
let tabs = null;
/** @type {ReturnType<typeof renderSetupTab> | null} */
let setupView = null;
/** @type {ReturnType<typeof renderResultTab> | null} */
let resultView = null;
let loadRequestId = 0;

const summaryFlow = createSummaryFlow({
  getFormatId: () => state.formatId,
  setRunState,
  onSummarized: (draft) => openDraft(draft),
  onUnavailable: showUnavailable,
});

/**
 * 요약본(또는 원문만 저장할 글)을 [요약본] 탭에 연다.
 * @param {import('./views/result-tab.js').Draft} draft
 */
function openDraft(draft) {
  state.draft = draft;
  state.saved = null;
  selectTab(PANEL_TABS.RESULT);
}

/** 요약 설정 탭의 바뀌는 부분만 다시 그린다. */
function refreshSetup() {
  setupView?.update({ sourceState: state.sourceState, runState: state.runState, siteAccess: state.siteAccess, fileState: state.fileState });
}

/** @param {import('./views/setup-tab.js').RunState} runState */
function setRunState(runState) {
  state.runState = runState;
  refreshSetup();
}

/** 카테고리를 다시 읽는다. 대시보드에서 바꿔도 요약본 탭의 목록이 따라간다. */
async function loadCategories() {
  const categories = await loadCategoryList();
  if (!categories) return;
  state.categories = categories;
  resultView?.setCategories(categories);
}

/** @param {import('./views/result-tab.js').Draft} draft */
async function handleSave(draft) {
  const result = await saveDraft(draft);
  if (!result.ok) return result;
  const categoryName = state.categories.find((category) => category.id === result.item.categoryId)?.name
    ?? MESSAGES.common.defaultCategory;
  state.draft = null;
  state.saved = { title: result.item.title, categoryName };
  renderContent();
  elements.content.querySelector('h2')?.focus();
  return result;
}

function handleDiscard() {
  logStep('요약본을 버림');
  state.draft = null;
  selectTab(PANEL_TABS.SETUP);
}

const isBusy = () => BUSY_RUN_STATES.includes(state.runState.status);

const { handleSelectionChanged, consumeSelectionRequest } = createSelectionHandlers({
  state,
  isBusy,
  refreshSetup,
  selectTab: (tabId) => selectTab(tabId),
  summarize: (request) => summaryFlow.summarize(request),
});

const { handleFile, summarizeFile } = createFileHandlers({
  state,
  isBusy,
  refreshSetup,
  summarize: (request) => summaryFlow.summarize(request),
});

const { handleAllowAllSites, syncSiteAccess } = createSiteAccessHandlers({
  state,
  refreshSetup,
  reloadSource: () => loadSource(),
});

/** 현재 탭을 읽는다. 기본 요약 대상은 페이지 전체다. */
async function loadSource() {
  // 탭을 빠르게 옮기면 읽기가 겹친다. 마지막 요청의 결과만 쓴다.
  loadRequestId += 1;
  const requestId = loadRequestId;
  state.sourceState = { status: 'loading' };
  refreshSetup();
  const result = await readActivePage();
  if (requestId !== loadRequestId) return;
  state.sourceState = result.ok ? { status: 'ready', value: result.value } : { status: 'error', error: result.error };
  // 이전 페이지에 대한 오류 안내는 새 페이지와 맞지 않으므로 지운다.
  if (state.runState.status === 'error') state.runState = { status: 'idle' };
  refreshSetup();
}

/**
 * [요약하기] 버튼: 드래그한 글이 있으면 그 글, 없으면 페이지 전체를 요약한다.
 * @param {string} sourceMode
 */
function handleSummarize(sourceMode) {
  if (state.sourceState.status !== 'ready' || isBusy()) return;
  const source = state.sourceState.value;
  summaryFlow.summarize({ sourceMode, check: checkSource(sourceMode, source), title: source.title, url: source.url });
}

/**
 * @param {'builtin-unavailable' | 'language-needs-gemini'} reason
 * @param {import('./summary-flow.js').SummaryRequest} request 요약하려던 요청 (원문 저장에 쓴다)
 */
function showUnavailable(reason, request) {
  const rawDraft = buildRawDraft(request);
  setupView = null;
  resultView = null;
  elements.tabs.hidden = true;
  elements.content.removeAttribute('role');
  elements.content.replaceChildren(
    renderUnavailableView({
      reason,
      onOpenSettings: () => requestOpenDashboard(elements.status, DASHBOARD_VIEWS.SETTINGS),
      onBack: () => selectTab(PANEL_TABS.SETUP),
      onSaveRaw: rawDraft ? () => openDraft(rawDraft) : null,
    }),
  );
  elements.content.querySelector('h2')?.focus();
}

function selectTab(tabId) {
  // 안내 화면(showUnavailable)에서 돌아올 때를 위해 탭 막대를 되살린다.
  elements.tabs.hidden = false;
  elements.content.setAttribute('role', 'tabpanel');
  state.tab = tabId;
  tabs?.setActive(tabId);
  renderContent();
}

function renderContent() {
  elements.content.setAttribute('aria-labelledby', `tab-${state.tab}`);
  if (state.tab === PANEL_TABS.SETUP) {
    resultView = null;
    setupView = renderSetupTab({
      formatId: state.formatId,
      sourceChoice: state.sourceChoice,
      sourceState: state.sourceState,
      runState: state.runState,
      siteAccess: state.siteAccess,
      fileState: state.fileState,
      onFile: handleFile,
      onChoiceChange: (choice) => { state.sourceChoice = choice; },
      onSummarizeFile: summarizeFile,
      onFormatChange: (formatId) => { state.formatId = formatId; },
      onReload: () => loadSource(),
      onAllowAllSites: handleAllowAllSites,
      onSummarize: handleSummarize,
      onDownload: () => summaryFlow.downloadAndSummarize(),
    });
    elements.content.replaceChildren(setupView.element);
    return;
  }
  setupView = null;
  resultView = renderResultTab({
    draft: state.draft,
    saved: state.saved,
    categories: state.categories,
    onSave: handleSave,
    onDiscard: handleDiscard,
    onCreateCategory: addCategory,
    onGoSetup: () => {
      state.saved = null;
      selectTab(PANEL_TABS.SETUP);
    },
    onOpenDashboard: () => requestOpenDashboard(elements.status),
  });
  elements.content.replaceChildren(resultView.element);
}

function renderTabs() {
  tabs = createTabs({
    label: M.tabsLabel,
    tabs: [
      { id: PANEL_TABS.SETUP, label: M.tabs.setup },
      { id: PANEL_TABS.RESULT, label: M.tabs.result },
    ],
    activeId: state.tab,
    panelId: elements.content.id,
    onSelect: selectTab,
    className: 'tabs--full',
  });
  elements.tabs.replaceChildren(tabs.element);
}

async function init() {
  // 화면 설정은 기다리지 않는다. 읽는 동안에는 기본 화면으로 보인다.
  startAppearanceSync();
  fillMessageText(document, MESSAGES);
  elements.openDashboard.addEventListener('click', () => requestOpenDashboard(elements.status));
  elements.brand.addEventListener('click', () => requestOpenDashboard(elements.status));
  preventStrayFileDrops();

  logStep(isDevMode()
    ? '콘솔 기록 켜짐 · 개발 모드: 글과 요약의 앞부분도 함께 보여요'
    : '콘솔 기록 켜짐 · 글 내용 없이 길이와 결과만 남겨요');

  try {
    state.formatId = (await loadLastFormat()) || DEFAULT_FORMAT_ID;
  } catch (error) {
    logFailure('마지막 형식 불러오기 실패', { 오류: error?.message });
  }

  renderTabs();
  renderContent();
  try {
    state.windowId = (await chrome.windows.getCurrent()).id ?? null;
  } catch (error) {
    logFailure('사이드 패널 창 확인 실패 · 모든 창의 탭 변화를 따라가요', { 오류: error?.message });
  }
  listenPageEvents({
    getWindowId: () => state.windowId,
    onPageChanged: () => {
      logStep('탭이나 페이지가 바뀌어 다시 읽어요');
      loadSource();
    },
    onSiteAccessChanged: syncSiteAccess,
    onActionClicked: () => {
      logStep('아이콘을 다시 눌러 현재 탭을 새로 읽어요');
      loadSource();
    },
    onSelectionChanged: handleSelectionChanged,
    onSelectionRequest: consumeSelectionRequest,
  });
  watchDataChanged(loadCategories);
  // 카테고리는 요약본을 저장할 때만 필요하므로, 기다리지 않고 페이지 읽기를 먼저 시작한다.
  loadCategories();
  await syncSiteAccess();
  await loadSource();
  // 페이지의 [MOA 요약] 버튼이 패널을 열었다면 맡겨 둔 요청이 있다.
  await consumeSelectionRequest();
}

init().catch((error) => console.error('[MOA] 사이드 패널 시작 실패', error));
