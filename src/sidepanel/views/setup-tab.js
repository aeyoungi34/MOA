import { SOURCE_CHOICES, SOURCE_MODES, TEXT_LENGTH_LIMIT } from '../../shared/constants.js';
import { FORMATS, findFormat } from '../../shared/formats.js';
import { MESSAGES } from '../../shared/messages.js';
import { formatNumber } from '../../shared/utils.js';
import { createChip, createElement } from '../../shared/components.js';
import { createSelectMenu } from '../../shared/select-menu.js';
import { checkLength, detectLanguage } from '../../core/extract/text.js';
import { renderRunStatus } from './run-status.js';
import { createFileCard } from './file-card.js';
import { createSourceChoice } from './source-choice.js';

const M = MESSAGES.panel.setup;
const BUSY_RUN_STATES = Object.freeze(['preparing', 'running', 'downloading']);

/**
 * @typedef {{ status: 'loading' }
 *   | { status: 'ready', value: import('../page-source.js').PageSource }
 *   | { status: 'error', error: string }} SourceState
 */

/**
 * @typedef {{ status: 'idle' }
 *   | { status: 'preparing' }
 *   | { status: 'running', step: number, total: number }
 *   | { status: 'download-needed' }
 *   | { status: 'downloading', percent: number }
 *   | { status: 'error', code: string, message?: string }} RunState
 */

/**
 * @typedef {Object} SourceCheck
 * @property {string} text      요약할 글 (요약할 수 없으면 빈 문자열)
 * @property {string} language  글의 언어
 * @property {string} meta      한 줄 안내
 * @property {boolean} isWarning 안내가 경고인지
 */

/**
 * @typedef {Object} SiteAccessState
 * @property {boolean} granted 모든 사이트 자동 읽기를 허용했는지
 * @property {boolean} denied  방금 허용을 거절했는지
 */

/**
 * 고른 대상(선택한 글·페이지 전체)으로 요약할 수 있는지 확인한다. (prd.md F-103)
 * @param {string} sourceMode
 * @param {import('../page-source.js').PageSource} source
 * @returns {SourceCheck}
 */
export function checkSource(sourceMode, source) {
  const n = (value) => formatNumber(value);
  if (sourceMode === SOURCE_MODES.SELECTION) {
    const length = source.selectionLength ?? source.selectionText.length;
    if (length === 0) return { text: '', language: '', meta: M.noSelection, isWarning: true };
    const result = checkLength(length, TEXT_LENGTH_LIMIT);
    if (result === 'too-short') return { text: '', language: '', meta: M.selectionTooShort(n(length), n(TEXT_LENGTH_LIMIT.MIN)), isWarning: true };
    if (result === 'too-long') return { text: '', language: '', meta: M.selectionTooLong(n(length), n(TEXT_LENGTH_LIMIT.MAX)), isWarning: true };
    return { text: source.selectionText, language: detectLanguage(source.selectionText), meta: M.selectionLine(n(length)), isWarning: false };
  }
  const length = source.pageText.length;
  if (length < TEXT_LENGTH_LIMIT.MIN) {
    return { text: '', language: '', meta: M.pageTooShort(n(TEXT_LENGTH_LIMIT.MIN)), isWarning: true };
  }
  const meta = source.pageTruncated ? `${M.pageLine(n(length))} · ${M.partialLine}` : M.pageLine(n(length));
  return { text: source.pageText, language: detectLanguage(source.pageText), meta, isWarning: false };
}

/**
 * 버튼 하나로 요약할 대상: 드래그한 글이 있으면 그 글, 없으면 페이지 전체.
 * @param {import('../page-source.js').PageSource} source
 * @returns {string} SOURCE_MODES 값
 */
export function pickSourceMode(source) {
  return (source.selectionLength ?? source.selectionText.length) > 0 ? SOURCE_MODES.SELECTION : SOURCE_MODES.PAGE;
}

/**
 * 제목 한 줄. 길면 CSS에서 두 줄까지 보이고 말줄임하며, 전체 제목은 title 속성으로 보여 준다.
 * @param {string} text
 * @returns {HTMLElement}
 */
