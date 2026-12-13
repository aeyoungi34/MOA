import { STATS_RECENT_DAYS } from '../../shared/constants.js';
import { MESSAGES } from '../../shared/messages.js';
import { formatNumber, toneAt } from '../../shared/utils.js';
import { createCatImage, createChip, createElement } from '../../shared/components.js';
import { countItemsByCategory } from '../../core/stats/aggregate.js';

const M = MESSAGES.dashboard.stats;

/**
 * @typedef {Object} CountEntry
 * @property {string} label
 * @property {number} count
 */

/**
 * @typedef {Object} StatsSummary
 * @property {number} summaryCount
 * @property {CountEntry[]} topTopics
 * @property {CountEntry[]} topKeywords
 */

function renderNumberCard(title, value, unit, hint) {
  return createElement('section', { className: 'card stat-card' }, [
    createElement('h2', { className: 'stat-card__title', text: title }),
    createElement('p', { className: 'stat-card__value' }, [
      createElement('span', { className: 'stat-card__number', text: formatNumber(value) }),
      createElement('span', { className: 'stat-card__unit', text: unit }),
    ]),
    createElement('p', { className: 'hint', text: hint }),
  ]);
}

/** @param {CountEntry[]} topKeywords */
function renderInterestCard(topKeywords) {
  const top = topKeywords[0];
  return createElement('section', { className: 'interest-card notice--lilac' }, [
    createCatImage({ size: 88, className: 'interest-card__cat' }),
    createElement('div', {}, [
      createElement('h2', { className: 'interest-card__eyebrow', text: M.interestEyebrow(STATS_RECENT_DAYS) }),
      createElement('p', { className: 'interest-card__body', text: top ? M.interestBody(top.label) : M.interestEmpty }),
    ]),
  ]);
}

/**
 * 카테고리별 저장 개수 막대 그래프. 라이브러리 없이 CSS로 그린다.
 * @param {{ name: string, count: number }[]} counts
 */
function renderCategoryChart(counts) {
  const max = Math.max(1, ...counts.map((entry) => entry.count));
  const rows = counts.map((entry, index) => {
    const fill = createElement('span', { className: `bar-chart__fill bar-chart__fill--${toneAt(index)}` });
    fill.style.setProperty('--bar-ratio', String(entry.count / max));
    return createElement('li', { className: 'bar-chart__row', attrs: { 'aria-label': M.categoryBarLabel(entry.name, entry.count) } }, [
      createElement('span', { className: 'bar-chart__name', text: entry.name, attrs: { 'aria-hidden': 'true' } }),
      createElement('span', { className: 'bar-chart__track', attrs: { 'aria-hidden': 'true' } }, [fill]),
      createElement('span', { className: 'bar-chart__value', text: formatNumber(entry.count), attrs: { 'aria-hidden': 'true' } }),
    ]);
  });
  return createElement('section', { className: 'card stack stack--tight' }, [
    createElement('div', {}, [
      createElement('h2', { className: 'card-title', text: M.categoryChartTitle }),
      createElement('p', { className: 'hint', text: M.categoryChartHint }),
    ]),
    createElement('ul', { className: 'bar-chart' }, rows),
  ]);
}

/**
 * @param {string} label
 * @param {CountEntry[]} entries
 * @param {number} toneOffset
 */
function renderFrequentRow(label, entries, toneOffset) {
  const chips = entries.map((entry, index) => {
    const chip = createChip(entry.label, toneAt(index + toneOffset));
    chip.classList.add('chip--count');
    chip.append(createElement('span', { className: 'chip__count', text: M.timesLabel(entry.count) }));
    return chip;
  });
  return createElement('div', { className: 'frequent__row' }, [
    createElement('h3', { className: 'frequent__label', text: label }),
    createElement('div', { className: 'chip-list' }, chips),
  ]);
}

/** @param {StatsSummary} stats */
function renderFrequentCard(stats) {
  return createElement('section', { className: 'card stack stack--tight' }, [
    createElement('div', {}, [
      createElement('h2', { className: 'card-title', text: M.frequentTitle }),
      createElement('p', { className: 'hint', text: M.frequentHint(STATS_RECENT_DAYS) }),
    ]),
    renderFrequentRow(M.topicsLabel, stats.topTopics, 0),
    renderFrequentRow(M.keywordsLabel, stats.topKeywords, 3),
    createElement('p', { className: 'hint', text: M.privacy }),
  ]);
}

/**
 * [통계] 탭
 * @param {Object} options
 * @param {{ categoryId: string }[]} options.items
 * @param {{ id: string, name: string }[]} options.categories
 * @param {StatsSummary} options.stats
 * @returns {HTMLElement}
 */
export function renderStats({ items, categories, stats }) {
  return createElement('div', { className: 'stats' }, [
    createElement('div', { className: 'stats__top' }, [
      renderNumberCard(M.savedTitle, items.length, M.savedUnit, M.savedHint),
      renderNumberCard(M.summaryTitle, stats.summaryCount, M.summaryUnit, M.summaryHint),
      renderInterestCard(stats.topKeywords),
    ]),
    createElement('div', { className: 'stats__bottom' }, [
      renderCategoryChart(countItemsByCategory(items, categories)),
      renderFrequentCard(stats),
    ]),
  ]);
}
