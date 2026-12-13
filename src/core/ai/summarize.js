/**
 * 요약 실행: 긴 글은 나누어 메모를 만든 뒤, 형식에 맞춘 구조화 요약을 받는다.
 * 엔진(내장 AI, Gemini)은 같은 generate 인터페이스로 바꿔 끼운다.
 */
import { AI_RETRY_COUNT } from '../../shared/constants.js';
import { buildSummarySchema, getNotFoundText } from '../../shared/formats.js';
import { logFailure, logPreview, logStep, startTimer } from '../../shared/debug-log.js';
import { splitIntoChunks } from '../extract/text.js';
import { AiError, AI_ERROR_CODES } from './errors.js';
import { buildChunkNotesPrompt, buildSummaryPrompt, buildSystemPrompt } from './prompt.js';
import { parseSummaryOutput } from './parse-output.js';

/**
 * @typedef {Object} SummaryProgress
 * @property {number} step  지금 단계 (1부터)
 * @property {number} total 전체 단계
 */

/**
 * @param {Object} options
 * @param {string} options.text 다듬은 원문
 * @param {import('../../shared/formats.js').SummaryFormat} options.format
 * @param {string} options.outputLanguage
 * @param {import('./builtin.js').AiEngine} options.engine
 * @param {(progress: SummaryProgress) => void} [options.onProgress]
 * @returns {Promise<import('./parse-output.js').ParsedSummary>}
 * @throws {AiError}
 */
export async function summarizeText({ text, format, outputLanguage, engine, onProgress }) {
  const system = buildSystemPrompt(outputLanguage);
  const chunks = splitIntoChunks(text, engine.chunkLength);
  const total = chunks.length > 1 ? chunks.length + 1 : 1;
  logStep(`요약 시작: ${engine.id} · ${format.label} · 결과 언어 ${outputLanguage}`, {
    원문: `${text.length.toLocaleString('ko-KR')}자`,
    나눈조각: chunks.length,
    조각최대길이: engine.chunkLength,
  });

  let material = text;
  if (chunks.length > 1) {
    const notes = [];
    for (const [index, chunk] of chunks.entries()) {
      onProgress?.({ step: index + 1, total });
      const elapsed = startTimer();
      const note = await engine.generate({ system, prompt: buildChunkNotesPrompt(chunk, index + 1, chunks.length) });
      logStep(`✓ 조각 ${index + 1}/${chunks.length} 메모 완료`, { 조각: `${chunk.length}자`, 메모: `${note.length}자`, 시간: elapsed() });
      notes.push(note);
    }
    material = notes.join('\n\n');
  }

  onProgress?.({ step: total, total });
  const schema = buildSummarySchema(format);
  const prompt = buildSummaryPrompt(format, material);

  for (let attempt = 1; attempt <= AI_RETRY_COUNT + 1; attempt += 1) {
    const elapsed = startTimer();
    const raw = await engine.generate({ system, prompt, schema });
    const parsed = parseSummaryOutput(raw, format, outputLanguage);
    if (parsed.ok) {
      logSummaryResult(parsed.value, outputLanguage, attempt, elapsed());
      return parsed.value;
    }
    logFailure(`AI 출력이 형식에 맞지 않음 (시도 ${attempt}/${AI_RETRY_COUNT + 1})`, {
      이유: parsed.reason,
      응답길이: typeof raw === 'string' ? `${raw.length}자` : typeof raw,
      시간: elapsed(),
    });
    logPreview('AI 응답', raw);
  }
  throw new AiError(AI_ERROR_CODES.INVALID_OUTPUT);
}

/**
 * @param {import('./parse-output.js').ParsedSummary} summary
 * @param {string} outputLanguage
 * @param {number} attempt
 * @param {string} time
 */
function logSummaryResult(summary, outputLanguage, attempt, time) {
  const notFound = getNotFoundText(outputLanguage);
  const missing = summary.sections.filter((section) => section.text === notFound).map((section) => section.label);
  logStep('✓ 요약 형식 검사 통과', {
    시도: attempt,
    항목: `${summary.sections.length - missing.length}/${summary.sections.length}개 채움`,
    원문에없음: missing.length ? missing.join(', ') : '없음',
    키워드: `${summary.keywords.length}개`,
    시간: time,
  });
  for (const section of summary.sections) logPreview(`요약 · ${section.label}`, section.text);
  logPreview('키워드', summary.keywords.join(', '));
}
