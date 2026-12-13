/**
 * 요약 형식의 단일 출처. 요약 생성(스키마·프롬프트 조각), 화면 표시, 내보내기가 모두 이 정의를 쓴다.
 */
import { KEYWORD_COUNT } from './constants.js';

/**
 * @typedef {Object} FormatSection
 * @property {string} key         저장과 AI 출력에 쓰는 키
 * @property {string} label       화면에 보이는 이름
 * @property {string} instruction AI에게 주는 항목 설명 (영어 지시문이 작은 모델에서 더 안정적이다)
 */

/**
 * @typedef {Object} SummaryFormat
 * @property {string} id
 * @property {string} label
 * @property {string} description 형식 선택 화면의 설명
 * @property {string} tone        칩 색 이름 (constants.js TONES)
 * @property {string} instruction 형식 전체에 대한 AI 지시
 * @property {FormatSection[]} sections
 */

/** @type {readonly SummaryFormat[]} */
export const FORMATS = Object.freeze([
  {
    id: 'short',
    label: '짧은글',
    description: '주장 한 줄 요약',
    tone: 'yellow',
    instruction: 'A short piece of writing. Capture its single main claim.',
    sections: [{ key: 'claim', label: '주장', instruction: 'The main claim in one sentence.' }],
  },
  {
    id: 'long',
    label: '긴글',
    description: '서론 · 본론 · 결론',
    tone: 'lilac',
    instruction: 'A long essay or article. Follow its argument from start to end.',
    sections: [
      { key: 'intro', label: '서론', instruction: 'What the author wants to say (the main point), 1-2 sentences.' },
      { key: 'body', label: '본론', instruction: 'The key reasons and evidence, 1-3 sentences.' },
      { key: 'conclusion', label: '결론', instruction: 'The conclusion or proposal, 1-2 sentences.' },
    ],
  },
  {
    id: 'news',
    label: '뉴스',
    description: '제목 · 사건(육하원칙)',
    tone: 'green',
    instruction: 'A news article. Extract the event using the 5W1H.',
    sections: [
      { key: 'headline', label: '제목', instruction: 'A one-line headline for the event.' },
      { key: 'who', label: '누가', instruction: 'Who is involved.' },
      { key: 'when', label: '언제', instruction: 'When it happened.' },
      { key: 'where', label: '어디서', instruction: 'Where it happened.' },
      { key: 'what', label: '무엇을', instruction: 'What happened.' },
      { key: 'how', label: '어떻게', instruction: 'How it happened.' },
      { key: 'why', label: '왜', instruction: 'Why it happened.' },
    ],
  },
  {
    id: 'report',
    label: '업무 보고서',
    description: '주제 · 인과관계 · 결과',
    tone: 'pink',
    instruction: 'A work report. Show the topic, the cause and effect, and the outcome.',
    sections: [
      { key: 'topic', label: '주제', instruction: 'The topic of the report.' },
      { key: 'causality', label: '인과관계', instruction: 'The causes and their effects, 1-3 sentences.' },
      { key: 'result', label: '결과', instruction: 'The result, decision, or proposal.' },
    ],
  },
  {
    id: 'minutes',
    label: '회의록',
    description: '주제 · 발언자 · 주장 · 근거',
    tone: 'blue',
    instruction: 'Meeting minutes. Record who argued what and why.',
    sections: [
      { key: 'topic', label: '주제', instruction: 'The meeting topic.' },
      { key: 'speaker', label: '발언자', instruction: 'The speakers named in the text.' },
      { key: 'claim', label: '주장', instruction: 'The main claims made.' },
      { key: 'evidence', label: '근거', instruction: 'The reasons given for the claims.' },
    ],
  },
]);

export const DEFAULT_FORMAT_ID = 'long';

/**
 * 원문에서 찾을 수 없는 항목에 채우는 문구 (prd.md F-204). 요약 언어별로 둔다.
 * @type {Readonly<Record<string, string>>}
 */
export const NOT_FOUND_TEXTS = Object.freeze({
  ko: '원문에서 확인되지 않음',
  en: 'Not stated in the source',
});

/** 화면에 보이는 기본 문구 */
export const NOT_FOUND_TEXT = NOT_FOUND_TEXTS.ko;

/**
 * @param {string} language
 * @returns {string}
 */
export function getNotFoundText(language) {
  return NOT_FOUND_TEXTS[language] ?? NOT_FOUND_TEXTS.ko;
}

/**
 * AI를 쓸 수 없을 때 요약 없이 저장한 원문 (prd.md F-906, 2026-12-13 사용자 결정).
 * 요약 형식이 아니므로 FORMATS에 넣지 않는다: 형식 고르기, AI 스키마, 마지막 형식 저장에 나오지 않는다.
 * 저장과 화면 표시에서만 findStoredFormat으로 찾는다.
 * @type {Readonly<SummaryFormat>}
 */
export const RAW_FORMAT = Object.freeze({
  id: 'raw',
  label: '원문',
  description: '요약 없이 저장한 원문',
  tone: 'blue',
  instruction: '',
  sections: [],
});

/**
 * 요약 형식만 찾는다. (AI 요약과 형식 선택용)
 * @param {string} formatId
 * @returns {SummaryFormat | undefined}
 */
export function findFormat(formatId) {
  return FORMATS.find((format) => format.id === formatId);
}

/**
 * 저장 항목의 형식을 찾는다. 요약 형식과 원문(RAW_FORMAT)을 모두 받는다.
 * @param {string} formatId
 * @returns {SummaryFormat | undefined}
 */
export function findStoredFormat(formatId) {
  return formatId === RAW_FORMAT.id ? RAW_FORMAT : findFormat(formatId);
}

/**
 * 형식에 맞는 AI 출력 JSON 스키마. 내장 AI와 Gemini가 같은 스키마를 쓴다.
 * (두 엔진이 공통으로 지원하는 기능만 쓴다: type, properties, required, items, minItems, maxItems, description)
 * @param {SummaryFormat} format
 * @returns {object}
 */
export function buildSummarySchema(format) {
  const sectionProperties = Object.fromEntries(
    format.sections.map((section) => [section.key, { type: 'string', description: section.instruction }]),
  );
  return {
    type: 'object',
    properties: {
      sections: {
        type: 'object',
        properties: sectionProperties,
        required: format.sections.map((section) => section.key),
        additionalProperties: false,
      },
      keywords: {
        type: 'array',
        items: { type: 'string' },
        minItems: KEYWORD_COUNT.MIN,
        maxItems: KEYWORD_COUNT.MAX,
      },
    },
    required: ['sections', 'keywords'],
    additionalProperties: false,
  };
}
