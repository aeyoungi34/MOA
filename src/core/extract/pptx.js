/**
 * PowerPoint(.pptx)에서 슬라이드 순서대로 글을 꺼낸다. 외부 라이브러리 없이 zip.js와 XML 해석으로 한다.
 *
 * 구조 (Office Open XML):
 * - ppt/presentation.xml의 <p:sldIdLst>가 슬라이드 순서를 정한다. 파일 이름(slide10이 slide2보다 앞)으로 정하지 않는다.
 * - 각 <p:sldId>의 r:id를 ppt/_rels/presentation.xml.rels에서 찾아 슬라이드 파일 경로를 얻는다.
 * - 발표자 노트는 슬라이드의 .rels에서 notesSlide 관계로 찾는다.
 * - 글은 <a:p>(문단) 안의 <a:t>에 있다. 쪽 번호·날짜·바닥글 자리는 뺀다.
 *
 * XML 해석은 부르는 쪽이 parseXml로 넘긴다. (core는 DOM을 직접 쓰지 않는다. 사이드 패널은 DOMParser를 XML 모드로 넘긴다)
 * 요소 이름은 접두사 없는 이름(localName)으로 찾는다. Strict 형식 파일은 이름공간 주소가 달라서다.
 */
import { looksLikeZip, readZipDirectory, readZipEntry, ZipError, ZIP_ERRORS } from './zip.js';

export const PPTX_ERRORS = Object.freeze({
  ...ZIP_ERRORS,
  /** 옛 Office 형식(CFB)으로 감싼 파일. .pptx라면 비밀번호가 걸린 파일이다. */
  OFFICE_LEGACY_CONTAINER: 'office-legacy-container',
  NOT_PPTX: 'not-pptx',
  TOO_MANY_SLIDES: 'too-many-slides',
});

/** 옛 Office 파일(.ppt, 암호가 걸린 .pptx)의 첫 8바이트 */
const CFB_SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const PRESENTATION_PART = 'ppt/presentation.xml';
const PRESENTATION_RELS = 'ppt/_rels/presentation.xml.rels';
/** 요약에 필요 없는 자리 표시 칸 (쪽 번호, 날짜, 바닥글, 머리글, 노트의 슬라이드 그림) */
const SKIPPED_PLACEHOLDERS = new Set(['sldNum', 'dt', 'ftr', 'hdr', 'sldImg']);

/**
 * @typedef {Object} SlideText
 * @property {number} number  발표 순서 (1부터)
 * @property {boolean} hidden 숨긴 슬라이드인지
 * @property {string[]} lines 슬라이드 글 (문단마다 한 줄)
 * @property {string[]} notes 발표자 노트 (문단마다 한 줄)
 */

/**
 * @typedef {Object} PptxLimits
 * @property {number} maxSlides
 * @property {number} maxXmlBytes 압축을 푼 XML 합계 한도
 */

/**
 * @param {Uint8Array} bytes
 * @returns {boolean}
 */
function looksLikeOfficeLegacy(bytes) {
  return bytes.length >= CFB_SIGNATURE.length && CFB_SIGNATURE.every((value, index) => bytes[index] === value);
}

/**
 * @param {Element | Document} root
 * @param {string} localName
 * @returns {Element[]}
 */
function findAll(root, localName) {
  return Array.from(root.getElementsByTagName('*')).filter((element) => element.localName === localName);
}

/**
 * 관계 id 속성(r:id)을 읽는다. 이름공간과 상관없이 접두사가 있는 id 속성을 찾는다.
 * @param {Element} element
 * @returns {string}
 */
function readRelationshipId(element) {
  const attribute = Array.from(element.attributes).find((attr) => attr.localName === 'id' && attr.namespaceURI);
  return attribute?.value ?? '';
}

/**
 * 관계 파일의 Target을 zip 안 경로로 바꾼다.
 * @param {string} baseDir 관계 파일이 가리키는 기준 폴더 (예: "ppt/")
 * @param {string} target  예: "slides/slide1.xml", "../notesSlides/notesSlide1.xml", "/ppt/slides/slide1.xml"
 * @returns {string}
 */
export function resolvePartPath(baseDir, target) {
  const joined = target.startsWith('/') ? target.slice(1) : `${baseDir}${target}`;
  const parts = [];
  for (const part of joined.split('/')) {
    if (part === '..') parts.pop();
    else if (part && part !== '.') parts.push(part);
  }
  return parts.join('/');
}

/**
 * @param {string} partPath 예: "ppt/slides/slide1.xml"
 * @returns {string} 예: "ppt/slides/_rels/slide1.xml.rels"
 */
function relsPathOf(partPath) {
  const slash = partPath.lastIndexOf('/');
  return `${partPath.slice(0, slash + 1)}_rels/${partPath.slice(slash + 1)}.rels`;
}

/**
 * 문단별 글을 꺼낸다. 쪽 번호·날짜 같은 자리 표시 칸은 뺀다.
 * @param {Document} doc
 * @returns {string[]}
 */
