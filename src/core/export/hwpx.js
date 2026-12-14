/**
 * 한글(.hwpx) 파일. hwpx는 zip 안에 OWPML(XML) 파일을 담은 형식이다. (KS X 6101)
 * 공식 규격 전문 대신 공개된 hwpx 작성기(jw-hwp-core)의 최소 구성을 따랐고, 한글(Windows)에서 열리고
 * 글자 모양이 적용되는 것을 확인했다. (2026-12-14)
 * - mimetype 파일이 zip의 맨 앞에, 압축 없이 있어야 한다.
 * - 글자 모양(charPr) 0~3, 문단 모양(paraPr) 0, 스타일 0(바탕글)만 정의하고 본문이 번호로 참조한다.
 */
import { createZip } from './zip.js';
import { escapeXml, splitLines, XML_DECLARATION } from './xml.js';
import { EXPORT_LABELS, joinKeywords } from './export-document.js';

const HWPX_MIMETYPE = 'application/hwp+zip';
const HWPML = 'http://www.hancom.co.kr/hwpml';
// 한글은 루트 요소에 이 이름공간 묶음이 없으면 파일을 거부한다고 알려져 있어, 내용·머리·본문 파일에 모두 붙인다.
const HANCOM_NS = [
  `xmlns:ha="${HWPML}/2011/app"`,
  `xmlns:hp="${HWPML}/2011/paragraph"`,
  `xmlns:hp10="${HWPML}/2016/paragraph"`,
  `xmlns:hs="${HWPML}/2011/section"`,
  `xmlns:hc="${HWPML}/2011/core"`,
  `xmlns:hh="${HWPML}/2011/head"`,
  `xmlns:hhs="${HWPML}/2011/history"`,
  `xmlns:hm="${HWPML}/2011/master-page"`,
  'xmlns:hpf="http://www.hancom.co.kr/schema/2011/hpf"',
  'xmlns:dc="http://purl.org/dc/elements/1.1/"',
  'xmlns:opf="http://www.idpf.org/2007/opf/"',
  `xmlns:ooxmlchart="${HWPML}/2016/ooxmlchart"`,
  `xmlns:hwpunitchar="${HWPML}/2016/HwpUnitChar"`,
  'xmlns:epub="http://www.idpf.org/2007/ops"',
  'xmlns:config="urn:oasis:names:tc:opendocument:xmlns:config:1.0"',
].join(' ');

/** 글자 모양 번호 */
const CHAR = Object.freeze({ BODY: 0, TITLE: 1, HEADING: 2, META: 3 });
const FONT_LANGS = ['HANGUL', 'LATIN', 'HANJA', 'JAPANESE', 'OTHER', 'SYMBOL', 'USER'];
const LANG_ATTRS = ['hangul', 'latin', 'hanja', 'japanese', 'other', 'symbol', 'user'];
const PREVIEW_LENGTH = 500;

const VERSION_XML = `${XML_DECLARATION}<hv:HCFVersion xmlns:hv="${HWPML}/2011/version" tagetApplication="WORDPROCESSOR" `
  + 'major="5" minor="1" micro="0" buildNumber="1" os="1" xmlVersion="1.4" application="MOA" appVersion="1"/>';

const SETTINGS_XML = `${XML_DECLARATION}<ha:HWPApplicationSetting xmlns:ha="${HWPML}/2011/app" `
  + 'xmlns:config="urn:oasis:names:tc:opendocument:xmlns:config:1.0"><ha:CaretPosition listIDRef="0" paraIDRef="0" pos="0"/></ha:HWPApplicationSetting>';

const CONTAINER_XML = `${XML_DECLARATION}<ocf:container xmlns:ocf="urn:oasis:names:tc:opendocument:xmlns:container" `
  + 'xmlns:hpf="http://www.hancom.co.kr/schema/2011/hpf"><ocf:rootfiles>'
  + '<ocf:rootfile full-path="Contents/content.hpf" media-type="application/hwpml-package+xml"/>'
  + '<ocf:rootfile full-path="Preview/PrvText.txt" media-type="text/plain"/>'
  + '<ocf:rootfile full-path="META-INF/container.rdf" media-type="application/rdf+xml"/>'
  + '</ocf:rootfiles></ocf:container>';

const MANIFEST_XML = `${XML_DECLARATION}<odf:manifest xmlns:odf="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0"/>`;

