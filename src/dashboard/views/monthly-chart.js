/**
 * 통계 탭의 [월별 기록] 카드: 저장한 자료와 요약 횟수를 달마다 선 그래프와 표로 보여 준다.
 * 그래프는 라이브러리 없이 SVG로 그린다. 표는 같은 숫자를 그대로 담아 화면 낭독기로도 읽을 수 있다.
 */
import { STATS_HISTORY_YEARS } from '../../shared/constants.js';
import { MESSAGES } from '../../shared/messages.js';
import { formatNumber } from '../../shared/utils.js';
import { createElement, createSegmented } from '../../shared/components.js';
import { niceAxis } from '../../core/stats/monthly.js';
import { createSelectMenu } from '../../shared/select-menu.js';

const M = MESSAGES.dashboard.stats;
const SVG_NS = 'http://www.w3.org/2000/svg';
// 그래프 좌표계 (viewBox). 화면 너비에 맞춰 같은 비율로 늘고 준다.
const CHART = Object.freeze({ WIDTH: 720, HEIGHT: 260, LEFT: 44, RIGHT: 20, TOP: 16, BOTTOM: 32, Y_STEPS: 4, MARKER: 4 });

/**
 * @typedef {Object} Series
 * @property {'saved' | 'summaries'} key
 * @property {string} label
 * @property {(count: number) => string} format
 */

/** @type {Series[]} */
const SERIES = [
  { key: 'saved', label: M.monthlySaved, format: M.savedCount },
  { key: 'summaries', label: M.monthlySummaries, format: M.summaryCount },
];

/**
 * @param {string} tag
 * @param {Record<string, string | number>} attrs
 * @param {(Element | string)[]} [children]
 * @returns {SVGElement}
 */
function svg(tag, attrs, children = []) {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs)) element.setAttribute(name, String(value));
  element.append(...children);
  return element;
}

/**
 * 점 하나. 마우스를 올리면 "2026년 3월 저장한 자료 4개"가 보인다. (<title>)
 * 두 선을 색이 아닌 모양으로도 구별하도록 저장은 동그라미, 요약은 네모로 그린다.
 */
function createMarker(series, entry, x, y) {
  const title = svg('title', {}, [`${M.yearMonth(entry.year, entry.month)} ${series.label} ${series.format(entry[series.key])}`]);
  const size = CHART.MARKER;
  return series.key === 'saved'
    ? svg('circle', { class: 'line-chart__marker line-chart__marker--saved', cx: x, cy: y, r: size }, [title])
    : svg('rect', { class: 'line-chart__marker line-chart__marker--summaries', x: x - size, y: y - size, width: size * 2, height: size * 2 }, [title]);
}

/**
 * 한 해의 1월~12월을 가로축에 두고, 아직 오지 않은 달은 점과 선을 그리지 않는다.
 * @param {import('../../core/stats/monthly.js').MonthlyCount[]} monthly
 * @param {Series[]} series
 * @param {number} year
 * @returns {SVGElement}
 */
function renderLineChart(monthly, series, year) {
  const past = monthly.filter((entry) => !entry.isFuture);
  const plotWidth = CHART.WIDTH - CHART.LEFT - CHART.RIGHT;
  const plotHeight = CHART.HEIGHT - CHART.TOP - CHART.BOTTOM;
  const max = Math.max(0, ...past.flatMap((entry) => series.map((line) => entry[line.key])));
  const axis = niceAxis(max, CHART.Y_STEPS);
  const xAt = (index) => CHART.LEFT + (monthly.length > 1 ? (plotWidth * index) / (monthly.length - 1) : plotWidth / 2);
  const yAt = (value) => CHART.TOP + plotHeight * (1 - value / axis.top);
  const bottom = yAt(0);

  const grid = Array.from({ length: CHART.Y_STEPS + 1 }, (_, step) => {
    const value = axis.step * step;
    return [
      svg('line', { class: 'line-chart__grid', x1: CHART.LEFT, x2: CHART.WIDTH - CHART.RIGHT, y1: yAt(value), y2: yAt(value) }),
      svg('text', { class: 'line-chart__tick', x: CHART.LEFT - 10, y: yAt(value), 'text-anchor': 'end', 'dominant-baseline': 'middle' }, [formatNumber(value)]),
    ];
  }).flat();

  const months = monthly.map((entry, index) => svg('text', {
    class: 'line-chart__tick',
    x: xAt(index),
    y: bottom + 22,
    'text-anchor': 'middle',
  }, [M.monthLabel(entry.month)]));

  const lines = series.map((line) => {
    // past는 1월부터 이어지므로 번호(index)가 monthly와 같다.
    const points = past.map((entry, index) => `${xAt(index)},${yAt(entry[line.key])}`).join(' ');
    return svg('g', { class: `line-chart__series line-chart__series--${line.key}` }, [
      svg('polyline', { class: 'line-chart__line', points }),
      ...past.map((entry, index) => createMarker(line, entry, xAt(index), yAt(entry[line.key]))),
    ]);
  });

  const totals = series.map((line) => M.seriesTotal(line.label, line.format(past.reduce((sum, entry) => sum + entry[line.key], 0)))).join(', ');
  return svg('svg', {
    class: 'line-chart',
    viewBox: `0 0 ${CHART.WIDTH} ${CHART.HEIGHT}`,
    role: 'img',
    'aria-label': M.monthlyChartLabel(year, totals),
  }, [...grid, ...months, ...lines]);
}

