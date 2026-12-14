/**
 * "무엇을 요약할까요?": [이 페이지] [파일] 중 하나를 고르는 카드 두 개.
 * 라디오 버튼이라 키보드 화살표로도 바꿀 수 있다.
 */
import { SOURCE_CHOICES } from '../../shared/constants.js';
import { MESSAGES } from '../../shared/messages.js';
import { createElement } from '../../shared/components.js';
import { createIcon } from './icons.js';

const M = MESSAGES.panel.setup.choice;

const OPTIONS = Object.freeze([
  { id: SOURCE_CHOICES.PAGE, icon: 'page', title: M.pageTitle, line: M.pageLine },
  { id: SOURCE_CHOICES.FILE, icon: 'file', title: M.fileTitle, line: M.fileLine },
]);

/**
 * @param {Object} options
 * @param {string} options.choice 지금 고른 값 (SOURCE_CHOICES)
 * @param {(choice: string) => void} options.onChange
 * @returns {{ element: HTMLElement, setDisabled: (disabled: boolean) => void }}
 */
export function createSourceChoice({ choice, onChange }) {
  const inputs = [];
  const cards = OPTIONS.map((option) => {
    const input = createElement('input', {
      className: 'visually-hidden',
      attrs: { type: 'radio', name: 'source-choice', value: option.id, checked: option.id === choice },
    });
    input.addEventListener('change', () => {
      if (input.checked) onChange(option.id);
    });
    inputs.push(input);
    return createElement('label', { className: 'choice-card' }, [
      input,
      createElement('span', { className: 'choice-card__icon' }, [createIcon(option.icon)]),
      createElement('span', { className: 'choice-card__title', text: option.title }),
      createElement('span', { className: 'choice-card__line', text: option.line }),
    ]);
  });

  const element = createElement('fieldset', { className: 'source-choice' }, [
    createElement('legend', { className: 'field-label', text: M.question }),
    createElement('div', { className: 'source-choice__cards' }, cards),
  ]);

  return {
    element,
    /** 요약하는 동안에는 대상을 바꾸지 못하게 한다. */
    setDisabled(disabled) {
      inputs.forEach((input) => { input.disabled = disabled; });
    },
  };
}