function renderTitle(text) {
  return createElement('p', { className: 'source-card__title', text, attrs: { title: text } });
}

/**
 * @param {string} text
 * @param {boolean} isWarning
 * @returns {HTMLElement}
 */
function renderLine(text, isWarning) {
  return createElement('p', { className: isWarning ? 'hint hint--warning' : 'hint', text });
}

/**
 * 지금 읽은 페이지: 제목과 한 줄 (글자 수 또는 읽지 못한 이유).
 * @param {SourceState} sourceState
 * @param {{ onReload: () => void, onAllowAllSites: () => void, siteAccess: SiteAccessState }} handlers
 * @returns {HTMLElement}
 */
function renderSourceCard(sourceState, { onReload, onAllowAllSites, siteAccess }) {
  const reload = createElement('button', {
    className: 'btn btn--small',
    text: M.reloadSource,
    attrs: { type: 'button', 'aria-label': M.reloadSourceLabel, disabled: sourceState.status === 'loading' },
  });
  reload.addEventListener('click', onReload);

  /** @type {Array<HTMLElement | null>} */
  const lines = [];
  if (sourceState.status === 'loading') {
    lines.push(renderLine(M.loadingSource, false));
  } else if (sourceState.status === 'error') {
    lines.push(renderLine(M.sourceErrors[sourceState.error] ?? M.sourceErrors['no-access'], true));
    if (sourceState.error === 'no-access' && !siteAccess.granted) {
      const allow = createElement('button', { className: 'btn btn--primary btn--small', text: M.allowAllSites, attrs: { type: 'button' } });
      allow.addEventListener('click', onAllowAllSites);
      lines.push(createElement('div', { className: 'source-card__offer' }, [allow]));
      if (siteAccess.denied) lines.push(renderLine(M.allowAllSitesDenied, true));
    }
  } else {
    const source = sourceState.value;
    const check = checkSource(pickSourceMode(source), source);
    lines.push(renderTitle(source.title), renderLine(check.meta, check.isWarning));
  }

  return createElement('section', { className: 'source-card', attrs: { 'aria-label': M.currentPage, 'aria-live': 'polite' } }, [
    createElement('div', { className: 'source-card__body' }, lines),
    reload,
  ]);
}

/**
 * 고른 형식의 항목 이름(예: 주제 · 발언자 · 주장 · 근거)을 작은 칩으로 보여 준다.
 * @param {string} formatId
 * @returns {HTMLElement[]}
 */
function renderSectionChips(formatId) {
  return (findFormat(formatId)?.sections ?? []).map((section) => createChip(section.label, 'plain'));
}

/**
 * 형식 고르기: 드롭다운 하나와 고른 형식의 항목 칩.
 * @param {string} formatId 처음 고른 형식 (마지막에 쓴 형식, prd.md F-201)
 * @param {(formatId: string) => void} onChange
 * @returns {HTMLElement}
 */
function renderFormatSelect(formatId, onChange) {
  const description = createElement('div', {
    className: 'chip-list',
    attrs: { id: 'summary-format-description', 'aria-label': M.formatSections },
  }, renderSectionChips(formatId));
  const select = createSelectMenu({
    id: 'summary-format',
    labelId: 'summary-format-label',
    describedBy: 'summary-format-description',
    options: FORMATS.map((format) => ({ value: format.id, label: format.label })),
    value: formatId,
    onChange: (value) => {
      description.replaceChildren(...renderSectionChips(value));
      onChange(value);
    },
  });
  return createElement('div', { className: 'stack stack--tight' }, [
    createElement('label', { className: 'field-label', text: M.formatLabel, attrs: { id: 'summary-format-label', for: 'summary-format' } }),
    select.element,
    description,
  ]);
}