export function readParagraphLines(doc) {
  const skippedShapes = new Set(findAll(doc, 'sp').filter((shape) => {
    const placeholder = findAll(shape, 'ph')[0];
    return placeholder && SKIPPED_PLACEHOLDERS.has(placeholder.getAttribute('type'));
  }));
  const isInSkippedShape = (node) => {
    for (let current = node.parentNode; current; current = current.parentNode) {
      if (skippedShapes.has(current)) return true;
    }
    return false;
  };
  return findAll(doc, 'p')
    // <p:...>가 아니라 DrawingML 문단(<a:p>)만. 문단 안에 <a:t>가 있는 것만 글로 본다.
    .filter((paragraph) => findAll(paragraph, 't').length > 0 && !isInSkippedShape(paragraph))
    .map((paragraph) => findAll(paragraph, 't').map((text) => text.textContent ?? '').join('').trim())
    .filter(Boolean);
}

/**
 * 슬라이드 글을 하나의 글로 합친다.
 * 형식: "슬라이드 1: 첫 줄\n다음 줄\n노트: 노트 글" (슬라이드 사이에는 빈 줄). 글이 없는 슬라이드는 건너뛰고 번호는 원래대로 둔다.
 * @param {SlideText[]} slides
 * @param {{ slide: (number: number, hidden: boolean) => string, notes: string }} labels 화면 문구 (messages.js)
 * @returns {string}
 */
export function formatSlides(slides, labels) {
  return slides
    .filter((slide) => slide.lines.length > 0 || slide.notes.length > 0)
    .map((slide) => {
      const body = slide.lines.length > 0 ? slide.lines.join('\n') : '';
      const notes = slide.notes.length > 0 ? `\n${labels.notes} ${slide.notes.join('\n')}` : '';
      return `${labels.slide(slide.number, slide.hidden)} ${body}${notes}`.trim();
    })
    .join('\n\n');
}

/**
 * @param {Uint8Array} bytes
 * @param {Object} options
 * @param {(text: string) => Document | null} options.parseXml XML을 해석해 Document로. 실패하면 null
 * @param {PptxLimits} options.limits
 * @param {boolean} options.includeNotes
 * @returns {Promise<{ ok: true, slides: SlideText[] } | { ok: false, code: string, detail: string }>}
 */
export async function extractPptxSlides(bytes, { parseXml, limits, includeNotes }) {
  if (looksLikeOfficeLegacy(bytes)) return { ok: false, code: PPTX_ERRORS.OFFICE_LEGACY_CONTAINER, detail: '옛 Office 형식' };
  if (!looksLikeZip(bytes)) return { ok: false, code: PPTX_ERRORS.NOT_ZIP, detail: 'zip이 아님' };

  let xmlBudget = limits.maxXmlBytes;
  const decoder = new TextDecoder('utf-8');
  try {
    const entries = readZipDirectory(bytes);
    /** @param {string} path @returns {Promise<Document | null>} 없으면 null */
    const readXml = async (path) => {
      const entry = entries.get(path);
      if (!entry) return null;
      const data = await readZipEntry(bytes, entry, xmlBudget);
      xmlBudget -= data.length;
      const doc = parseXml(decoder.decode(data));
      if (!doc) throw new ZipError(ZIP_ERRORS.CORRUPT, `XML 해석 실패: ${path}`);
      return doc;
    };
    /** @param {string} partPath @returns {Promise<Map<string, { target: string, type: string }>>} */
    const readRelations = async (partPath) => {
      const doc = await readXml(relsPathOf(partPath));
      const relations = new Map();
      for (const relation of doc ? findAll(doc, 'Relationship') : []) {
        if (relation.getAttribute('TargetMode') === 'External') continue;
        relations.set(relation.getAttribute('Id') ?? '', { target: relation.getAttribute('Target') ?? '', type: relation.getAttribute('Type') ?? '' });
      }
      return relations;
    };

    const presentation = await readXml(PRESENTATION_PART);
    if (!presentation || !entries.has(PRESENTATION_RELS)) return { ok: false, code: PPTX_ERRORS.NOT_PPTX, detail: 'presentation.xml 없음' };
    const slideIds = findAll(presentation, 'sldId').map(readRelationshipId).filter(Boolean);
    if (slideIds.length > limits.maxSlides) {
      return { ok: false, code: PPTX_ERRORS.TOO_MANY_SLIDES, detail: `슬라이드 ${slideIds.length}장` };
    }
    const presentationRelations = await readRelations(PRESENTATION_PART);

    const slides = [];
    for (const [index, relationId] of slideIds.entries()) {
      const relation = presentationRelations.get(relationId);
      if (!relation) continue;
      const slidePath = resolvePartPath('ppt/', relation.target);
      const slideDoc = await readXml(slidePath);
      if (!slideDoc) continue;
      let notes = [];
      if (includeNotes) {
        const notesRelation = [...(await readRelations(slidePath)).values()].find((item) => item.type.endsWith('/notesSlide'));
        const notesDoc = notesRelation ? await readXml(resolvePartPath(slidePath.slice(0, slidePath.lastIndexOf('/') + 1), notesRelation.target)) : null;
        notes = notesDoc ? readParagraphLines(notesDoc) : [];
      }
      slides.push({
        number: index + 1,
        hidden: slideDoc.documentElement?.getAttribute('show') === '0',
        lines: readParagraphLines(slideDoc),
        notes,
      });
    }
    return { ok: true, slides };
  } catch (error) {
    if (error instanceof ZipError) return { ok: false, code: error.code, detail: error.message };
    return { ok: false, code: ZIP_ERRORS.CORRUPT, detail: error?.name ?? 'unknown' };
  }
}
