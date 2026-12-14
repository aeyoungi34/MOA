/**
 * 사이드 패널과 대시보드가 함께 쓰는 작은 화면 부품.
 * 글은 모두 textContent로 넣는다. (웹페이지·AI 글을 HTML로 해석하지 않기 위해)
 */

/**
 * @typedef {Object} ElementOptions
 * @property {string} [className]
 * @property {string} [text]
 * @property {Record<string, string | number | boolean | null | undefined>} [attrs]
 *   false, null, undefined는 속성을 붙이지 않고, true는 값 없는 속성으로 붙인다.
 */

/**
 * @param {string} tag
 * @param {ElementOptions} [options]
 * @param {Array<Node | string | null | undefined | false>} [children]
 * @returns {HTMLElement}
 */
export function createElement(tag, options = {}, children = []) {
  const element = document.createElement(tag);
  if (options.className) element.className = options.className;
  if (options.text !== undefined) element.textContent = options.text;
  for (const [name, value] of Object.entries(options.attrs ?? {})) {
    if (value === false || value === null || value === undefined) continue;
    element.setAttribute(name, value === true ? '' : String(value));
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    element.append(child);
  }
  return element;
}

/**
 * "a.b.c" 경로로 문구를 찾는다.
 * @param {object} messages
 * @param {string} path
 * @returns {string | undefined}
 */
function findMessage(messages, path) {
  const value = path.split('.').reduce((node, key) => node?.[key], messages);
  return typeof value === 'string' ? value : undefined;
}

/**
 * HTML에 적힌 data-msg, data-msg-placeholder, data-msg-aria-label, data-msg-title 속성을 문구로 채운다.
 * 문구를 messages.js 한 곳에서 관리하기 위해서다.
 * @param {ParentNode} root
 * @param {object} messages
 */
export function fillMessageText(root, messages) {
  const targets = [
    ['data-msg', (element, text) => { element.textContent = text; }],
    ['data-msg-placeholder', (element, text) => { element.setAttribute('placeholder', text); }],
    ['data-msg-aria-label', (element, text) => { element.setAttribute('aria-label', text); }],
    ['data-msg-title', (element, text) => { element.setAttribute('title', text); }],
  ];
  for (const [attribute, apply] of targets) {
    for (const element of root.querySelectorAll(`[${attribute}]`)) {
      const text = findMessage(messages, element.getAttribute(attribute) ?? '');
      if (text === undefined) {
        console.warn(`[MOA] 문구를 찾지 못했어요: ${element.getAttribute(attribute)}`);
        continue;
      }
      apply(element, text);
    }
  }
}

/**
 * @typedef {Object} TabDefinition
 * @property {string} id
 * @property {string} label
 */

/**
 * 탭 목록을 만든다. 왼쪽·오른쪽 화살표로도 옮겨 다닐 수 있다.
 * @param {Object} options
 * @param {string} options.label       화면 읽기 프로그램용 이름
 * @param {TabDefinition[]} options.tabs
 * @param {string} options.activeId
 * @param {string} options.panelId     탭이 가리키는 내용 영역 id
 * @param {(id: string) => void} options.onSelect
 * @param {string} [options.className]
 * @returns {{ element: HTMLElement, setActive: (id: string) => void }}
 */
export function createTabs({ label, tabs, activeId, panelId, onSelect, className = '' }) {
  const list = createElement('div', {
    className: `tabs ${className}`.trim(),
    attrs: { role: 'tablist', 'aria-label': label },
  });

  const buttons = tabs.map((tab) => {
    const button = createElement('button', {
      className: 'tabs__tab',
      text: tab.label,
      attrs: { type: 'button', role: 'tab', id: `tab-${tab.id}`, 'aria-controls': panelId },
    });
    button.dataset.tabId = tab.id;
    button.addEventListener('click', () => {
      setActive(tab.id);
      onSelect(tab.id);
    });
    list.append(button);
    return button;
  });

  function setActive(id) {
    for (const button of buttons) {
      const selected = button.dataset.tabId === id;
      button.setAttribute('aria-selected', String(selected));
      button.tabIndex = selected ? 0 : -1;
    }
  }

  list.addEventListener('keydown', (event) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    const current = buttons.findIndex((button) => button === document.activeElement);
    if (current === -1) return;
    event.preventDefault();
    const next = buttons[(current + step + buttons.length) % buttons.length];
    next.focus();
    next.click();
  });

  setActive(activeId);
  return { element: list, setActive };
}

/**
 * 버튼처럼 보이는 라디오 묶음. 진짜 라디오 입력이라 키보드 화살표로 고를 수 있다.
 * @param {Object} options
 * @param {string} options.name
 * @param {string} options.label
 * @param {{ value: string, label: string }[]} options.options
 * @param {string} options.value
 * @param {(value: string) => void} options.onChange
 * @param {string} [options.className]
 * @returns {HTMLElement}
 */
export function createSegmented({ name, label, options, value, onChange, className = '' }) {
  const group = createElement('div', {
    className: `segmented ${className}`.trim(),
    attrs: { role: 'radiogroup', 'aria-label': label },
  });
  for (const option of options) {
    const input = createElement('input', {
      className: 'visually-hidden',
      attrs: { type: 'radio', name, value: option.value, checked: option.value === value },
    });
    input.addEventListener('change', () => {
      if (input.checked) onChange(option.value);
    });
    group.append(
      createElement('label', { className: 'segmented__option' }, [
        input,
        createElement('span', { text: option.label }),
      ]),
    );
  }
  return group;
}

/**
 * @param {string} text
 * @param {string} [tone]  constants.js의 TONES 중 하나
 * @returns {HTMLElement}
 */
