/**
 * 현재 탭 안에서 실행되는 함수. chrome.scripting.executeScript({ func, args })로 넣는다.
 * Chrome이 이 함수의 소스만 복사해 페이지에서 실행하므로, 바깥 변수나 import를 쓰면 안 된다.
 *
 * 1) 사용자가 글을 드래그하면 선택한 글을 사이드 패널로 보낸다. (패널 메뉴의 [선택한 글] 항목용)
 * 2) 드래그한 글 옆에 [MOA 요약] 버튼을 띄운다. 누르면 서비스 워커가 패널을 열고 바로 요약한다.
 * 웹페이지와 분리된 공간(isolated world)에서 돌고, 버튼은 Shadow DOM 안에 있어 페이지 스타일과 서로 섞이지 않는다.
 *
 * @typedef {Object} WatchSelectionConfig
 * @property {{ selectionChanged: string, summarizeSelection: string }} types 메시지 종류 (constants.js)
 * @property {number} debounceMs     선택이 멈춘 뒤 기다리는 시간
 * @property {number} maxSendLength  보낼 최대 글자 수
 * @property {number} buttonGap      글 끝과 버튼 사이 간격(px)
 * @property {number} noticeMs       버튼 안내 문구를 보여 주는 시간
 * @property {{ button: string, buttonLabel: string, sent: string, openPanel: string, reloaded: string }} texts
 * @property {{ accent: string, onAccent: string, accentStrong: string, fontFamily: string, focusRing: string, radius: string, shadow: string }} theme
 *   사이드 패널의 CSS 변수 값. 페이지에는 우리 CSS가 없으므로 필요한 값만 받아 쓴다.
 *
 * @param {WatchSelectionConfig} config
 * @returns {boolean} 처음 켰으면 true, 이전 감지기를 새것으로 바꿨으면 false
 */
