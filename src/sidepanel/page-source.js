/**
 * 현재 탭에서 선택한 글과 페이지 본문을 읽어 온다.
 * 툴바 아이콘을 눌러 생긴 activeTab 권한(또는 사용자가 허용한 모든 사이트 권한)으로 읽는다.
 */
import { MESSAGE_TYPES, PAGE_TEXT_MAX_LENGTH, SELECTION_REQUEST, SELECTION_WATCH, TEXT_LENGTH_LIMIT } from '../shared/constants.js';
import { MESSAGES } from '../shared/messages.js';
import { normalizeText } from '../core/extract/text.js';
import { buildNaverBlogSource, detectNaverBlog, NAVER_BLOG_SELECTORS } from '../core/extract/naver-blog.js';
import { extractPageContent } from '../content/extract-page.js';
import { readNaverBlog } from '../content/read-naver-blog.js';
import { watchSelection } from '../content/watch-selection.js';
import { logFailure, logPreview, logStep } from '../shared/debug-log.js';

/** 확장프로그램이 읽을 수 없는 페이지 (prd.md F-104) */
const RESTRICTED_URL_PREFIXES = Object.freeze([
  'chrome://',
  'chrome-extension://',
  'chrome-search://',
  'devtools://',
  'edge://',
  'about:',
  'view-source:',
  'https://chromewebstore.google.com',
  'https://chrome.google.com/webstore',
]);

export const PAGE_SOURCE_ERRORS = Object.freeze({
  NO_TAB: 'no-tab',
  RESTRICTED: 'restricted',
  NO_ACCESS: 'no-access',
});

/**
 * @typedef {Object} PageSource
 * @property {string} title
 * @property {string} url
 * @property {number} tabId         읽은 탭 (드래그 감지 메시지가 이 탭에서 왔는지 확인하는 데 쓴다)
 * @property {string} selectionText 다듬은 선택 글 (없으면 빈 문자열)
 * @property {number} selectionLength 선택 글의 길이. 너무 길어 일부만 받았으면 원래 길이
 * @property {string} pageText      다듬은 본문 (PAGE_TEXT_MAX_LENGTH까지)
 * @property {boolean} pageTruncated 본문이 길어서 잘랐는지
 */

/** 페이지 버튼에 넘길 테마 값. 패널에 적용된 CSS 변수에서 읽는다. */
const PAGE_BUTTON_THEME_VARIABLES = Object.freeze({
  accent: '--accent',
  onAccent: '--color-on-accent',
  accentStrong: '--accent-strong',
  fontFamily: '--font-family',
  focusRing: '--focus-ring',
  radius: '--radius-pill',
  shadow: '--shadow-card',
});

/**
 * 페이지 버튼의 CSS 문장에 그대로 들어가므로, 규칙을 끊을 수 있는 문자는 뺀다.
 * @returns {Record<keyof typeof PAGE_BUTTON_THEME_VARIABLES, string>}
 */
function readPageButtonTheme() {
  const style = getComputedStyle(document.documentElement);
  return Object.fromEntries(
    Object.entries(PAGE_BUTTON_THEME_VARIABLES).map(([key, variable]) => [
      key,
      style.getPropertyValue(variable).replace(/[;{}<>]/g, '').trim(),
    ]),
  );
}

/**
 * 탭에 드래그 감지기와 [MOA 요약] 버튼을 건다. 실패해도 패널의 [요약하기] 버튼으로 요약할 수 있으므로 기록만 남긴다.
 * @param {number} tabId
 * @returns {Promise<void>}
 */
async function startSelectionWatch(tabId) {
  /** @type {import('../content/watch-selection.js').WatchSelectionConfig} */
  const config = {
    types: { selectionChanged: MESSAGE_TYPES.SELECTION_CHANGED, summarizeSelection: MESSAGE_TYPES.SUMMARIZE_SELECTION },
    debounceMs: SELECTION_WATCH.DEBOUNCE_MS,
    maxSendLength: SELECTION_WATCH.MAX_SEND_LENGTH,
    buttonGap: SELECTION_REQUEST.BUTTON_GAP_PX,
    noticeMs: SELECTION_REQUEST.NOTICE_MS,
    texts: MESSAGES.pageButton,
    theme: readPageButtonTheme(),
  };
  try {
    const [injection] = await chrome.scripting.executeScript({ target: { tabId }, func: watchSelection, args: [config] });
    logStep(injection?.result ? '✓ 드래그 감지·[MOA 요약] 버튼 시작' : '✓ 드래그 감지·[MOA 요약] 버튼 다시 연결');
  } catch (error) {
    logFailure('드래그 감지 시작 실패 · 패널의 [요약하기] 버튼으로 요약해 주세요', { 오류: error?.message });
  }
}

/**
 * 페이지의 드래그 감지기가 보낸 메시지를 확인해 선택한 글로 바꾼다.
 * 메시지는 외부 입력이므로, 우리 확장프로그램이 지금 보고 있는 탭에서 보낸 것만 받는다.
 * @param {unknown} message
 * @param {chrome.runtime.MessageSender} sender
 * @param {number} expectedTabId
 * @returns {{ selectionText: string, selectionLength: number } | null}
 */
