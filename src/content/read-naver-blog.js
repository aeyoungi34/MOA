/**
 * 네이버 블로그 탭 안에서 실행되는 함수. chrome.scripting.executeScript({ func, args })로 넣는다.
 * Chrome이 이 함수의 소스만 복사해 페이지에서 실행하므로, 바깥 변수나 import를 쓰면 안 된다.
 * 무엇을 읽을지(선택자)는 core/extract/naver-blog.js가 정해 인자로 넘기고, 이 함수는 글자만 꺼내 돌려준다.
 *
 * PC판은 본문이 같은 주소의 iframe(#mainFrame) 안에 있다. 함수는 바깥 페이지에서만 실행하고,
 * 같은 주소끼리는 서로의 문서를 읽을 수 있으므로 iframe 안 문서(contentDocument)를 직접 읽는다.
 * (주입 대상을 모든 iframe으로 넓히지 않기 위해서다)
 *
 * @param {{ frame: string, title: string, body: string, paragraphs: string, legacyBody: string, images: string }} selectors
 * @returns {import('../core/extract/naver-blog.js').NaverBlogRaw}
 */
export function readNaverBlog(selectors) {
  const readText = (element) => (element && typeof element.innerText === 'string' ? element.innerText : '');
  const empty = { bodyKind: 'none', title: '', documentTitle: document.title || '', paragraphs: [], imageCount: 0, selectionText: '' };

  let doc = document;
  let frameState = 'none';
  const frame = document.querySelector(selectors.frame);
  if (frame) {
    // 다른 주소의 iframe이면 contentDocument가 null이다.
    const inner = frame.contentDocument;
    if (!inner) return { ...empty, frameState: 'blocked' };
    if (inner.URL === 'about:blank' || inner.readyState === 'loading') return { ...empty, frameState: 'loading' };
    doc = inner;
    frameState = 'ok';
  }

  const body = doc.querySelector(selectors.body);
  const legacy = body ? null : doc.querySelector(selectors.legacyBody);
  const root = body ?? legacy;
  const paragraphs = body
    ? Array.from(body.querySelectorAll(selectors.paragraphs), readText)
    : [readText(legacy)].filter(Boolean);
  const selection = doc.getSelection ? String(doc.getSelection() ?? '') : '';

  return {
    frameState,
    bodyKind: body ? 'smarteditor' : legacy ? 'legacy' : 'none',
    title: readText(doc.querySelector(selectors.title)),
    documentTitle: document.title || doc.title || '',
    paragraphs,
    imageCount: root ? root.querySelectorAll(selectors.images).length : 0,
    selectionText: selection,
  };
}
