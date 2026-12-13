import { DASHBOARD_VIEWS, DEFAULT_APPEARANCE } from '../shared/constants.js';
import { MESSAGES } from '../shared/messages.js';
import { applyAppearance, sanitizeAppearance, watchSystemMode } from '../shared/theme/theme.js';
import { createTabs, fillMessageText } from '../shared/components.js';
import { DEMO_STATS } from '../shared/demo-data.js';
import { watchDataChanged } from '../core/storage/change-signal.js';
import { libraryActions } from './library-actions.js';
import { createLibraryController } from './library-controller.js';
import { renderLibrary } from './views/library.js';
import { renderStats } from './views/stats.js';
import { renderSettings, syncThemePreviews } from './views/settings.js';
import { geminiActions } from './gemini-settings.js';

const M = MESSAGES.dashboard;

const state = {
  view: readViewFromHash(),
  query: '',
  /** @type {{ status: 'loading' } | { status: 'error' } | { status: 'ready', items: Object[], categories: Object[], skipped: number }} */
  data: { status: 'loading' },
  // 설정 저장은 저장소 연결 단계에서 붙인다. 지금은 이 탭에서만 바로 적용된다.
  appearance: sanitizeAppearance(DEFAULT_APPEARANCE),
};

const elements = {
  tagline: document.getElementById('brand-tagline'),
  tools: document.getElementById('header-tools'),
  searchForm: document.getElementById('search-form'),
  searchInput: document.getElementById('search-input'),
  openSettings: document.getElementById('open-settings'),
  back: document.getElementById('back-to-dashboard'),
  tabs: document.getElementById('dashboard-tabs'),
  content: document.getElementById('dashboard-content'),
};

const tabs = createTabs({
  label: M.tabsLabel,
  tabs: [
    { id: DASHBOARD_VIEWS.LIBRARY, label: M.tabs.library },
    { id: DASHBOARD_VIEWS.STATS, label: M.tabs.stats },
  ],
  activeId: state.view,
  panelId: elements.content.id,
  onSelect: (view) => goTo(view),
});

const library = createLibraryController({
  getData: () => (state.data.status === 'ready' ? state.data : { items: [], categories: [] }),
  reload: loadData,
  render: (focusSelector) => {
    renderContent();
    if (focusSelector) elements.content.querySelector(focusSelector)?.focus();
  },
});

/** 저장소를 다시 읽는다. 그리기는 부르는 쪽이 한다. */
async function loadData() {
  const result = await libraryActions.load();
  state.data = result.ok ? { status: 'ready', ...result.value } : { status: 'error' };
  library.dropStaleState();
}

/** @returns {string} 주소 끝(#stats, #settings)으로 정한 화면 */
function readViewFromHash() {
  const view = window.location.hash.slice(1);
  return Object.values(DASHBOARD_VIEWS).includes(view) ? view : DASHBOARD_VIEWS.LIBRARY;
}

/**
 * 화면을 바꾸고 주소에도 남긴다. (뒤로 가기와 새로고침에서 같은 화면을 보도록)
 * @param {string} view
 */
function goTo(view) {
  const hash = view === DASHBOARD_VIEWS.LIBRARY ? '' : `#${view}`;
  if (window.location.hash !== hash) {
    history.pushState(null, '', hash || window.location.pathname);
  }
  state.view = view;
  render();
}

function handleAppearanceChange(partial) {
  state.appearance = applyAppearance({ ...state.appearance, ...partial });
}

function renderContent() {
  if (state.view === DASHBOARD_VIEWS.SETTINGS) {
    elements.content.removeAttribute('role');
    elements.content.replaceChildren(
      renderSettings({
        appearance: state.appearance,
        onAppearanceChange: handleAppearanceChange,
        gemini: geminiActions,
      }),
    );
    return;
  }

  elements.content.setAttribute('role', 'tabpanel');
  elements.content.setAttribute('aria-labelledby', `tab-${state.view}`);
  const { items = [], categories = [] } = state.data.status === 'ready' ? state.data : {};
  const view =
    state.view === DASHBOARD_VIEWS.STATS
      // 요약 횟수와 자주 찾은 키워드는 기록 저장(통계 단계)을 붙이기 전까지 예시 값이다.
      ? renderStats({ items, categories, stats: DEMO_STATS })
      : renderLibrary({ data: state.data, query: state.query, ui: library.ui, handlers: library.handlers });
  elements.content.replaceChildren(view);
}

function render() {
  const isSettings = state.view === DASHBOARD_VIEWS.SETTINGS;
  elements.tools.hidden = isSettings;
  elements.tabs.hidden = isSettings;
  elements.back.hidden = !isSettings;
  elements.tagline.textContent = isSettings ? M.settingsSubtitle : MESSAGES.brand.tagline;
  if (!isSettings) tabs.setActive(state.view);
  renderContent();
}

function handleSearchInput() {
  state.query = elements.searchInput.value;
  // 통계 탭에서 검색하면 저장소 탭으로 옮겨 결과를 보여 준다. (prd.md F-503)
  if (state.view !== DASHBOARD_VIEWS.LIBRARY) {
    goTo(DASHBOARD_VIEWS.LIBRARY);
    return;
  }
  renderContent();
}

async function init() {
  state.appearance = applyAppearance(state.appearance);
  fillMessageText(document, MESSAGES);
  elements.tabs.append(tabs.element);

  elements.searchInput.addEventListener('input', handleSearchInput);
  elements.searchForm.addEventListener('submit', (event) => event.preventDefault());
  elements.openSettings.addEventListener('click', () => goTo(DASHBOARD_VIEWS.SETTINGS));
  elements.back.addEventListener('click', () => goTo(DASHBOARD_VIEWS.LIBRARY));
  window.addEventListener('popstate', () => {
    state.view = readViewFromHash();
    render();
  });
  watchSystemMode(() => {
    state.appearance = applyAppearance(state.appearance);
    syncThemePreviews(document);
  });

  render();
  // 사이드 패널에서 저장하거나 다른 대시보드 탭에서 고치면 다시 읽는다.
  watchDataChanged(async () => {
    await loadData();
    if (state.view !== DASHBOARD_VIEWS.SETTINGS) renderContent();
  });
  await loadData();
  render();
}

init().catch((error) => console.error('[MOA] 대시보드 시작 실패', error));
