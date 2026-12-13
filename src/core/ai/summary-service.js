/**
 * 요약 준비(엔진 고르기)와 실행을 묶는다. 화면은 이 모듈만 부르면 된다.
 */
import { BUILTIN_LANGUAGES, CHUNK_LENGTH } from '../../shared/constants.js';
import { findFormat } from '../../shared/formats.js';
import { loadGeminiSettings } from '../storage/settings.js';
import { checkBuiltinStatus, createBuiltinEngine } from './builtin.js';
import { createGeminiEngine, hasGeminiPermission } from './gemini.js';
import { chooseEngine } from './choose-engine.js';
import { summarizeText } from './summarize.js';
import { logStep } from '../../shared/debug-log.js';

/**
 * @typedef {{ status: 'ready', engine: import('./builtin.js').AiEngine, outputLanguage: string }
 *   | { status: 'download', language: string }
 *   | { status: 'none', reason: 'language-needs-gemini' | 'builtin-unavailable' }} EnginePlan
 */

/**
 * 글의 언어에 맞는 엔진을 준비한다.
 * @param {string} language 글의 언어 (ko | en | unknown)
 * @returns {Promise<EnginePlan>}
 */
export async function prepareEngine(language) {
  const usesBuiltin = BUILTIN_LANGUAGES.includes(language);
  const [settings, builtinStatus, hasPermission] = await Promise.all([
    loadGeminiSettings(),
    usesBuiltin ? checkBuiltinStatus(language) : Promise.resolve(null),
    hasGeminiPermission(),
  ]);

  const gemini = {
    enabled: settings.enabled,
    consent: settings.consent,
    hasKey: Boolean(settings.apiKey),
    hasPermission,
  };
  const choice = chooseEngine({ language, builtinStatus, gemini });
  // API 키 자체는 남기지 않고, 있는지 여부만 남긴다.
  logStep(`엔진 선택: ${choice.engine}${choice.reason ? ` (${choice.reason})` : ''}`, {
    글언어: language,
    내장AI상태: builtinStatus ?? '확인 안 함 (한국어 등)',
    Gemini켜짐: gemini.enabled,
    Gemini동의: gemini.consent,
    Gemini키있음: gemini.hasKey,
    Gemini권한: gemini.hasPermission,
  });

  if (choice.engine === 'builtin') {
    return { status: 'ready', engine: createBuiltinEngine(language, CHUNK_LENGTH.BUILTIN), outputLanguage: language };
  }
  if (choice.engine === 'gemini') {
    // 영어 글을 한국어로 요약하는 번역은 후속 단계(prd.md 7.8)라, 영어 글은 영어로 요약한다.
    const outputLanguage = language === 'en' ? 'en' : 'ko';
    return { status: 'ready', engine: createGeminiEngine(settings.apiKey, CHUNK_LENGTH.GEMINI), outputLanguage };
  }
  if (choice.engine === 'download') return { status: 'download', language };
  return { status: 'none', reason: choice.reason ?? 'builtin-unavailable' };
}

/**
 * @typedef {Object} SummaryResult
 * @property {string} format
 * @property {{ label: string, text: string }[]} sections
 * @property {string[]} keywords
 * @property {string} language 요약 언어
 * @property {'builtin' | 'gemini'} engine
 */

/**
 * @param {Object} options
 * @param {string} options.text
 * @param {string} options.formatId
 * @param {{ engine: import('./builtin.js').AiEngine, outputLanguage: string }} options.plan
 * @param {(progress: import('./summarize.js').SummaryProgress) => void} [options.onProgress]
 * @returns {Promise<SummaryResult>}
 */
export async function runSummary({ text, formatId, plan, onProgress }) {
  const format = findFormat(formatId);
  if (!format) throw new Error(`알 수 없는 요약 형식: ${formatId}`);
  const summary = await summarizeText({
    text,
    format,
    outputLanguage: plan.outputLanguage,
    engine: plan.engine,
    onProgress,
  });
  return {
    format: format.id,
    sections: summary.sections,
    keywords: summary.keywords,
    language: plan.outputLanguage,
    engine: plan.engine.id,
  };
}
