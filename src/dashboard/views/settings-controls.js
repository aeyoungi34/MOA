/**
 * 설정 화면의 작은 부품: 한 줄(이름은 왼쪽, 조절 장치는 오른쪽), 켜고 끄는 스위치, ? 도움말, 목차 아이콘.
 * 넣는 글은 모두 textContent로 넣는다.
 */
import { MESSAGES } from '../../shared/messages.js';
import { createElement } from '../../shared/components.js';

const M = MESSAGES.dashboard.settings;
const SVG_NS = 'http://www.w3.org/2000/svg';

/** 목차 아이콘 (24×24 선). 색은 글자색을 따른다. */
const ICON_PATHS = Object.freeze({
  // 모니터
  display: ['M3 5h18v11H3z', 'M9 20h6', 'M12 16v4'],
  // 데이터 통
  data: ['M5 6c0-1.7 3.1-3 7-3s7 1.3 7 3-3.1 3-7 3-7-1.3-7-3z', 'M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6', 'M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3'],
  // 반짝임
  ai: ['M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z'],
});

/**
 * @param {keyof typeof ICON_PATHS} name
 * @returns {SVGSVGElement}
 */
export function createSettingsIcon(name) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  for (const [key, value] of Object.entries({
    viewBox: '0 0 24 24', width: '20', height: '20', fill: 'none', stroke: 'currentColor',
    'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false',
  })) svg.setAttribute(key, value);
  for (const d of ICON_PATHS[name]) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return /** @type {SVGSVGElement} */ (svg);
}

/**
 * 켜고 끄는 스위치. 체크박스에 role="switch"를 붙여 화면 읽기 프로그램이 "켜짐/꺼짐"으로 읽는다.
 * @param {{ id: string, checked?: boolean, disabled?: boolean, describedBy?: string }} options
 * @returns {HTMLInputElement}
 */
export function createSwitch({ id, checked = false, disabled = false, describedBy }) {
  return /** @type {HTMLInputElement} */ (createElement('input', {
    className: 'switch',
    attrs: { id, type: 'checkbox', role: 'switch', checked, disabled, 'aria-describedby': describedBy ?? null },
  }));
}

/**
 * ? 버튼: 누르면 바로 아래에 긴 설명이 펼쳐지고, 다시 누르면 접힌다.
 * @param {string} label 무엇에 대한 도움말인지 (버튼 이름에 쓴다)
 * @param {string} text
 * @returns {{ button: HTMLElement, bubble: HTMLElement }}
 */
function createHelp(label, text) {
  const bubble = createElement('p', { className: 'settings-help', text, attrs: { hidden: '' } });
  const button = createElement('button', {
    className: 'help-button',
    text: '?',
    attrs: { type: 'button', 'aria-label': M.helpLabel(label), 'aria-expanded': 'false' },
  });
  button.addEventListener('click', () => {
    bubble.hidden = !bubble.hidden;
    button.setAttribute('aria-expanded', String(!bubble.hidden));
  });
  return { button, bubble };
}

/**
 * 설정 한 줄: 왼쪽에 이름(과 ? 도움말)·짧은 설명, 오른쪽에 조절 장치.
 * @param {Object} options
 * @param {string} options.label
 * @param {string} [options.hint]      이름 아래 짧은 설명
 * @param {string} [options.help]      ? 버튼으로 펼치는 긴 설명
 * @param {string} [options.labelId]   이름 요소의 id (드롭다운·라디오 묶음이 이름으로 쓴다)
 * @param {string} [options.labelFor]  이름이 가리킬 입력 요소 id (스위치처럼 <label>로 이어 줄 때)
 * @param {string} [options.hintId]
 * @param {Node} options.control
 * @returns {HTMLElement}
 */
export function renderSettingsRow({ label, hint, help, labelId, labelFor, hintId, control }) {
  const labelElement = labelFor
    ? createElement('label', { className: 'settings-row__label', text: label, attrs: { id: labelId ?? null, for: labelFor } })
    : createElement('h3', { className: 'settings-row__label', text: label, attrs: { id: labelId ?? null } });
  const helpParts = help ? createHelp(label, help) : null;
  return createElement('div', { className: 'settings-row' }, [
    createElement('div', { className: 'settings-row__text' }, [
      createElement('div', { className: 'settings-row__title' }, [labelElement, helpParts?.button ?? null]),
      hint ? createElement('p', { className: 'hint', text: hint, attrs: { id: hintId ?? null } }) : null,
      helpParts?.bubble ?? null,
    ]),
    createElement('div', { className: 'settings-row__control' }, [control]),
  ]);
}
