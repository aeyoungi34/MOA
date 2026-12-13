/**
 * 현재 탭 안에서 실행되는 함수. chrome.scripting.executeScript({ func })로 넣는다.
 * Chrome이 이 함수의 소스만 복사해 페이지에서 실행하므로, 바깥 변수나 import를 쓰면 안 된다.
 * (파일로 넣을 때의 반환값은 공식 문서에 정해져 있지 않아 func 방식을 쓴다)
 * @returns {{ title: string, url: string, selectionText: string, pageText: string }}
 */
export function extractPageContent() {
  // 본문이 이보다 짧으면 article/main을 잘못 고른 것으로 보고 body 전체를 쓴다.
  const MIN_MAIN_TEXT = 200;
  const readText = (element) => (element && typeof element.innerText === 'string' ? element.innerText : '');

  const candidates = [document.querySelector('article'), document.querySelector('main, [role="main"]')];
  const mainText = candidates.map(readText).find((text) => text.trim().length >= MIN_MAIN_TEXT);
  const selection = window.getSelection ? String(window.getSelection() ?? '') : '';

  return {
    title: document.title || '',
    url: location.href,
    selectionText: selection,
    pageText: mainText ?? readText(document.body),
  };
}