export function readSelectionMessage(message, sender, expectedTabId) {
  if (sender?.id !== chrome.runtime.id || sender?.tab?.id !== expectedTabId) return null;
  if (!message || message.type !== MESSAGE_TYPES.SELECTION_CHANGED || typeof message.text !== 'string') return null;
  const selectionText = normalizeText(message.text);
  if (!selectionText) return null;
  const reportedLength = Number.isInteger(message.length) ? message.length : 0;
  const isPartial = reportedLength > message.text.length;
  return { selectionText, selectionLength: isPartial ? reportedLength : selectionText.length };
}

/**
 * 현재 탭을 읽고 결과를 콘솔에 남긴다.
 * @returns {Promise<{ ok: true, value: PageSource } | { ok: false, error: string }>}
 */
export async function readActivePage() {
  const result = await readActivePageUnlogged();
  if (!result.ok) {
    logFailure('페이지 읽기 실패', { 이유: result.error, ...(result.detail ? { 상세: result.detail } : {}) });
    return { ok: false, error: result.error };
  }
  const source = result.value;
  logStep('✓ 페이지 읽기 성공', {
    선택한글: `${source.selectionText.length.toLocaleString('ko-KR')}자`,
    본문: `${source.pageText.length.toLocaleString('ko-KR')}자`,
    본문잘림: source.pageTruncated,
  });
  logPreview('제목', source.title);
  if (source.selectionText) logPreview('선택한 글', source.selectionText);
  logPreview('본문', source.pageText);
  await startSelectionWatch(source.tabId);
  return result;
}

/**
 * @returns {Promise<{ ok: true, value: PageSource } | { ok: false, error: string, detail?: string }>}
 */
async function readActivePageUnlogged() {
  let tab;
  try {
    [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  } catch (error) {
    return { ok: false, error: PAGE_SOURCE_ERRORS.NO_TAB, detail: error?.message };
  }
  if (!tab?.id) return { ok: false, error: PAGE_SOURCE_ERRORS.NO_TAB };
  // tab.url은 activeTab 권한이 있을 때만 들어 있다.
  if (!tab.url) return { ok: false, error: PAGE_SOURCE_ERRORS.NO_ACCESS, detail: '탭 주소를 볼 권한 없음 (activeTab 미부여)' };
  if (RESTRICTED_URL_PREFIXES.some((prefix) => tab.url.startsWith(prefix))) {
    return { ok: false, error: PAGE_SOURCE_ERRORS.RESTRICTED };
  }

  const naverVariant = detectNaverBlog(tab.url);
  if (naverVariant) return readNaverBlogTab(tab, naverVariant);

  let result;
  try {
    const [injection] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractPageContent,
    });
    result = injection?.result;
  } catch (error) {
    return { ok: false, error: PAGE_SOURCE_ERRORS.NO_ACCESS, detail: error?.message };
  }
  return { ok: true, value: toPageSource(result, tab) };
}

/**
 * 네이버 블로그 글을 읽는다. 바깥 페이지에만 함수를 넣고, PC판은 그 함수가 같은 주소의 iframe 안을 읽는다.
 * @param {chrome.tabs.Tab} tab
 * @param {'desktop' | 'mobile'} variant
 * @returns {Promise<{ ok: true, value: PageSource } | { ok: false, error: string, detail?: string }>}
 */
async function readNaverBlogTab(tab, variant) {
  let raw;
  try {
    const [injection] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: readNaverBlog,
      args: [NAVER_BLOG_SELECTORS],
    });
    raw = injection?.result;
  } catch (error) {
    return { ok: false, error: PAGE_SOURCE_ERRORS.NO_ACCESS, detail: error?.message };
  }
  const screen = variant === 'mobile' ? '모바일' : 'PC판';
  const built = buildNaverBlogSource(raw, { minLength: TEXT_LENGTH_LIMIT.MIN });
  if (!built.ok) return { ok: false, error: built.error, detail: `네이버 블로그 ${screen} · ${built.detail}` };
  logStep(`✓ 네이버 블로그 본문 읽기 · ${screen}`, {
    문단: `${built.stats.paragraphs}개`,
    사진: `${built.stats.images}개`,
    본문: `${built.stats.bodyLength.toLocaleString('ko-KR')}자`,
    에디터: built.stats.bodyKind === 'legacy' ? '구버전' : '스마트에디터',
  });
  return {
    ok: true,
    value: toPageSource({ title: built.title, url: tab.url, selectionText: built.selectionText, pageText: built.pageText }, tab),
  };
}

/**
 * 페이지에서 받은 값은 외부 입력이므로 모양을 확인하고 다듬는다.
 * @param {unknown} result
 * @param {chrome.tabs.Tab} tab
 * @returns {PageSource}
 */
function toPageSource(result, tab) {
  const data = result && typeof result === 'object' ? result : {};
  const pageText = normalizeText(data.pageText);
  const selectionText = normalizeText(data.selectionText);
  return {
    title: (typeof data.title === 'string' && data.title.trim()) || tab.title || tab.url,
    url: typeof data.url === 'string' && data.url ? data.url : tab.url,
    tabId: tab.id,
    selectionText,
    selectionLength: selectionText.length,
    pageText: pageText.slice(0, PAGE_TEXT_MAX_LENGTH),
    pageTruncated: pageText.length > PAGE_TEXT_MAX_LENGTH,
  };
}
