/**
 * Word(.docx) 파일. docx는 zip 안에 WordprocessingML(XML) 파일 몇 개를 담은 형식이다. (ECMA-376)
 * 꼭 필요한 부분만 만든다: 내용 목록, 관계, 본문, 스타일.
 * 제목과 항목 이름에 Word의 '제목'·'제목 1' 스타일을 써서, Word의 탐색 창에서 항목으로 이동할 수 있다.
 */
import { createZip } from './zip.js';
import { escapeXml, splitLines, XML_DECLARATION } from './xml.js';
import { EXPORT_LABELS, joinKeywords } from './export-document.js';

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const REL_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const OFFICE_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
// 한글 글자가 윈도와 맥 Word에서 모두 자연스럽게 보이는 기본 글꼴
const DOC_FONT = 'Malgun Gothic';

const CONTENT_TYPES = `${XML_DECLARATION}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
  + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
  + '<Default Extension="xml" ContentType="application/xml"/>'
  + '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
  + '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>'
  + '</Types>';

const ROOT_RELS = `${XML_DECLARATION}<Relationships xmlns="${REL_NS}">`
  + `<Relationship Id="rId1" Type="${OFFICE_REL}/officeDocument" Target="word/document.xml"/>`
  + '</Relationships>';

const DOCUMENT_RELS = `${XML_DECLARATION}<Relationships xmlns="${REL_NS}">`
  + `<Relationship Id="rId1" Type="${OFFICE_REL}/styles" Target="styles.xml"/>`
  + '</Relationships>';

/** 글자 크기는 반 포인트 단위다. (22 = 11pt) */
const STYLES = `${XML_DECLARATION}<w:styles xmlns:w="${W_NS}">`
  + '<w:docDefaults><w:rPrDefault><w:rPr>'
  + `<w:rFonts w:ascii="${DOC_FONT}" w:hAnsi="${DOC_FONT}" w:eastAsia="${DOC_FONT}" w:cs="${DOC_FONT}"/>`
  + '<w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="ko-KR" w:eastAsia="ko-KR"/>'
  + '</w:rPr></w:rPrDefault>'
  + '<w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="300" w:lineRule="auto"/></w:pPr></w:pPrDefault>'
  + '</w:docDefaults>'
  + '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>'
  + '<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>'
  + '<w:pPr><w:spacing w:after="200"/></w:pPr><w:rPr><w:b/><w:sz w:val="36"/><w:szCs w:val="36"/></w:rPr></w:style>'
  + '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>'
  + '<w:pPr><w:keepNext/><w:spacing w:before="280" w:after="80"/><w:outlineLvl w:val="0"/></w:pPr>'
  + '<w:rPr><w:b/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr></w:style>'
  + '<w:style w:type="paragraph" w:styleId="Meta"><w:name w:val="MOA Meta"/><w:basedOn w:val="Normal"/><w:qFormat/>'
  + '<w:pPr><w:spacing w:after="40"/></w:pPr><w:rPr><w:color w:val="666666"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:style>'
  + '</w:styles>';

// A4 용지, 여백 2.54cm (단위: 1/20pt)
const SECTION_PROPS = '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>'
  + '<w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr>';

/**
 * 문단 하나. 글 안의 줄바꿈은 같은 문단 안의 줄바꿈(<w:br/>)으로 넣는다.
 * @param {string} text
 * @param {string} [styleId]
 * @returns {string}
 */
function paragraph(text, styleId) {
  const props = styleId ? `<w:pPr><w:pStyle w:val="${styleId}"/></w:pPr>` : '';
  const runs = splitLines(text)
    .map((line, index) => `${index > 0 ? '<w:br/>' : ''}<w:t xml:space="preserve">${escapeXml(line)}</w:t>`)
    .join('');
  return `<w:p>${props}<w:r>${runs}</w:r></w:p>`;
}

/**
 * @param {import('./export-document.js').ExportDocument} doc
 * @returns {string}
 */
export function buildDocumentXml(doc) {
  const body = [
    paragraph(doc.title, 'Title'),
    ...doc.meta.map((entry) => paragraph(`${entry.label}: ${entry.value}`, 'Meta')),
    ...doc.sections.flatMap((section) => [paragraph(section.label, 'Heading1'), paragraph(section.text.trim())]),
    ...(doc.keywords.length > 0 ? [paragraph(EXPORT_LABELS.keywords, 'Heading1'), paragraph(joinKeywords(doc.keywords))] : []),
    ...(doc.note.trim() ? [paragraph(EXPORT_LABELS.note, 'Heading1'), paragraph(doc.note.trim())] : []),
  ];
  return `${XML_DECLARATION}<w:document xmlns:w="${W_NS}"><w:body>${body.join('')}${SECTION_PROPS}</w:body></w:document>`;
}

/**
 * @param {import('./export-document.js').ExportDocument} doc
 * @param {Date} now
 * @returns {Uint8Array}
 */
export function toDocx(doc, now) {
  return createZip([
    { name: '[Content_Types].xml', data: CONTENT_TYPES },
    { name: '_rels/.rels', data: ROOT_RELS },
    { name: 'word/document.xml', data: buildDocumentXml(doc) },
    { name: 'word/_rels/document.xml.rels', data: DOCUMENT_RELS },
    { name: 'word/styles.xml', data: STYLES },
  ], now);
}
