/**
 * 저장한 요약이나 카테고리가 바뀌었다는 신호.
 * IndexedDB는 다른 화면에 변경을 알려 주지 않으므로, chrome.storage.session 값을 바꿔 알린다.
 * (사이드 패널에서 저장하면 열려 있는 대시보드가 바로 다시 읽는다)
 */
import { STORAGE_KEYS } from '../../shared/constants.js';

/** @returns {Promise<void>} */
export async function notifyDataChanged() {
  try {
    await chrome.storage.session.set({ [STORAGE_KEYS.DATA_CHANGED]: `${Date.now()}-${Math.random()}` });
  } catch (error) {
    // 신호가 실패해도 저장은 끝났다. 다른 화면은 다시 열면 새 내용을 읽으므로 기록만 남긴다.
    console.warn('[MOA] 변경 알림 실패', error?.message);
  }
}

/**
 * @param {() => void} onChanged
 * @returns {() => void} 감시를 멈추는 함수
 */
export function watchDataChanged(onChanged) {
  const listener = (changes, areaName) => {
    if (areaName === 'session' && changes[STORAGE_KEYS.DATA_CHANGED]) onChanged();
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}
