/**
 * 페이지의 [MOA 요약] 버튼으로 받은 요약 요청을 잠시 맡겨 두는 곳 (chrome.storage.session).
 * 서비스 워커는 언제든 종료되므로 요청을 전역 변수에 둘 수 없고, 패널은 아직 열리는 중일 수 있어서
 * 둘 다 읽을 수 있는 session 저장소를 거친다. 메모리에만 있으므로 디스크에 글이 남지 않는다.
 */
import { SELECTION_REQUEST, STORAGE_KEYS } from '../../shared/constants.js';

/**
 * @typedef {Object} SelectionRequest
 * @property {string} id        요청마다 다른 값 (같은 요청을 두 번 요약하지 않도록)
 * @property {number} windowId  요청이 온 창 (그 창의 사이드 패널만 가져간다)
 * @property {number} tabId
 * @property {string} title
 * @property {string} url
 * @property {string} text      드래그한 글 (MAX_SEND_LENGTH까지)
 * @property {number} length    드래그한 글의 원래 길이
 * @property {number} createdAt
 */

/**
 * 저장소에서 읽은 값은 외부 입력이므로 모양을 확인한다.
 * @param {unknown} value
 * @returns {SelectionRequest | null}
 */
function sanitizeRequest(value) {
  if (!value || typeof value !== 'object') return null;
  const { id, windowId, tabId, title, url, text, length, createdAt } = value;
  if (typeof id !== 'string' || typeof text !== 'string' || !text) return null;
  if (!Number.isInteger(windowId) || !Number.isInteger(tabId) || !Number.isFinite(createdAt)) return null;
  return {
    id,
    windowId,
    tabId,
    title: typeof title === 'string' ? title : '',
    url: typeof url === 'string' ? url : '',
    text,
    length: Number.isInteger(length) && length >= text.length ? length : text.length,
    createdAt,
  };
}

/**
 * @param {Omit<SelectionRequest, 'id' | 'createdAt'>} request
 * @returns {Promise<SelectionRequest>}
 */
export async function savePendingSelection(request) {
  const saved = { ...request, id: crypto.randomUUID(), createdAt: Date.now() };
  await chrome.storage.session.set({ [STORAGE_KEYS.PENDING_SELECTION]: saved });
  return saved;
}

/**
 * 이 창으로 온 요청을 꺼내고 지운다. 오래된 요청은 지우기만 한다.
 * @param {number | null} windowId
 * @returns {Promise<SelectionRequest | null>}
 */
export async function takePendingSelection(windowId) {
  const stored = await chrome.storage.session.get(STORAGE_KEYS.PENDING_SELECTION);
  const request = sanitizeRequest(stored[STORAGE_KEYS.PENDING_SELECTION]);
  if (!request) return null;
  if (windowId !== null && request.windowId !== windowId) return null;
  await chrome.storage.session.remove(STORAGE_KEYS.PENDING_SELECTION);
  const isFresh = Date.now() - request.createdAt <= SELECTION_REQUEST.MAX_AGE_MS;
  return isFresh ? request : null;
}

/**
 * 새 요청이 맡겨지면 알린다. (패널이 이미 열려 있을 때)
 * @param {() => void} onSaved
 * @returns {() => void} 감시를 멈추는 함수
 */
export function watchPendingSelection(onSaved) {
  const listener = (changes, areaName) => {
    if (areaName === 'session' && changes[STORAGE_KEYS.PENDING_SELECTION]?.newValue) onSaved();
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}
