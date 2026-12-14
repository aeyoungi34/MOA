/**
 * 사이드 패널의 작은 선 아이콘. 외부 이미지를 불러오지 않고 SVG 요소를 DOM으로 만든다.
 * 색은 글자색(currentColor)을 따라가서 테마가 바뀌어도 그대로 맞는다.
 */
const SVG_NS = 'http://www.w3.org/2000/svg';

/** 24×24 칸 기준의 선 모양. */
const ICON_PATHS = Object.freeze({
  // 브라우저 창: 바깥 틀, 주소 막대 선, 점 두 개
  page: ['M4 5h16v14H4z', 'M4 9h16', 'M7 7h.01', 'M9.5 7h.01'],
  // 문서: 접힌 모서리가 있는 종이
  file: ['M7 3h7l5 5v13H7z', 'M14 3v5h5'],
  // 올리기: 위 화살표와 바닥 선
  upload: ['M12 15V5', 'M8 9l4-4 4 4', 'M5 19h14'],
});

/**
 * @param {keyof typeof ICON_PATHS} name
 * @param {number} [size]
 * @returns {SVGSVGElement}
 */
export function createIcon(name, size = 20) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.8');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  // 장식 아이콘이라 화면 읽기 프로그램은 건너뛴다. (옆 글자가 뜻을 알려 준다)
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  for (const d of ICON_PATHS[name]) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return /** @type {SVGSVGElement} */ (svg);
}
