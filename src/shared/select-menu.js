/**
 * 둥근 드롭다운: 누르면 칸 바로 아래에 목록이 이어 붙어 펼쳐진다. (사이드 패널·대시보드 공통)
 * Chrome 기본 <select>는 펼친 목록의 모양을 바꿀 수 없어서, 같은 동작을 버튼과 목록(listbox)으로 만든다.
 * 키보드: ↓·↑·Enter·Space로 열고, ↑·↓·Home·End로 옮기고, Enter·Space로 고르고, Esc로 닫는다.
 */
import { createElement } from './components.js';

/**
 * @typedef {Object} SelectMenuOption
 * @property {string} value
 * @property {string} label
 */

/**
 * @param {Object} options
 * @param {string} options.id       버튼 id (라벨의 for가 가리킨다)
 * @param {string} options.labelId  라벨 요소의 id (화면 읽기 프로그램이 "라벨, 지금 값"으로 읽도록)
 * @param {SelectMenuOption[]} options.options
 * @param {string} options.value
 * @param {(value: string) => void} options.onChange 다른 값을 골랐을 때만 불린다
 * @param {string} [options.describedBy] 버튼을 설명하는 요소의 id
 * @returns {{ element: HTMLElement, button: HTMLButtonElement, setOptions: (options: SelectMenuOption[], value: string) => void, setValue: (value: string) => void, focus: () => void }}
 */
export function createSelectMenu({ id, labelId, options, value, onChange, describedBy }) {
  let items = options;
  let selected = value;
  let active = 0;

  const valueText = createElement('span', { className: 'select-menu__value' });
  const button = /** @type {HTMLButtonElement} */ (createElement('button', {
    className: 'select-menu__button',
    attrs: {
      id,
      type: 'button',
      'aria-haspopup': 'listbox',
      'aria-expanded': 'false',
      'aria-controls': `${id}-listbox`,
      'aria-labelledby': `${labelId} ${id}`,
      'aria-describedby': describedBy ?? null,
    },
  }, [valueText, createElement('span', { className: 'select-menu__chevron', attrs: { 'aria-hidden': 'true' } })]));
  const list = createElement('ul', {
    className: 'select-menu__list',
    attrs: { id: `${id}-listbox`, role: 'listbox', tabindex: '-1', 'aria-labelledby': labelId, hidden: '' },
  });
  const element = createElement('div', { className: 'select-menu' }, [button, list]);

  const optionId = (index) => `${id}-option-${index}`;
  const selectedIndex = () => Math.max(0, items.findIndex((item) => item.value === selected));

  function renderOptions() {
    list.replaceChildren(...items.map((item, index) => {
      const option = createElement('li', {
        className: 'select-menu__option',
        text: item.label,
        attrs: { id: optionId(index), role: 'option', 'aria-selected': String(item.value === selected) },
      });
      // 마우스를 누르는 순간 목록이 포커스를 잃어 닫히지 않게 막는다.
      option.addEventListener('mousedown', (event) => event.preventDefault());
      option.addEventListener('click', () => choose(index));
      option.addEventListener('mousemove', () => setActive(index));
      return option;
    }));
    valueText.textContent = items[selectedIndex()]?.label ?? '';
  }

  function setActive(index) {
    active = index;
    [...list.children].forEach((option, position) => option.classList.toggle('is-active', position === index));
    list.setAttribute('aria-activedescendant', optionId(index));
    list.children[index]?.scrollIntoView({ block: 'nearest' });
  }

  // 목록이 열려 있을 때만 문서 전체의 클릭을 듣고, 닫을 때 바로 해제한다.
  const onOutsidePointer = (event) => {
    if (!element.contains(event.target)) close(false);
  };

  function open() {
    if (!list.hidden || items.length === 0) return;
    list.hidden = false;
    element.classList.add('is-open');
    button.setAttribute('aria-expanded', 'true');
    document.addEventListener('pointerdown', onOutsidePointer);
    setActive(selectedIndex());
    list.focus();
  }

  function close(returnFocus) {
    if (list.hidden) return;
    list.hidden = true;
    element.classList.remove('is-open');
    button.setAttribute('aria-expanded', 'false');
    list.removeAttribute('aria-activedescendant');
    document.removeEventListener('pointerdown', onOutsidePointer);
    if (returnFocus) button.focus();
  }

  function choose(index) {
    const next = items[index];
    close(true);
    if (!next || next.value === selected) return;
    selected = next.value;
    renderOptions();
    onChange(selected);
  }

  button.addEventListener('click', () => (list.hidden ? open() : close(true)));
  button.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    open();
  });

  list.addEventListener('keydown', (event) => {
    const last = items.length - 1;
    const moves = {
      ArrowDown: Math.min(active + 1, last),
      ArrowUp: Math.max(active - 1, 0),
      Home: 0,
      End: last,
    };
    if (event.key in moves) {
      event.preventDefault();
      setActive(moves[event.key]);
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      choose(active);
      return;
    }
    if (event.key === 'Escape') {
      // 대시보드 수정 양식은 Esc로 수정을 취소한다. 목록만 닫히도록 여기서 멈춘다.
      event.preventDefault();
      event.stopPropagation();
      close(true);
      return;
    }
    if (event.key === 'Tab') close(false);
  });
  // 키보드로 다른 곳에 포커스가 가면 닫는다. 버튼으로 옮겨 간 경우는 버튼의 click이 닫는다.
  list.addEventListener('blur', (event) => {
    if (event.relatedTarget !== button) close(false);
  });

  renderOptions();
  return {
    element,
    button,
    setOptions(nextOptions, nextValue) {
      items = nextOptions;
      selected = nextValue;
      renderOptions();
    },
    setValue(nextValue) {
      selected = nextValue;
      renderOptions();
    },
    focus: () => button.focus(),
  };
}
