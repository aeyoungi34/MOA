import { MESSAGES } from '../../shared/messages.js';
import { createCatImage, createChip, createElement } from '../../shared/components.js';

const M = MESSAGES.panel.unavailable;

/**
 * [원문 저장하기]: 누르면 요약본 탭에서 제목·카테고리·내 생각을 정한 뒤 저장한다. (prd.md F-906)
 * @param {() => void} onSaveRaw
 * @returns {HTMLElement}
 */
function renderRawSaveCard(onSaveRaw) {
  const button = createElement('button', { className: 'btn btn--block', text: M.rawAction, attrs: { type: 'button' } });
  button.addEventListener('click', onSaveRaw);
  return createElement('section', { className: 'card stack stack--tight' }, [
    createElement('h3', { className: 'card-title', text: M.rawTitle }),
    createElement('p', { className: 'hint', text: M.rawBody }),
    button,
  ]);
}

/**
 * 지금 글을 요약할 AI가 없을 때의 안내와 대체 방법 (prd.md F-902, F-904, F-906).
 * @param {Object} options
 * @param {'builtin-unavailable' | 'language-needs-gemini'} options.reason
 * @param {() => void} options.onOpenSettings
 * @param {() => void} options.onBack
 * @param {(() => void) | null} options.onSaveRaw 원문 저장 (저장할 글이 없으면 null이고 버튼을 보이지 않는다)
 * @returns {HTMLElement}
 */
export function renderUnavailableView({ reason, onOpenSettings, onBack, onSaveRaw }) {
  const copy = M.reasons[reason] ?? M.reasons['builtin-unavailable'];

  const settingsButton = createElement('button', {
    className: 'btn btn--primary btn--block',
    text: M.geminiAction,
    attrs: { type: 'button' },
  });
  settingsButton.addEventListener('click', onOpenSettings);

  const backButton = createElement('button', { className: 'btn btn--block', text: M.back, attrs: { type: 'button' } });
  backButton.addEventListener('click', onBack);

  return createElement('div', { className: 'stack' }, [
    createElement('div', { className: 'unavailable__intro' }, [
      createCatImage({ variant: 'sleep', size: 120, className: 'unavailable__cat' }),
      createElement('h2', { className: 'unavailable__title', text: copy.title, attrs: { tabindex: '-1' } }),
      createElement('p', { className: 'hint unavailable__body', text: copy.body }),
    ]),
    createElement('section', { className: 'card stack stack--tight' }, [
      createElement('h3', { className: 'card-title row' }, [M.geminiTitle, createChip(MESSAGES.common.optional, 'lilac')]),
      createElement('p', { className: 'hint', text: M.geminiBody }),
      settingsButton,
    ]),
    onSaveRaw ? renderRawSaveCard(onSaveRaw) : null,
    backButton,
    createElement('p', { className: 'notice notice--yellow', text: M.footer }),
  ]);
}
