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
import { loadAppearance, saveAppearance, watchAppearance } from '../core/storage/settings.js';
import { logFailure } from '../shared/debug-log.js';

const M = MESSAGES.dashboard;

const state = {
  view: readViewFromHash(),
  query: '',
  /** @type {{ status: 'loading' } | { status: 'error' } | { status: 'ready', items: Object[], categories: Object[], skipped: number }} */
  data: { status: 'loading' },
  /** @type {string[] | null} 요약 실행 시각 목록. 읽지 못했으면 null (통계에서 안내한다) */
  summaryDates: [],
  // 통계의 월별 기록에서 고른 연도(null이면 올해)와 보기 방식. 데이터가 바뀌어 다시 그려도 유지한다.
  /** @type {{ year: number | null, view: 'chart' | 'table' }} */
  monthly: { year: null, view: 'chart' },
  // 바꾸면 바로 저장해서 사이드 패널과 다른 대시보드 탭도 같은 화면 설정을 쓴다.
  appearance: sanitizeAppearance(DEFAULT_APPEARANCE),
};

const elements = {
  tagline: document.getElementById('brand-tagline'),
  brand: document.getElementById('go-library'),
  tools: document.getElementById('header-tools'),
  searchForm: document.getElementById('search-form'),
  searchInput: document.getElementById('search-input'),
  openSettings: document.getElementById('open-settings'),
  root: document.getElementById('dashboard'),
  crumb: document.getElementById('settings-crumb'),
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
  const [result, events] = await Promise.all([libraryActions.load(), libraryActions.loadSummaryEvents()]);
  state.summaryDates = events.ok ? events.value.map((event) => event.at) : null;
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
  saveAppearance(state.appearance).catch((error) => {
    logFailure('화면 설정 저장 실패 · 이 탭에만 적용돼요', { 오류: error?.message });
  });
}

/** 저장된 화면 설정을 읽어 적용한다. 실패하면 기본 화면을 그대로 쓴다. */
async function loadSavedAppearance() {
  try {
    state.appearance = applyAppearance(await loadAppearance());
  } catch (error) {
    logFailure('화면 설정 불러오기 실패 · 기본 화면으로 보여요', { 오류: error?.message });
  }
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
      // 자주 찾은 주제·키워드는 열람·검색 기록을 붙이기 전까지 예시 값이다.
      ? renderStats({
        items,
        categories,
        summaryDates: state.summaryDates,
        now: new Date(),
        stats: DEMO_STATS,
        monthly: {
          ...state.monthly,
          onYearChange: (year) => {
            state.monthly.year = year;
            renderContent();
            // 다시 그린 뒤에도 연도 고르기에 포커스를 둔다. (키보드로 계속 고를 수 있게)
            document.getElementById('monthly-year')?.focus();
          },
          onViewChange: (view) => { state.monthly.view = view; },
        },
      })
      : renderLibrary({ data: state.data, query: state.query, ui: library.ui, handlers: library.handlers });
  elements.content.replaceChildren(view);
}

function render() {
  const isSettings = state.view === DASHBOARD_VIEWS.SETTINGS;
  elements.tools.hidden = isSettings;
  elements.tabs.hidden = isSettings;
  // 설정에서는 "MOA / 설정"만 보여 준다. 저장소로 돌아갈 때는 로고를 누른다.
  elements.root.classList.toggle('dashboard--settings', isSettings);
  elements.crumb.hidden = !isSettings;
  elements.tagline.hidden = isSettings;
  elements.tagline.textContent = MESSAGES.brand.tagline;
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
  elements.brand.addEventListener('click', () => goTo(DASHBOARD_VIEWS.LIBRARY));
  window.addEventListener('popstate', () => {
    state.view = readViewFromHash();
    render();
  });
  watchSystemMode(() => {
    state.appearance = applyAppearance(state.appearance);
    syncThemePreviews(document);
  });
  // 다른 대시보드 탭에서 바꾼 설정도 따른다. 설정 화면이면 고른 표시를 맞추려고 다시 그린다.
  // 이 탭에서 저장한 변화도 알려 오므로, 값이 실제로 다를 때만 다시 그린다. (누르던 버튼의 포커스를 지키기 위해)
  watchAppearance((appearance) => {
    if (JSON.stringify(appearance) === JSON.stringify(state.appearance)) return;
    state.appearance = applyAppearance(appearance);
    if (state.view === DASHBOARD_VIEWS.SETTINGS) renderContent();
  });
  await loadSavedAppearance();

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