export function watchSelection(config) {
  const { types, debounceMs, maxSendLength, buttonGap, noticeMs, texts, theme } = config;

  // 패널을 다시 열거나 [다시 읽기]를 누르면 이전 감지기를 끄고 새로 건다.
  // (확장프로그램을 새로고침하면 이전 감지기는 메시지를 못 보내므로, 남겨 두지 않고 항상 바꾼다)
  const previous = globalThis.__moaSelectionWatch;
  const isFirst = typeof previous?.stop !== 'function';
  if (!isFirst) previous.stop();

  let timer = 0;
  let noticeTimer = 0;
  let lastText = '';

  // ── [MOA 요약] 버튼 ──
  const host = document.createElement('div');
  host.style.setProperty('all', 'initial');
  host.style.setProperty('position', 'absolute');
  host.style.setProperty('z-index', '2147483647');
  host.style.setProperty('display', 'none');
  const shadow = host.attachShadow({ mode: 'closed' });
  // 스타일은 CSSOM(constructable stylesheet)으로 넣는다. <style> 태그는 페이지의 보안 정책(CSP)에 막힐 수 있다.
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`
    button {
      all: initial;
      box-sizing: border-box;
      display: inline-flex;
      align-items: center;
      min-height: 32px;
      padding: 4px 12px;
      border: 1px solid ${theme.accentStrong};
      border-radius: ${theme.radius};
      background: ${theme.accent};
      color: ${theme.onAccent};
      font: 600 13px/1.2 ${theme.fontFamily};
      box-shadow: ${theme.shadow};
      cursor: pointer;
      white-space: nowrap;
    }
    button:hover { filter: brightness(0.97); }
    button:focus-visible { outline: 3px solid ${theme.focusRing}; outline-offset: 2px; }
  `);
  shadow.adoptedStyleSheets = [sheet];
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = texts.button;
  button.setAttribute('aria-label', texts.buttonLabel);
  shadow.append(button);
  document.documentElement.append(host);

  const hideButton = () => {
    clearTimeout(noticeTimer);
    host.style.setProperty('display', 'none');
    button.textContent = texts.button;
  };

  /** @param {string} text */
  const showNotice = (text) => {
    button.textContent = text;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(hideButton, noticeMs);
  };

  /** 드래그한 범위의 마지막 줄 끝(오른쪽 아래)에 버튼을 놓는다. */
  const placeButton = (selection) => {
    if (!selection.rangeCount) return;
    const rects = selection.getRangeAt(selection.rangeCount - 1).getClientRects();
    const rect = rects[rects.length - 1];
    if (!rect) return;
    host.style.setProperty('display', 'block');
    const width = host.getBoundingClientRect().width;
    const maxLeft = window.scrollX + document.documentElement.clientWidth - width - buttonGap;
    const left = Math.max(window.scrollX + buttonGap, Math.min(rect.right + window.scrollX + buttonGap, maxLeft));
    host.style.setProperty('left', `${left}px`);
    host.style.setProperty('top', `${rect.bottom + window.scrollY + buttonGap}px`);
  };

  const stop = () => {
    clearTimeout(timer);
    clearTimeout(noticeTimer);
    document.removeEventListener('selectionchange', onSelectionChange);
    document.removeEventListener('keydown', onKeyDown, true);
    host.remove();
    if (globalThis.__moaSelectionWatch?.stop === stop) globalThis.__moaSelectionWatch = null;
  };

  /** @param {unknown} message */
  const sendToExtension = (message) => {
    try {
      return chrome.runtime.sendMessage(message);
    } catch {
      // 확장프로그램을 새로고침하면 이 감지기는 더 이상 메시지를 보낼 수 없으므로 멈춘다.
      console.info('[MOA] 확장프로그램이 새로고침되어 드래그 감지를 멈췄어요. 페이지를 새로고침한 뒤 MOA 아이콘을 눌러 주세요.');
      return null;
    }
  };

  const onSelected = () => {
    const selection = window.getSelection?.();
    const text = String(selection ?? '');
    // 빈 선택(다른 곳 클릭)이면 버튼만 숨긴다. 패널은 마지막으로 드래그한 글을 그대로 쓴다.
    if (!text.trim()) {
      hideButton();
      return;
    }
    placeButton(selection);
    if (text === lastText) return;
    lastText = text;
    // 웹페이지 콘솔(F12)에서도 감지 여부를 볼 수 있게 글자 수만 남긴다. (글 내용은 남기지 않는다)
    console.info(`[MOA] 드래그 감지 · ${text.length.toLocaleString('ko-KR')}자`);
    const sending = sendToExtension({ type: types.selectionChanged, text: text.slice(0, maxSendLength), length: text.length });
    if (!sending) {
      stop();
      return;
    }
    // 사이드 패널이 닫혀 있으면 받을 곳이 없어 실패한다. 버튼으로 요약할 수 있으므로 무시한다.
    sending.catch(() => {});
  };

  const onButtonClick = () => {
    const text = String(window.getSelection?.() ?? '') || lastText;
    if (!text.trim()) {
      hideButton();
      return;
    }
    console.info(`[MOA] [MOA 요약] 버튼 · ${text.length.toLocaleString('ko-KR')}자 요약 요청`);
    const sending = sendToExtension({
      type: types.summarizeSelection,
      text: text.slice(0, maxSendLength),
      length: text.length,
      title: document.title,
      url: location.href,
    });
    if (!sending) {
      showNotice(texts.reloaded);
      stop();
      return;
    }
    showNotice(texts.sent);
    sending
      .then((response) => {
        if (response?.opened) return;
        console.info('[MOA] 사이드 패널을 열지 못했어요. MOA 아이콘을 누르면 이어서 요약해요.');
        showNotice(texts.openPanel);
      })
      .catch(() => showNotice(texts.openPanel));
  };

  function onSelectionChange() {
    clearTimeout(timer);
    timer = setTimeout(onSelected, debounceMs);
  }

  function onKeyDown(event) {
    if (event.key === 'Escape') hideButton();
  }

  // 버튼을 누를 때 페이지의 선택이 풀리지 않게 한다.
  button.addEventListener('mousedown', (event) => event.preventDefault());
  button.addEventListener('click', onButtonClick);
  document.addEventListener('selectionchange', onSelectionChange);
  document.addEventListener('keydown', onKeyDown, true);
  globalThis.__moaSelectionWatch = { stop };
  if (isFirst) console.info('[MOA] 드래그 감지를 켰어요. 글을 드래그하면 옆에 [MOA 요약] 버튼이 나와요.');
  return isFirst;
}