/**
 * [요약하기] 탭: 대상(이 페이지·파일)과 형식을 고르고 [요약하기]를 누른다.
 * 페이지는 드래그한 글이 있으면 그 글을, 없으면 페이지 전체를 요약한다. 파일은 올리면 바로 요약하고,
 * 형식을 바꿔 [요약하기]를 누르면 같은 파일을 다시 요약한다.
 * 진행 상황이 자주 바뀌므로 바뀌는 부분만 다시 그린다. (키보드 포커스를 지키기 위해)
 * @param {Object} options
 * @param {string} options.formatId
 * @param {string} options.sourceChoice SOURCE_CHOICES 값
 * @param {SourceState} options.sourceState
 * @param {RunState} options.runState
 * @param {SiteAccessState} options.siteAccess
 * @param {import('./file-card.js').FileState} options.fileState
 * @param {(file: File) => void} options.onFile  파일을 고르거나 끌어놓았다
 * @param {(choice: string) => void} options.onChoiceChange
 * @param {(formatId: string) => void} options.onFormatChange
 * @param {() => void} options.onReload
 * @param {() => void} options.onAllowAllSites
 * @param {(sourceMode: string) => void} options.onSummarize
 * @param {() => void} options.onSummarizeFile
 * @param {() => void} options.onDownload
 * @returns {{ element: HTMLElement, update: (state: { sourceState: SourceState, runState: RunState, siteAccess: SiteAccessState, fileState: import('./file-card.js').FileState }) => void }}
 */
export function renderSetupTab(options) {
  const { formatId, onFormatChange, onReload, onAllowAllSites, onSummarize, onSummarizeFile, onDownload, onFile } = options;
  let current = { sourceState: options.sourceState, runState: options.runState, siteAccess: options.siteAccess, fileState: options.fileState };
  let choice = options.sourceChoice;
  const cardHandlers = () => ({ onReload, onAllowAllSites, siteAccess: current.siteAccess });
  const isBusy = () => BUSY_RUN_STATES.includes(current.runState.status) || current.fileState.status === 'reading';

  const fileCard = createFileCard({ fileState: current.fileState, onFile });
  const sourceArea = createElement('div', { className: 'setup__source' });
  const sourceChoice = createSourceChoice({
    choice,
    onChange: (next) => {
      choice = next;
      options.onChoiceChange(next);
      update(current);
    },
  });

  const summarizeButton = createElement('button', { className: 'btn btn--primary btn--block btn--large', text: M.summarize, attrs: { type: 'button' } });
  summarizeButton.addEventListener('click', () => {
    // 연달아 눌러도 한 번만 요약한다. (요약을 시작하면 바로 busy 상태가 된다)
    if (isBusy()) return;
    if (choice === SOURCE_CHOICES.FILE) {
      if (current.fileState.status === 'ready') onSummarizeFile();
      return;
    }
    if (current.sourceState.status !== 'ready') return;
    onSummarize(pickSourceMode(current.sourceState.value));
  });

  let runStatus = renderRunStatus(current.runState, onDownload);

  function canSummarize() {
    if (choice === SOURCE_CHOICES.FILE) return current.fileState.status === 'ready';
    const { sourceState } = current;
    if (sourceState.status !== 'ready') return false;
    // 드래그한 글은 길이가 맞지 않아도 누를 수 있게 두고, 누르면 이유를 안내한다.
    return pickSourceMode(sourceState.value) === SOURCE_MODES.SELECTION
      || Boolean(checkSource(SOURCE_MODES.PAGE, sourceState.value).text);
  }

  function update(next) {
    current = next;
    const busy = isBusy();
    if (choice === SOURCE_CHOICES.FILE) {
      if (sourceArea.firstChild !== fileCard.element) sourceArea.replaceChildren(fileCard.element);
    } else {
      sourceArea.replaceChildren(renderSourceCard(next.sourceState, cardHandlers()));
    }

    const nextRun = renderRunStatus(next.runState, onDownload);
    runStatus.replaceWith(nextRun);
    runStatus = nextRun;

    fileCard.update(next.fileState, busy);
    sourceChoice.setDisabled(busy);
    summarizeButton.disabled = !canSummarize() || busy;
  }

  const element = createElement('div', { className: 'setup' }, [
    createElement('div', { className: 'stack' }, [
      sourceChoice.element,
      sourceArea,
      renderFormatSelect(formatId, onFormatChange),
    ]),
    createElement('div', { className: 'setup__footer' }, [runStatus, summarizeButton]),
  ]);
  update(current);
  return { element, update };
}
