/** 선택한 글의 길이 한도 (prd.md F-103) */
export const TEXT_LENGTH_LIMIT = Object.freeze({ MIN: 100, MAX: 10000 });

/** 화면 사이에서 서비스 워커를 거쳐 주고받는 메시지 종류 */
export const MESSAGE_TYPES = Object.freeze({
  OPEN_DASHBOARD: 'moa:open-dashboard',
  SELECTION_CHANGED: 'moa:selection-changed',
  ACTION_CLICKED: 'moa:action-clicked',
  SUMMARIZE_SELECTION: 'moa:summarize-selection',
});

/**
 * 페이지에서 드래그를 감지해 사이드 패널로 보내는 설정.
 * DEBOUNCE_MS: 드래그하는 동안 계속 보내지 않도록, 손을 뗀 뒤 이만큼 기다렸다가 보낸다.
 * MAX_SEND_LENGTH: 한도(10,000자)를 넘었는지 알 수 있을 만큼만 보낸다.
 */
export const SELECTION_WATCH = Object.freeze({
  DEBOUNCE_MS: 300,
  MAX_SEND_LENGTH: 20000,
});

/**
 * 페이지의 [MOA 요약] 버튼으로 받은 요약 요청.
 * 서비스 워커가 패널을 열고 요청을 잠시 맡겨 두면, 패널이 가져가 요약한다.
 * MAX_AGE_MS: 이보다 오래된 요청은 버린다. (패널이 늦게 열려 엉뚱한 때 요약이 시작되지 않도록)
 * BUTTON_GAP_PX: 드래그한 글 끝과 버튼 사이 간격
 * NOTICE_MS: 버튼에 띄운 안내를 보여 주는 시간
 */
export const SELECTION_REQUEST = Object.freeze({
  MAX_AGE_MS: 15000,
  BUTTON_GAP_PX: 6,
  NOTICE_MS: 2500,
});

export const PAGE_PATHS = Object.freeze({
  DASHBOARD: 'src/dashboard/dashboard.html',
});

export const DASHBOARD_VIEWS = Object.freeze({
  LIBRARY: 'library',
  STATS: 'stats',
  SETTINGS: 'settings',
});

export const PANEL_TABS = Object.freeze({
  SETUP: 'setup',
  RESULT: 'result',
});

/** 사이드 패널에서 요약할 대상 */
export const SOURCE_MODES = Object.freeze({
  SELECTION: 'selection',
  PAGE: 'page',
  FILE: 'file',
});

/** 사이드 패널에서 고르는 요약 대상. (페이지를 고르면 드래그한 글이 있을 때 그 글을 요약한다) */
export const SOURCE_CHOICES = Object.freeze({
  PAGE: 'page',
  FILE: 'file',
});

/**
 * 사용자가 허용하면 아이콘을 다시 누르지 않아도 모든 사이트를 읽을 수 있게 하는 선택 권한.
 * 기본은 activeTab(아이콘을 누른 페이지만, 다른 페이지로 이동하면 권한이 사라짐)이다.
 */
export const ALL_SITES_ORIGINS = Object.freeze(['https://*/*', 'http://*/*']);

/**
 * 파일 요약 한도 (2026-12-13 사용자 결정: PPTX 50MB·200장, PDF 50MB·100쪽).
 * PPTX_MAX_XML_BYTES: 압축을 푼 글(XML)의 합계 한도. 작은 파일이 풀면서 아주 커지는 경우(압축 폭탄)를 막는다.
 * PDF_SCAN_CHARS_PER_PAGE: 쪽마다 평균 글자가 이보다 적으면 스캔한(사진으로 된) PDF로 본다.
 */
export const FILE_LIMITS = Object.freeze({
  MAX_BYTES: 50 * 1024 * 1024,
  PPTX_MAX_SLIDES: 200,
  PPTX_MAX_XML_BYTES: 64 * 1024 * 1024,
  PDF_MAX_PAGES: 100,
  PDF_SCAN_CHARS_PER_PAGE: 10,
  FILE_NAME: 200,
});

/** 지금 읽을 수 있는 파일. accept 속성과 확장자 확인에 함께 쓴다. */
export const SUPPORTED_FILE_TYPES = Object.freeze({
  PPTX: Object.freeze({
    extension: '.pptx',
    mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  }),
  PDF: Object.freeze({ extension: '.pdf', mimeType: 'application/pdf' }),
});

/** 페이지 요약에서 읽어 올 본문의 최대 길이. 넘으면 앞부분만 쓰고 안내한다. */
export const PAGE_TEXT_MAX_LENGTH = 30000;

/**
 * 한 번에 AI에 보내는 글의 길이. 넘으면 나누어 요약한 뒤 합친다.
 * 내장 AI는 작은 모델이라 짧게, Gemini는 길게 잡는다.
 */
export const CHUNK_LENGTH = Object.freeze({
  BUILTIN: 4000,
  GEMINI: 30000,
});

/** 요약에 붙는 키워드 개수 (prd.md 7.2) */
export const KEYWORD_COUNT = Object.freeze({ MIN: 3, MAX: 5 });

/** 한 번 실패한 AI 출력을 다시 요청하는 횟수 (AGENTS.md 3.3) */
export const AI_RETRY_COUNT = 1;