export function createChip(text, tone = 'yellow') {
  return createElement('span', { className: `chip chip--${tone}`, text });
}

/**
 * 키워드 목록: 상자나 색 없이 "#키워드" 글자로 나란히 보여 준다. (사이드 패널과 대시보드가 같이 쓴다)
 * @param {string[]} keywords
 * @param {Object} options
 * @param {string} options.label 목록의 접근성 이름
 * @param {(text: string) => Node} [options.renderText] 글자를 다르게 그릴 때 (예: 검색어 강조)
 * @returns {HTMLElement}
 */
export function createKeywordList(keywords, { label, renderText }) {
  return createElement('ul', { className: 'keyword-list', attrs: { 'aria-label': label } }, keywords.map((keyword) => {
    const text = `#${keyword}`;
    return createElement('li', { className: 'keyword-list__item' }, [renderText ? renderText(text) : text]);
  }));
}

/**
 * 고양이 캐릭터. 장식이라 alt를 비우고, 장식 끄기·깔끔형에서는 CSS로 숨긴다.
 * @param {{ variant?: 'face' | 'sleep', size?: number, className?: string }} [options]
 * @returns {HTMLImageElement}
 */
export function createCatImage({ variant = 'face', size = 40, className = '' } = {}) {
  const src = new URL(`../../assets/characters/cat-${variant}.svg`, import.meta.url).href;
  return /** @type {HTMLImageElement} */ (createElement('img', {
    className: `decor ${className}`.trim(),
    attrs: { src, alt: '', width: size, height: size },
  }));
}

/**
 * @param {Object} options
 * @param {string} options.title
 * @param {string} options.body
 * @param {HTMLElement} [options.action]
 * @returns {HTMLElement}
 */
export function createEmptyState({ title, body, action }) {
  return createElement('div', { className: 'empty-state' }, [
    createCatImage({ variant: 'sleep', size: 96, className: 'empty-state__cat' }),
    createElement('h2', { className: 'empty-state__title', text: title }),
    createElement('p', { className: 'empty-state__body', text: body }),
    action,
  ]);
}

/**
 * 삭제·버리기 전에 보여 주는 확인 상자. 실수로 누르지 않게 [취소]에 먼저 포커스를 둔다.
 * @param {Object} options
 * @param {string} options.message
 * @param {string} options.confirmLabel
 * @param {string} options.cancelLabel
 * @param {() => void} options.onConfirm
 * @param {() => void} options.onCancel
 * @param {boolean} [options.busy] 작업 중이면 두 버튼을 잠근다
 * @returns {{ element: HTMLElement, focus: () => void }}
 */
export function createConfirmBox({ message, confirmLabel, cancelLabel, onConfirm, onCancel, busy = false }) {
  const messageId = `confirm-${Math.random().toString(36).slice(2)}`;
  const confirm = createElement('button', { className: 'btn btn--small btn--danger', text: confirmLabel, attrs: { type: 'button', disabled: busy } });
  const cancel = createElement('button', { className: 'btn btn--small', text: cancelLabel, attrs: { type: 'button', disabled: busy } });
  confirm.addEventListener('click', onConfirm);
  cancel.addEventListener('click', onCancel);
  const element = createElement('div', {
    className: 'confirm-box',
    attrs: { role: 'group', 'aria-labelledby': messageId },
  }, [
    createElement('p', { className: 'confirm-box__message', text: message, attrs: { id: messageId } }),
    createElement('div', { className: 'row' }, [confirm, cancel]),
  ]);
  element.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !busy) onCancel();
  });
  return { element, focus: () => cancel.focus() };
}

/**
 * 카테고리 이름을 적는 작은 입력 양식 (새로 만들기, 이름 바꾸기).
 * @param {Object} options
 * @param {string} options.id         입력칸 id (한 화면에서 겹치지 않게)
 * @param {string} options.label      입력칸 이름 (화면 낭독기용)
 * @param {string} options.submitLabel
 * @param {string} options.cancelLabel
 * @param {string} [options.value]
 * @param {string} [options.error]    보여 줄 오류 문구
 * @param {boolean} [options.busy]
 * @param {number} [options.maxLength]
 * @param {(name: string) => void} options.onSubmit
 * @param {() => void} options.onCancel
 * @returns {{ element: HTMLElement, focus: () => void }}
 */
export function createNameForm({ id, label, submitLabel, cancelLabel, value = '', error = '', busy = false, maxLength, onSubmit, onCancel }) {
  const errorId = `${id}-error`;
  const input = createElement('input', {
    className: 'field',
    attrs: {
      id, type: 'text', autocomplete: 'off', 'aria-label': label, placeholder: label, maxlength: maxLength,
      'aria-invalid': error ? 'true' : null, 'aria-describedby': error ? errorId : null, disabled: busy,
    },
  });
  input.value = value;
  const cancel = createElement('button', { className: 'btn btn--small', text: cancelLabel, attrs: { type: 'button', disabled: busy } });
  cancel.addEventListener('click', onCancel);
  const form = createElement('form', { className: 'name-form' }, [
    input,
    createElement('div', { className: 'row' }, [
      createElement('button', { className: 'btn btn--small btn--primary', text: submitLabel, attrs: { type: 'submit', disabled: busy } }),
      cancel,
    ]),
    error ? createElement('p', { className: 'hint hint--warning', text: error, attrs: { id: errorId, role: 'alert' } }) : null,
  ]);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    onSubmit(input.value);
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !busy) onCancel();
  });
  return {
    element: form,
    focus: () => {
      input.focus();
      input.select();
    },
  };
}