const PKG = `${HWPML}/2016/meta/pkg#`;
const CONTAINER_RDF = `${XML_DECLARATION}<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">`
  + `<rdf:Description rdf:about=""><ns0:hasPart xmlns:ns0="${PKG}" rdf:resource="Contents/header.xml"/></rdf:Description>`
  + `<rdf:Description rdf:about="Contents/header.xml"><rdf:type rdf:resource="${PKG}HeaderFile"/></rdf:Description>`
  + `<rdf:Description rdf:about=""><ns0:hasPart xmlns:ns0="${PKG}" rdf:resource="Contents/section0.xml"/></rdf:Description>`
  + `<rdf:Description rdf:about="Contents/section0.xml"><rdf:type rdf:resource="${PKG}SectionFile"/></rdf:Description>`
  + `<rdf:Description rdf:about=""><rdf:type rdf:resource="${PKG}Document"/></rdf:Description>`
  + '</rdf:RDF>';

/**
 * 일곱 언어 칸에 같은 값을 넣는 속성 묶음. (예: hangul="100" latin="100" …)
 * @param {string} tag
 * @param {number} value
 * @returns {string}
 */
function perLanguage(tag, value) {
  return `<hh:${tag} ${LANG_ATTRS.map((lang) => `${lang}="${value}"`).join(' ')}/>`;
}

/**
 * 글자 모양. 크기(height)는 1/100pt 단위다. (1000 = 10pt)
 * @param {number} id
 * @param {{ size: number, bold?: boolean, color?: string }} style
 * @returns {string}
 */
function charPr(id, { size, bold = false, color = '#000000' }) {
  return `<hh:charPr id="${id}" height="${size * 100}" textColor="${color}" shadeColor="none" useFontSpace="0" useKerning="0" symMark="NONE" borderFillIDRef="0">`
    + perLanguage('fontRef', 0) + perLanguage('ratio', 100) + perLanguage('spacing', 0)
    + perLanguage('relSz', 100) + perLanguage('offset', 0)
    + (bold ? '<hh:bold/>' : '')
    + '<hh:underline type="NONE" shape="SOLID" color="#000000"/><hh:strikeout shape="NONE" color="#000000"/>'
    + '<hh:outline type="NONE"/><hh:shadow type="NONE" color="#B2B2B2" offsetX="10" offsetY="10"/>'
    + '</hh:charPr>';
}

const FONTFACES = `<hh:fontfaces itemCnt="${FONT_LANGS.length}">${FONT_LANGS.map((lang) => `<hh:fontface lang="${lang}" fontCnt="1">`
  + '<hh:font id="0" face="함초롬돋움" type="TTF" isEmbedded="0"><hh:typeInfo familyType="FCAT_GOTHIC" weight="6" proportion="4" '
  + 'contrast="0" strokeVariation="1" armStyle="1" letterform="1" midline="1" xHeight="1"/></hh:font></hh:fontface>').join('')}</hh:fontfaces>`;

const BORDER_NONE = (side) => `<hh:${side} type="NONE" width="0.12 mm" color="#000000"/>`;
const BORDER_FILLS = '<hh:borderFills itemCnt="1"><hh:borderFill id="0" threeD="0" shadow="0" centerLine="NONE" breakCellSeparateLine="0">'
  + '<hh:slash type="NONE"/><hh:backSlash type="NONE"/>'
  + ['leftBorder', 'rightBorder', 'topBorder', 'bottomBorder'].map(BORDER_NONE).join('')
  + '</hh:borderFill></hh:borderFills>';

const CHAR_PROPERTIES = '<hh:charProperties itemCnt="4">'
  + charPr(CHAR.BODY, { size: 10 })
  + charPr(CHAR.TITLE, { size: 16, bold: true })
  + charPr(CHAR.HEADING, { size: 11, bold: true })
  + charPr(CHAR.META, { size: 9, color: '#666666' })
  + '</hh:charProperties>';

const TAB_PROPERTIES = '<hh:tabProperties itemCnt="1"><hh:tabPr id="0" autoTabLeft="0" autoTabRight="0"/></hh:tabProperties>';

const HWP_UNIT = (name) => `<hc:${name} value="0" unit="HWPUNIT"/>`;
const PARA_PROPERTIES = '<hh:paraProperties itemCnt="1"><hh:paraPr id="0" tabPrIDRef="0" condense="0" fontLineHeight="0" '
  + 'snapToGrid="1" suppressLineNumbers="0" checked="0" textDir="LTR">'
  + '<hh:align horizontal="LEFT" vertical="BASELINE"/><hh:heading type="NONE" idRef="0" level="0"/>'
  + '<hh:breakSetting breakLatinWord="KEEP_WORD" breakNonLatinWord="KEEP_WORD" widowOrphan="0" keepWithNext="0" '
  + 'keepLines="0" pageBreakBefore="0" lineWrap="BREAK"/><hh:autoSpacing eAsianEng="0" eAsianNum="0"/>'
  + `<hh:margin>${['intent', 'left', 'right', 'prev', 'next'].map(HWP_UNIT).join('')}</hh:margin>`
  + '<hh:lineSpacing type="PERCENT" value="160" unit="HWPUNIT"/></hh:paraPr></hh:paraProperties>';