/** Gemini Interactions API (aistudio.google.com/docs 기준, 2026-12-13 확인) */
export const GEMINI = Object.freeze({
  ORIGIN: 'https://generativelanguage.googleapis.com/*',
  ENDPOINT: 'https://generativelanguage.googleapis.com/v1beta/interactions',
  MODEL: 'gemini-3.5-flash-lite',
  // 공식 REST 예시가 모두 이 값을 보낸다. 필수인지는 문서에 없다.
  API_REVISION: '2026-05-20',
  TIMEOUT_MS: 60000,
  // 서버가 잠깐 바쁠 때(일시적 오류) 기다렸다가 다시 보내는 간격. 길이만큼 다시 시도한다. (2026-12-13 사용자 결정: 최대 2번)
  RETRY_DELAYS_MS: Object.freeze([1000, 2000]),
  // 잠시 뒤 다시 보내면 될 수 있는 HTTP 상태 (요청 과다, 서버 오류·과부하)
  RETRYABLE_STATUSES: Object.freeze([429, 500, 502, 503, 504]),
});

/** 내장 AI(Prompt API)를 쓰는 언어. 공식 문서의 지원 언어 중 MOA가 쓰는 것만 둔다. */
export const BUILTIN_LANGUAGES = Object.freeze(['en']);

/** 개발 모드 콘솔 기록에서 글·요약을 보여 주는 최대 글자 수 */
export const LOG_PREVIEW_LENGTH = 50;

/** chrome.storage에 쓰는 이름 */
export const STORAGE_KEYS = Object.freeze({
  SETTINGS_VERSION: 'moa.settingsVersion',
  GEMINI: 'moa.gemini',
  LAST_FORMAT: 'moa.lastFormat',
  // 화면 설정(테마, 밝기, 포인트 색, 글자 크기, 장식). 사이드 패널과 대시보드가 같이 읽는다.
  APPEARANCE: 'moa.appearance',
  // chrome.storage.session에 둔다. (메모리에만 있고 브라우저를 닫으면 사라진다)
  PENDING_SELECTION: 'moa.pendingSelection',
  // 저장한 요약·카테고리가 바뀌었다는 신호. 열려 있는 다른 화면이 보고 다시 읽는다.
  DATA_CHANGED: 'moa.dataChanged',
});

/**
 * 요약본 저장소 (IndexedDB). VERSION은 core/storage/migrations.js의 단계 수와 같다.
 */
export const DATABASE = Object.freeze({
  NAME: 'moa',
  STORES: Object.freeze({ ITEMS: 'items', CATEGORIES: 'categories', SUMMARY_EVENTS: 'summaryEvents' }),
  INDEXES: Object.freeze({ ITEMS_BY_CATEGORY: 'byCategory', EVENTS_BY_TIME: 'byTime' }),
});

/** 저장하는 글의 길이 한도. 비정상적으로 큰 값이 저장소에 들어가지 않도록 막는다. */
export const SAVE_LIMITS = Object.freeze({
  TITLE: 200,
  SECTION_TEXT: 10000,
  NOTE: 5000,
  KEYWORD: 50,
  KEYWORD_COUNT: 10,
  CATEGORY_NAME: 20,
  URL: 2000,
  // 원문만 저장할 때 남기는 글의 최대 길이 (SECTION_TEXT씩 나누어 저장한다)
  RAW_TEXT: 30000,
});

export const SETTINGS_SCHEMA_VERSION = 1;

export const ALL_CATEGORIES_ID = 'all';
export const DEFAULT_CATEGORY_ID = 'uncategorized';

export const STATS_RECENT_DAYS = 30;

// 요약 실행 기록을 보관하는 햇수 (올해 포함). 더 오래된 기록은 새로 기록할 때 지운다. 월별 통계도 이 기간의 연도만 고를 수 있다. (2026-12-15 사용자 결정)
export const STATS_HISTORY_YEARS = 100;

export const APPEARANCE_OPTIONS = Object.freeze({
  themes: Object.freeze(['clean', 'pastel']),
  modes: Object.freeze(['light', 'dark', 'system']),
  accents: Object.freeze(['cheese', 'peach', 'lilac', 'mint', 'sky', 'strawberry']),
  fontSizes: Object.freeze(['small', 'normal', 'large']),
});

export const DEFAULT_APPEARANCE = Object.freeze({
  theme: 'pastel',
  mode: 'light',
  accent: 'cheese',
  fontSize: 'normal',
  decor: true,
});

/** 칩과 그래프에 돌아가며 쓰는 색 이름. 실제 색 값은 themes.css에 있다. */
export const TONES = Object.freeze(['yellow', 'lilac', 'green', 'pink', 'blue']);

/**
 * 저장한 요약 한 개를 내려받는 파일 형식. 메뉴에는 이 순서대로 나온다. (이름은 messages.js)
 * id는 파일 확장자와 같다.
 */
export const EXPORT_FORMATS = Object.freeze(['hwpx', 'md', 'txt', 'docx']);

export const EXPORT_MIME_TYPES = Object.freeze({
  hwpx: 'application/hwp+zip',
  md: 'text/markdown;charset=utf-8',
  txt: 'text/plain;charset=utf-8',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
});

export const EXPORT_FILE_NAME = Object.freeze({
  MAX_LENGTH: 80,
  FALLBACK: 'MOA 요약',
});

// 내려받기를 시작한 뒤 임시 주소(blob URL)를 지울 때까지 기다리는 시간. 바로 지우면 내려받기가 취소될 수 있다.
export const DOWNLOAD_URL_REVOKE_DELAY_MS = 10000;
