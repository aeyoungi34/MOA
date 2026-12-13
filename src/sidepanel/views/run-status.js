/**
 * [요약 설정] 탭 아래의 진행 상황 안내.
 */
import { MESSAGES } from '../../shared/messages.js';
import { createElement } from '../../shared/components.js';

const M = MESSAGES.panel.setup;

/**
 * 요약 진행·오류·모델 내려받기 안내.
 * @param {import('./setup-tab.js').RunState} runState
 * @param {() => void} onDownload
 * @returns {HTMLElement}
 */
export function renderRunStatus(runState, onDownload) {
  const region = createElement('div', { className: 'run-status', attrs: { 'aria-live': 'polite' } });
  if (runState.status === 'preparing') {
    region.append(createElement('p', { className: 'notice notice--yellow', text: M.preparing }));
  } else if (runState.status === 'running') {
    region.append(createElement('p', { className: 'notice notice--yellow', text: M.running(runState.step, runState.total) }));
  } else if (runState.status === 'downloading') {
    const progress = createElement('progress', { className: 'progress', attrs: { max: 100, value: runState.percent } });
    region.append(createElement('div', { className: 'notice notice--yellow stack stack--tight' }, [
      createElement('span', { text: M.downloading(runState.percent) }),
      progress,
    ]));
  } else if (runState.status === 'download-needed') {
    const button = createElement('button', { className: 'btn btn--primary btn--block', text: M.downloadAction, attrs: { type: 'button' } });
    button.addEventListener('click', onDownload);
    region.append(createElement('div', { className: 'card stack stack--tight' }, [
      createElement('h3', { className: 'card-title', text: M.downloadTitle }),
      createElement('p', { className: 'hint', text: M.downloadBody }),
      button,
    ]));
  } else if (runState.status === 'error') {
    region.append(createElement('p', {
      className: 'notice notice--pink',
      text: runState.message ?? M.errors[runState.code] ?? M.errors.unknown,
      attrs: { role: 'alert' },
    }));
  }
  return region;
}