const STYLES = '<hh:styles itemCnt="1"><hh:style id="0" type="PARA" name="바탕글" engName="Normal" '
  + 'paraPrIDRef="0" charPrIDRef="0" nextStyleIDRef="0" langID="1042" lockForm="0"/></hh:styles>';

const HEADER_XML = `${XML_DECLARATION}<hh:head ${HANCOM_NS} version="1.4" secCnt="1">`
  + '<hh:beginNum page="1" footnote="1" endnote="1" pic="1" tbl="1" equation="1"/>'
  + `<hh:refList>${FONTFACES}${BORDER_FILLS}${CHAR_PROPERTIES}${TAB_PROPERTIES}${PARA_PROPERTIES}${STYLES}</hh:refList>`
  + '</hh:head>';

/**
 * @param {string} title
 * @param {string} language
 * @returns {string}
 */
function buildContentHpf(title, language) {
  return `${XML_DECLARATION}<opf:package ${HANCOM_NS} version="" unique-identifier="" id="">`
    + `<opf:metadata><opf:title>${escapeXml(title)}</opf:title><opf:language>${escapeXml(language)}</opf:language>`
    + '<opf:meta name="creator" content="text">MOA</opf:meta></opf:metadata>'
    + '<opf:manifest><opf:item id="header" href="Contents/header.xml" media-type="application/xml"/>'
    + '<opf:item id="section0" href="Contents/section0.xml" media-type="application/xml"/>'
    + '<opf:item id="settings" href="settings.xml" media-type="application/xml"/></opf:manifest>'
    + '<opf:spine><opf:itemref idref="header" linear="yes"/><opf:itemref idref="section0" linear="yes"/></opf:spine>'
    + '</opf:package>';
}

/**
 * 문단들. 글 안의 줄바꿈마다 새 문단을 만든다. (빈 줄은 빈 문단)
 * @param {string} text
 * @param {number} charId
 * @returns {string}
 */
function paragraphs(text, charId) {
  return splitLines(text).map((line) => '<hp:p paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">'
    + `<hp:run charPrIDRef="${charId}"><hp:t>${escapeXml(line)}</hp:t></hp:run></hp:p>`).join('');
}

/** 항목 사이를 띄우는 빈 문단 */
const BLANK = paragraphs('', CHAR.BODY);

/**
 * @param {import('./export-document.js').ExportDocument} doc
 * @returns {string}
 */
export function buildSectionXml(doc) {
  const block = (label, text) => BLANK + paragraphs(label, CHAR.HEADING) + paragraphs(text.trim(), CHAR.BODY);
  const body = [
    paragraphs(doc.title, CHAR.TITLE),
    ...doc.meta.map((entry) => paragraphs(`${entry.label}: ${entry.value}`, CHAR.META)),
    ...doc.sections.map((section) => block(section.label, section.text)),
    doc.keywords.length > 0 ? block(EXPORT_LABELS.keywords, joinKeywords(doc.keywords)) : '',
    doc.note.trim() ? block(EXPORT_LABELS.note, doc.note) : '',
  ];
  return `${XML_DECLARATION}<hs:sec ${HANCOM_NS}>${body.join('')}</hs:sec>`;
}

/**
 * 파일 탐색기 미리 보기에 쓰이는 앞부분 글
 * @param {import('./export-document.js').ExportDocument} doc
 * @returns {string}
 */
function buildPreviewText(doc) {
  const text = [doc.title, ...doc.sections.map((section) => `${section.label}: ${section.text}`)].join('\n');
  return [...text].slice(0, PREVIEW_LENGTH).join('');
}

/**
 * @param {import('./export-document.js').ExportDocument} doc
 * @param {Date} now
 * @returns {Uint8Array}
 */
export function toHwpx(doc, now) {
  return createZip([
    { name: 'mimetype', data: HWPX_MIMETYPE },
    { name: 'version.xml', data: VERSION_XML },
    { name: 'settings.xml', data: SETTINGS_XML },
    { name: 'Contents/content.hpf', data: buildContentHpf(doc.title, doc.language) },
    { name: 'Contents/header.xml', data: HEADER_XML },
    { name: 'Contents/section0.xml', data: buildSectionXml(doc) },
    { name: 'META-INF/container.xml', data: CONTAINER_XML },
    { name: 'META-INF/container.rdf', data: CONTAINER_RDF },
    { name: 'META-INF/manifest.xml', data: MANIFEST_XML },
    { name: 'Preview/PrvText.txt', data: buildPreviewText(doc) },
  ], now);
}