/**
 * 같은 숫자를 표로. 최근 달이 위에 오도록 거꾸로 적고(아직 오지 않은 달은 빼고), 마지막 줄에 합계를 둔다.
 * @param {import('../../core/stats/monthly.js').MonthlyCount[]} monthly
 * @param {Series[]} series
 * @param {number} year
 * @returns {HTMLElement}
 */
function renderMonthlyTable(monthly, series, year) {
  const past = monthly.filter((entry) => !entry.isFuture);
  const cell = (tag, text, attrs = {}) => createElement(tag, { text, attrs });
  const head = createElement('tr', {}, [cell('th', M.monthlyMonth, { scope: 'col' }), ...series.map((line) => cell('th', line.label, { scope: 'col' }))]);
  const rows = [...past].reverse().map((entry) => createElement('tr', {}, [
    cell('th', M.yearMonth(entry.year, entry.month), { scope: 'row' }),
    ...series.map((line) => cell('td', line.format(entry[line.key]))),
  ]));
  const total = createElement('tr', {}, [
    cell('th', M.monthlyTotal, { scope: 'row' }),
    ...series.map((line) => cell('td', line.format(past.reduce((sum, entry) => sum + entry[line.key], 0)))),
  ]);
  return createElement('table', { className: 'monthly-table' }, [
    createElement('caption', { className: 'visually-hidden', text: M.monthlyHint(year) }),
    createElement('thead', {}, [head]),
    createElement('tbody', {}, rows),
    createElement('tfoot', {}, [total]),
  ]);
}

/** @param {Series[]} series */
function renderLegend(series) {
  return createElement('ul', { className: 'line-legend' }, series.map((line) => createElement('li', { className: 'line-legend__item' }, [
    createElement('span', { className: `line-legend__swatch line-legend__swatch--${line.key}`, attrs: { 'aria-hidden': 'true' } }),
    line.label,
  ])));
}

/**
 * 연도 고르기. 기록이 있는 해부터 올해까지 (최근 해가 위).
 * @param {number[]} years
 * @param {number} year
 * @param {(year: number) => void} onChange
 * @returns {HTMLElement}
 */
function renderYearPicker(years, year, onChange) {
  const id = 'monthly-year';
  const labelId = `${id}-label`;
  const picker = createSelectMenu({
    id,
    labelId,
    options: years.map((value) => ({ value: String(value), label: M.yearOption(value) })),
    value: String(year),
    onChange: (value) => onChange(Number(value)),
  });
  return createElement('div', { className: 'monthly__year' }, [
    createElement('span', { className: 'visually-hidden', text: M.yearLabel, attrs: { id: labelId } }),
    picker.element,
  ]);
}

/**
 * @typedef {Object} MonthlyCardOptions
 * @property {number} year                고른 연도
 * @property {number[]} years             고를 수 있는 연도 (최근 해가 먼저)
 * @property {'chart' | 'table'} view
 * @property {boolean} summariesAvailable 요약 기록을 읽지 못했으면 요약 선과 칸을 빼고 안내한다
 * @property {(year: number) => void} onYearChange
 * @property {(view: 'chart' | 'table') => void} onViewChange
 */

/**
 * @param {import('../../core/stats/monthly.js').MonthlyCount[]} monthly 고른 해의 12달
 * @param {MonthlyCardOptions} options
 * @returns {HTMLElement}
 */
export function renderMonthlyCard(monthly, { year, years, view, summariesAvailable, onYearChange, onViewChange }) {
  const series = summariesAvailable ? SERIES : SERIES.filter((line) => line.key === 'saved');
  const chart = createElement('div', { className: 'monthly__chart' }, [renderLegend(series), renderLineChart(monthly, series, year)]);
  const table = renderMonthlyTable(monthly, series, year);
  chart.hidden = view !== 'chart';
  table.hidden = view !== 'table';
  // 보기 방식은 다시 그리지 않고 바로 바꾸고, 다음에 다시 그릴 때를 위해 기억만 시킨다.
  const viewSwitch = createSegmented({
    name: 'monthly-view',
    label: M.monthlyViewLabel,
    options: [
      { value: 'chart', label: M.monthlyViews.chart },
      { value: 'table', label: M.monthlyViews.table },
    ],
    value: view,
    onChange: (value) => {
      chart.hidden = value !== 'chart';
      table.hidden = value !== 'table';
      onViewChange(value);
    },
  });
  const isEmpty = monthly.every((entry) => entry.saved === 0 && (!summariesAvailable || entry.summaries === 0));

  return createElement('section', { className: 'card stack stack--tight monthly' }, [
    createElement('div', { className: 'monthly__head' }, [
      createElement('div', {}, [
        createElement('h2', { className: 'card-title', text: M.monthlyTitle }),
        createElement('p', { className: 'hint', text: M.monthlyHint(year) }),
      ]),
      createElement('div', { className: 'monthly__controls' }, [renderYearPicker(years, year, onYearChange), viewSwitch]),
    ]),
    chart,
    table,
    isEmpty ? createElement('p', { className: 'hint', text: M.monthlyEmpty(year) }) : null,
    summariesAvailable ? null : createElement('p', { className: 'hint hint--warning', text: M.summaryLoadFailed }),
    createElement('p', { className: 'hint', text: M.monthlyNote(STATS_HISTORY_YEARS) }),
  ]);
}
