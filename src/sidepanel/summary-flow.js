/**
 * 요약 실행 흐름: 글 확인 → AI 고르기 → (필요하면 모델 내려받기) → 요약 → 결과 전달.
 * 화면은 모르고, 상태 변화는 setRunState와 콜백으로만 알린다.
 */
import { DEFAULT_CATEGORY_ID } from '../shared/constants.js';
import { saveLastFormat } from '../core/storage/settings.js';
import { recordSummaryRun } from '../core/storage/events.js';
import { prepareEngine, runSummary } from '../core/ai/summary-service.js';
import { downloadBuiltinModel } from '../core/ai/builtin.js';
import { logFailure, logStep, startTimer } from '../shared/debug-log.js';

/**
 * @typedef {Object} SummaryRequest
 * @property {string} sourceMode  무엇을 요약하는지 (constants.js SOURCE_MODES)
 * @property {import('./views/setup-tab.js').SourceCheck} check 글 확인 결과
 * @property {string} title       원문 제목
 * @property {string} url         원문 주소 (파일이면 빈 문자열)
 * @property {string} [fileName]  파일을 요약할 때의 파일 이름
 */

/**
 * @param {Object} options
 * @param {() => string} options.getFormatId
 * @param {(runState: import('./views/setup-tab.js').RunState) => void} options.setRunState
 * @param {(draft: import('./views/result-tab.js').Draft) => void} options.onSummarized
 * @param {(reason: 'builtin-unavailable' | 'language-needs-gemini', request: SummaryRequest) => void} options.onUnavailable 요약하려던 요청도 넘겨 원문 저장에 쓴다
 * @returns {{ summarize: (request: SummaryRequest) => Promise<void>, downloadAndSummarize: () => Promise<void> }}
 */
export function createSummaryFlow({ getFormatId, setRunState, onSummarized, onUnavailable }) {
  /** 모델을 내려받은 뒤 이어서 요약할 요청 */
  /** @type {SummaryRequest | null} */
  let waitingRequest = null;

  /**
   * @param {{ engine: import('../core/ai/builtin.js').AiEngine, outputLanguage: string }} plan
   * @param {SummaryRequest} request
   */
  async function execute(plan, request) {
    const elapsed = startTimer();
    try {
      const result = await runSummary({
        text: request.check.text,
        formatId: getFormatId(),
        plan,
        onProgress: ({ step, total }) => setRunState({ status: 'running', step, total }),
      });
      setRunState({ status: 'idle' });
      onSummarized({
        title: request.title,
        sourceTitle: request.title,
        sourceUrl: request.url,
        sourceType: request.fileName ? 'file' : 'web',
        fileName: request.fileName ?? '',
        note: '',
        categoryId: DEFAULT_CATEGORY_ID,
        ...result,
      });
      logStep(`✓ 요약 완료 → [요약본] 탭 표시 (총 ${elapsed()})`);
      // 통계의 요약 횟수. 기록에 실패해도 요약 결과는 그대로 보여 준다.
      recordSummaryRun({ format: result.format, engine: result.engine })
        .catch((error) => logFailure('요약 실행 기록 실패', { 오류: error?.code ?? error?.name }));
    } catch (error) {
      logFailure(`요약 실패 (총 ${elapsed()})`, { 오류코드: error?.code ?? error?.name ?? 'unknown' });
      setRunState({ status: 'error', code: error?.code ?? 'unknown' });
    }
  }

  /** @param {SummaryRequest} request */
  async function summarize(request) {
    const { check } = request;
    if (!check.text) {
      // 너무 짧거나 길어서 요약할 수 없는 글. 안내 문구를 그대로 보여 준다.
      logFailure('요약할 수 없는 글', { 대상: request.sourceMode });
      setRunState({ status: 'error', code: 'unknown', message: check.meta });
      return;
    }
    const formatId = getFormatId();
    logStep('── 요약 요청 ──', {
      대상: request.sourceMode,
      형식: formatId,
      글길이: `${check.text.length.toLocaleString('ko-KR')}자`,
      언어판별: check.language,
    });
    setRunState({ status: 'preparing' });
    saveLastFormat(formatId).catch((error) => logFailure('마지막 형식 저장 실패', { 오류: error?.message }));

    let plan;
    try {
      plan = await prepareEngine(check.language);
    } catch (error) {
      logFailure('요약 준비 실패', { 오류: error?.message });
      setRunState({ status: 'error', code: 'unknown' });
      return;
    }

    if (plan.status === 'none') {
      logFailure('요약할 AI가 없어 안내 화면을 보여 줌', { 이유: plan.reason });
      setRunState({ status: 'idle' });
      onUnavailable(plan.reason, request);
      return;
    }
    if (plan.status === 'download') {
      waitingRequest = request;
      setRunState({ status: 'download-needed' });
      return;
    }
    await execute(plan, request);
  }

  async function downloadAndSummarize() {
    const request = waitingRequest;
    if (!request) return;
    setRunState({ status: 'downloading', percent: 0 });
    try {
      // 내려받기는 클릭으로 시작해야 하므로 다른 await보다 먼저 부른다.
      await downloadBuiltinModel(request.check.language, (ratio) =>
        setRunState({ status: 'downloading', percent: Math.min(100, Math.round(ratio * 100)) }),
      );
    } catch (error) {
      logFailure('모델 내려받기 실패', { 오류코드: error?.code ?? error?.name });
      setRunState({ status: 'error', code: error?.code ?? 'builtin-failed' });
      return;
    }
    waitingRequest = null;
    await summarize(request);
  }

  return { summarize, downloadAndSummarize };
}
