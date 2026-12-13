/**
 * 파일 올리기 칸: 파일을 끌어놓거나 [파일 고르기]로 고르면 바로 읽고 요약한다.
 * 파일 이름과 한 줄(글자 수 또는 읽지 못한 이유)만 보여 준다. 넣는 글은 모두 textContent로 넣는다.
 */
import { SUPPORTED_FILE_TYPES } from '../../shared/constants.js';
import { MESSAGES } from '../../shared/messages.js';
import { formatNumber } from '../../shared/utils.js';
import { createElement } from '../../shared/components.js';

const M = MESSAGES.panel.setup.file;

/**
 * @typedef {{ status: 'empty' }
 *   | { status: 'reading', fileName: string }
 *   | { status: 'ready', value: import('../file-source.js').FileSource }
 *   | { status: 'error', error: string, fileName: string }} FileState
 */

/**
 * @param {import('../file-source.js').FileSource} value
 * @returns {string}
 */
function describeFile(value) {
  const n = (number) => formatNumber(number);
  const line = value.kind === 'pdf'
    ? M.pdfMeta(n(value.unitCount), value.emptyCount, n(value.length))
    : M.pptxMeta(n(value.unitCount), value.notesCount, n(value.length));
  return value.truncated ? `${line} · ${MESSAGES.panel.setup.partialLine}` : line;
}

/**
 * @param {string} text
 * @param {boolean} [isWarning]
 * @returns {HTMLElement}
 */
function renderLine(text, isWarning = false) {
  return createElement('p', { className: isWarning ? 'hint hint--warning' : 'hint', text });
}

/**
 * @param {string} name
 * @returns {HTMLElement}
 */
function renderName(name) {
  return createElement('p', { className: 'source-card__title', text: name, attrs: { title: name } });
}

/**
 * @param {FileState} fileState
 * @returns {HTMLElement[]}
 */
function renderFileLines(fileState) {
  if (fileState.status === 'reading') return [renderName(fileState.fileName), renderLine(M.reading)];
  if (fileState.status === 'ready') return [renderName(fileState.value.fileName), renderLine(describeFile(fileState.value))];
  if (fileState.status === 'error') {
    return [renderName(fileState.fileName), renderLine(M.errors[fileState.error] ?? M.errors['read-failed'], true)];
  }
  return [renderLine(M.dropHint)];
}

/**
 * @param {Object} options
 * @param {FileState} options.fileState
 * @param {(file: File) => void} options.onFile  파일을 골랐거나 끌어놓았다
 * @returns {{ element: HTMLElement, update: (fileState: FileState, busy: boolean) => void }}
 */
export function createFileCard({ fileState, onFile }) {
  let busy = false;
  let current = fileState;
  /** 요약하는 동안 파일을 놓았으면 한 번 안내한다. 다음 상태 변화에서 지운다. */
  let rejectedWhileBusy = false;

  const input = createElement('input', {
    className: 'file-card__input',
    attrs: {
      type: 'file',
      accept: Object.values(SUPPORTED_FILE_TYPES).flatMap((type) => [type.extension, type.mimeType]).join(','),
      tabindex: '-1',
      'aria-hidden': 'true',
    },
  });
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    // 같은 파일을 다시 골라도 change가 일어나도록 비운다.
    input.value = '';
    if (file && !busy) onFile(file);
  });
  const openPicker = () => {
    if (!busy) input.click();
  };

  const pickButton = createElement('button', { className: 'btn btn--small', attrs: { type: 'button' } });
  pickButton.addEventListener('click', openPicker);
  const body = createElement('div', { className: 'source-card__body', attrs: { 'aria-live': 'polite' } });
  const element = createElement('section', { className: 'source-card file-card', attrs: { 'aria-label': M.title } }, [body, pickButton, input]);

  // 파일을 끌어 올 때만 강조한다. 자식 요소를 지날 때 생기는 dragleave는 카드 밖으로 나갔는지로 거른다.
  const hasFiles = (event) => Array.from(event.dataTransfer?.types ?? []).includes('Files');
  element.addEventListener('dragover', (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = busy ? 'none' : 'copy';
    element.classList.toggle('file-card--active', !busy);
  });
  element.addEventListener('dragleave', (event) => {
    if (!element.contains(/** @type {Node | null} */ (event.relatedTarget))) element.classList.remove('file-card--active');
  });
  element.addEventListener('drop', (event) => {
    event.preventDefault();
    element.classList.remove('file-card--active');
    const file = event.dataTransfer?.files?.[0];
    if (!file) return;
    if (busy) {
      rejectedWhileBusy = true;
      render(current);
      return;
    }
    onFile(file);
  });

  /** @param {FileState} state */
  function render(state) {
    element.setAttribute('aria-busy', String(state.status === 'reading'));
    pickButton.textContent = state.status === 'empty' ? M.pick : M.pickAnother;
    pickButton.disabled = busy;
    body.replaceChildren(
      createElement('p', { className: 'source-card__label', text: M.title }),
      ...renderFileLines(state),
      ...(rejectedWhileBusy ? [renderLine(M.busy, true)] : []),
    );
  }

  /**
   * @param {FileState} next
   * @param {boolean} nextBusy 읽거나 요약하는 중인지
   */
  function update(next, nextBusy) {
    current = next;
    busy = nextBusy;
    rejectedWhileBusy = false;
    render(next);
  }

  update(fileState, false);
  return { element, update };
}
