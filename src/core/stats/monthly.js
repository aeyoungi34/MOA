/**
 * 월별 통계. DOM과 chrome.*을 모르는 순수 함수.
 * 달은 사용자 기기의 현지 시각으로 나눈다. (밤 11시에 저장한 글이 다음 달로 넘어가지 않도록)
 */

const MONTHS_IN_YEAR = 12;

/**
 * @typedef {Object} MonthlyCount
 * @property {string} key       'YYYY-MM'
 * @property {number} year
 * @property {number} month     1~12
 * @property {boolean} isFuture 아직 오지 않은 달 (그래프와 표에서 뺀다)
 * @property {number} saved     그달에 저장한 자료 수 (지금 남아 있는 항목 기준)
 * @property {number} summaries 그달에 실행한 요약 수
 */

/**
 * @param {number} year
 * @param {number} month 1~12
 * @returns {string}
 */
function toMonthKey(year, month) {
  return `${year}-${String(month).padStart(2, '0')}`;
}

/**
 * @param {string} isoDate
 * @returns {Date | null}
 */
function toDate(isoDate) {
  const date = new Date(isoDate);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * 날짜 문자열이 속한 달. 날짜가 잘못되면 null.
 * @param {string} isoDate
 * @returns {string | null}
 */
export function monthKeyOf(isoDate) {
  const date = toDate(isoDate);
  return date ? toMonthKey(date.getFullYear(), date.getMonth() + 1) : null;
}

/**
 * 보관 기간이 시작되는 날: (years - 1)년 전 1월 1일 0시. (올해를 첫해로 센다)
 * @param {Date} now
 * @param {number} years
 * @returns {Date}
 */
export function retentionStart(now, years) {
  return new Date(now.getFullYear() - (years - 1), 0, 1);
}

/**
 * 고를 수 있는 연도: 가장 오래된 기록의 해부터 올해까지, 최근 해가 먼저. 기록이 없으면 올해만.
 * 보관 기간(maxYears)보다 오래된 해는 넣지 않는다.
 * @param {string[]} dates 저장한 날짜와 요약 실행 시각을 모두
 * @param {Date} now
 * @param {number} maxYears
 * @returns {number[]}
 */
export function listAvailableYears(dates, now, maxYears) {
  const thisYear = now.getFullYear();
  // 기록이 많아도 되도록 펼침(...) 대신 하나씩 비교한다. (인수 개수 한도)
  let oldest = thisYear;
  let newest = thisYear;
  for (const date of dates) {
    const year = toDate(date)?.getFullYear();
    if (year === undefined) continue;
    oldest = Math.min(oldest, year);
    newest = Math.max(newest, year);
  }
  const first = Math.max(retentionStart(now, maxYears).getFullYear(), oldest);
  // 기기 시계가 틀려 앞날짜 기록이 있어도 그해를 고를 수 있게 한다.
  const last = newest;
  return Array.from({ length: last - first + 1 }, (_, index) => last - index);
}

/**
 * @param {string[]} dates
 * @returns {Map<string, number>}
 */
function countByMonthKey(dates) {
  const counts = new Map();
  for (const date of dates) {
    const key = monthKeyOf(date);
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/**
 * 한 해의 1월~12월마다 저장한 자료 수와 요약 횟수.
 * @param {Object} input
 * @param {string[]} input.savedDates    저장한 항목의 createdAt
 * @param {string[]} input.summaryDates  요약 실행 기록의 시각
 * @param {number} input.year
 * @param {Date} input.now               아직 오지 않은 달을 가리기 위해
 * @returns {MonthlyCount[]} 1월부터 12월까지 12개
 */
export function buildYearMonthlyCounts({ savedDates, summaryDates, year, now }) {
  const saved = countByMonthKey(savedDates);
  const summaries = countByMonthKey(summaryDates);
  const currentKey = toMonthKey(now.getFullYear(), now.getMonth() + 1);
  return Array.from({ length: MONTHS_IN_YEAR }, (_, index) => {
    const month = index + 1;
    const key = toMonthKey(year, month);
    return {
      key,
      year,
      month,
      isFuture: key > currentKey,
      saved: saved.get(key) ?? 0,
      summaries: summaries.get(key) ?? 0,
    };
  });
}

/**
 * 그래프 세로축의 맨 위 값과 눈금 간격. 눈금이 steps개가 되도록 1·2·5 단위로 올린다.
 * @param {number} max
 * @param {number} steps
 * @returns {{ top: number, step: number }}
 */
export function niceAxis(max, steps) {
  const raw = Math.max(1, max) / steps;
  // 횟수는 정수라 눈금도 1보다 잘게 나누지 않는다.
  if (raw <= 1) return { top: steps, step: 1 };
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((unit) => unit * magnitude).find((candidate) => candidate >= raw);
  return { top: step * steps, step };
}
