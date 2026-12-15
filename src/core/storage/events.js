/**
 * 통계용 요약 실행 기록. 글이나 요약 내용은 남기지 않고 시각과 형식, 엔진만 남긴다. (prd.md 8장 SummaryEvent)
 * 기록은 이 기기에만 두고 STATS_HISTORY_YEARS년(올해 포함) 동안 보관한다. 더 오래된 것은 새로 기록할 때 지운다.
 */
import { DATABASE, STATS_HISTORY_YEARS } from '../../shared/constants.js';
import { requestResult, runTransaction } from './db.js';
import { notifyDataChanged } from './change-signal.js';
import { retentionStart } from '../stats/monthly.js';

const { SUMMARY_EVENTS } = DATABASE.STORES;
const { EVENTS_BY_TIME } = DATABASE.INDEXES;

/**
 * @typedef {Object} SummaryEvent
 * @property {string} at     요약을 마친 시각 (ISO)
 * @property {string} format 요약 형식 id
 * @property {string} engine 'builtin' | 'gemini'
 */

/**
 * 저장소에서 읽은 기록을 검사한다. 모양이 다르면 null.
 * @param {unknown} raw
 * @returns {SummaryEvent | null}
 */
function readStoredEvent(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const { at, format, engine } = /** @type {Record<string, unknown>} */ (raw);
  if (typeof at !== 'string' || Number.isNaN(Date.parse(at))) return null;
  return { at, format: typeof format === 'string' ? format : '', engine: typeof engine === 'string' ? engine : '' };
}

/** @returns {string} 보관 기간이 시작되는 시각 (ISO, 저장된 at과 같은 모양이라 글자 순서로 비교된다) */
function retentionCutoff() {
  return retentionStart(new Date(), STATS_HISTORY_YEARS).toISOString();
}

/**
 * 요약을 한 번 마쳤다고 기록하고, 보관 기간이 지난 기록을 지운다.
 * @param {{ format: string, engine: string }} run
 * @returns {Promise<void>}
 */
export async function recordSummaryRun({ format, engine }) {
  const cutoff = retentionCutoff();
  await runTransaction([SUMMARY_EVENTS], 'readwrite', async (tx) => {
    const store = tx.objectStore(SUMMARY_EVENTS);
    await requestResult(store.add({ at: new Date().toISOString(), format, engine }));
    const oldKeys = await requestResult(store.index(EVENTS_BY_TIME).getAllKeys(IDBKeyRange.upperBound(cutoff, true)));
    await Promise.all(oldKeys.map((key) => requestResult(store.delete(key))));
  });
  // 열려 있는 대시보드의 통계가 바로 바뀌도록 알린다.
  await notifyDataChanged();
}

/**
 * 보관 기간 안의 요약 실행 기록. (지우기 전인 오래된 기록도 빼고 돌려준다)
 * @returns {Promise<SummaryEvent[]>}
 */
export async function listSummaryEvents() {
  const cutoff = retentionCutoff();
  return runTransaction([SUMMARY_EVENTS], 'readonly', async (tx) => {
    const raws = await requestResult(tx.objectStore(SUMMARY_EVENTS).index(EVENTS_BY_TIME).getAll(IDBKeyRange.lowerBound(cutoff)));
    return raws.map(readStoredEvent).filter(Boolean);
  });
}
