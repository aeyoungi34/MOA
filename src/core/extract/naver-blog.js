/**
 * 네이버 블로그 본문 추출의 판단 부분. DOM과 chrome.*을 모르는 순수 함수.
 * 페이지 안에서 실제로 읽는 일은 content/read-naver-blog.js가 하고, 그 결과를 여기서 확인하고 다듬는다.
 *
 * 2026-12-13 실제 페이지로 확인한 구조:
 * - PC판(blog.naver.com): 본문이 같은 주소의 iframe(#mainFrame, PostView.naver) 안에 있다.
 * - 모바일판(m.blog.naver.com): iframe 없이 바깥 페이지에 본문이 있다.
 * - 둘 다 제목은 .se-documentTitle .se-title-text, 본문은 .se-main-container 안의 .se-module-text 문단이다.
 * - 제목 영역에는 작성자·날짜도 있으므로 제목 글자(.se-title-text)만 쓴다.
 * - #postViewArea(구버전 에디터)는 확인할 글을 찾지 못해, 스마트에디터 본문이 없을 때만 쓰는 예비 경로로 둔다.
 */
import { normalizeText } from './text.js';

/** 페이지 함수에 인자로 넘기는 위치 목록. 선택자는 이곳에서만 정한다. */
export const NAVER_BLOG_SELECTORS = Object.freeze({
  frame: '#mainFrame',
  title: '.se-documentTitle .se-title-text',
  body: '.se-main-container',
  paragraphs: '.se-module-text',
  legacyBody: '#postViewArea',
  images: 'img',
});

export const NAVER_BLOG_ERRORS = Object.freeze({
  NO_BODY: 'naver-no-body',
  LOADING: 'naver-loading',
  TOO_SHORT: 'naver-too-short',
  PHOTO_ONLY: 'naver-photo-only',
});

const HOSTS = Object.freeze({ 'blog.naver.com': 'desktop', 'm.blog.naver.com': 'mobile' });
/** 바깥 페이지 제목 끝에 붙는 사이트 이름 (예: "글 제목 : 네이버 블로그") */
const SITE_TITLE_SUFFIX = /\s*:\s*네이버 블로그\s*$/;

/**
 * @param {unknown} url
 * @returns {'desktop' | 'mobile' | null} 네이버 블로그가 아니면 null
 */
export function detectNaverBlog(url) {
  if (typeof url !== 'string') return null;
  try {
    const { protocol, hostname } = new URL(url);
    if (protocol !== 'https:' && protocol !== 'http:') return null;
    return HOSTS[hostname] ?? null;
  } catch {
    return null;
  }
}

/**
 * @typedef {Object} NaverBlogRaw  content/read-naver-blog.js가 돌려주는 값
 * @property {'none' | 'ok' | 'loading' | 'blocked'} frameState  #mainFrame 상태 (모바일은 none)
 * @property {'smarteditor' | 'legacy' | 'none'} bodyKind
 * @property {string} title
 * @property {string} documentTitle
 * @property {string[]} paragraphs
 * @property {number} imageCount
 * @property {string} selectionText
 */

/**
 * @typedef {{ ok: true, title: string, pageText: string, selectionText: string, stats: { paragraphs: number, images: number, bodyLength: number, bodyKind: string } }
 *   | { ok: false, error: string, detail: string }} NaverBlogResult
 */

/**
 * 페이지에서 읽어 온 값(외부 입력)을 확인하고 요약할 글로 만든다. 글은 "제목 + 빈 줄 + 본문"이다.
 * @param {unknown} raw
 * @param {{ minLength: number }} limits 본문이 이보다 짧으면 요약하지 않는다 (prd.md F-103)
 * @returns {NaverBlogResult}
 */
export function buildNaverBlogSource(raw, { minLength }) {
  const data = raw && typeof raw === 'object' ? raw : {};
  if (data.frameState === 'loading') return { ok: false, error: NAVER_BLOG_ERRORS.LOADING, detail: '본문 iframe을 불러오는 중' };
  if (data.frameState === 'blocked') return { ok: false, error: NAVER_BLOG_ERRORS.NO_BODY, detail: '본문 iframe에 접근할 수 없음' };
  if (data.bodyKind !== 'smarteditor' && data.bodyKind !== 'legacy') {
    return { ok: false, error: NAVER_BLOG_ERRORS.NO_BODY, detail: '본문 영역 없음 (비공개, 삭제, 글 목록 화면 등)' };
  }

  const paragraphs = Array.isArray(data.paragraphs) ? data.paragraphs.map(normalizeText).filter(Boolean) : [];
  const body = paragraphs.join('\n\n');
  const images = Number.isInteger(data.imageCount) && data.imageCount > 0 ? data.imageCount : 0;
  const stats = { paragraphs: paragraphs.length, images, bodyLength: body.length, bodyKind: data.bodyKind };
  if (body.length < minLength) {
    return {
      ok: false,
      error: images > 0 ? NAVER_BLOG_ERRORS.PHOTO_ONLY : NAVER_BLOG_ERRORS.TOO_SHORT,
      detail: `본문 ${body.length}자, 사진 ${images}개`,
    };
  }

  const title = normalizeText(data.title).replace(/\n+/g, ' ')
    || normalizeText(data.documentTitle).replace(SITE_TITLE_SUFFIX, '');
  return {
    ok: true,
    title,
    pageText: title ? `${title}\n\n${body}` : body,
    selectionText: normalizeText(data.selectionText),
    stats,
  };
}
