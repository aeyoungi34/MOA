import { createElement } from '../../shared/components.js';

/**
 * @typedef {Object} KebabSubItem
 * @property {string} label
 * @property {boolean} checked 지금 고른 값이면 true (✓ 표시)
 * @property {() => void} onSelect
 */

/**
 * @typedef {Object} KebabMenuItem
 * @property {string} label
 * @property {() => void} [onSelect] 버튼 항목일 때
 * @property {string} [href] 링크 항목일 때 (새 탭으로 연다)
 * @property {string} [title]
 * @property {KebabSubItem[]} [children] 누르면 아래로 펼쳐지는 하위 목록일 때
 */

const ITEM_ATTRS = { tabindex: '-1' };

/**
 * @param {KebabMenuItem} item
 * @returns {HTMLElement}
 */
function createEntry(item) {
  if (item.href) {
    return createElement('a', {
      className: 'kebab__item',
      text: item.label,
      attrs: { role: 'menuitem', href: item.href, target: '_blank', rel: 'noopener noreferrer', title: item.title ?? null, ...ITEM_ATTRS },
    });
  }
  return createElement('button', { className: 'kebab__item', text: item.label, attrs: { type: 'button', role: 'menuitem', ...ITEM_ATTRS } });
}

/**
 * 하위 목록 항목. 고른 값은 ✓와 aria-checked로 알린다.
 * @param {KebabSubItem} child
 * @returns {HTMLElement}
 */
function createSubEntry(child) {
  return createElement('button', {
    className: 'kebab__item kebab__item--sub',
    attrs: { type: 'button', role: 'menuitemradio', 'aria-checked': String(child.checked), title: child.label, ...ITEM_ATTRS },
  }, [
    createElement('span', { className: 'kebab__check', text: child.checked ? '✓' : '', attrs: { 'aria-hidden': 'true' } }),
    createElement('span', { className: 'kebab__sub-label', text: child.label }),
  ]);
}

/**
 * 케밥 메뉴(⋮): 누르면 작은 메뉴가 열린다.
 * 바깥을 누르거나 Esc를 누르면 닫히고, 위·아래 화살표로 항목을 옮겨 다닌다.
 * 하위 목록이 있는 항목은 누르거나 → 키로 아래에 펼치고, ← 키로 접는다.
 * @param {Object} options
 * @param {string} options.label 버튼의 접근성 이름
 * @param {Record<string, string>} [options.buttonAttrs] 버튼에 붙일 속성 (포커스를 되돌릴 때 찾기 위해)
 * @param {KebabMenuItem[]} options.items
 * @returns {HTMLElement}
 */
export function createKebabMenu({ label, buttonAttrs = {}, items }) {
  const button = createElement('button', {
    className: 'kebab__button',
    text: '⋮',
    attrs: { type: 'button', 'aria-label': label, 'aria-haspopup': 'menu', 'aria-expanded': 'false', ...buttonAttrs },
  });
  const menu = createElement('div', { className: 'kebab__menu', attrs: { role: 'menu', 'aria-label': label, hidden: '' } });
  const wrapper = createElement('div', { className: 'kebab' }, [button, menu]);
  /** @type {{ toggle: HTMLElement, group: HTMLElement }[]} */
  const submenus = [];

  // 메뉴가 열려 있을 때만 문서 전체의 클릭을 듣고, 닫을 때 바로 해제한다.
  const onOutsideClick = (event) => {
    if (!wrapper.contains(event.target)) close(false);
  };

  /** 지금 보이는 항목만 화살표 이동 대상이다. (접힌 하위 목록은 건너뛴다) */
  const visibleEntries = () => [...menu.querySelectorAll('.kebab__item')].filter((entry) => !entry.closest('[hidden]'));

  function setSubmenu(submenu, expanded) {
    submenu.group.hidden = !expanded;
    submenu.toggle.setAttribute('aria-expanded', String(expanded));
  }

  function open(focusLast) {
    menu.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    document.addEventListener('click', onOutsideClick);
    const entries = visibleEntries();
    entries[focusLast ? entries.length - 1 : 0]?.focus();
  }

  function close(returnFocus) {
    if (menu.hidden) return;
    menu.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    submenus.forEach((submenu) => setSubmenu(submenu, false));
    document.removeEventListener('click', onOutsideClick);
    if (returnFocus) button.focus();
  }

  /**
   * @param {HTMLElement} entry
   * @param {() => void} [onSelect]
   */
  function bindSelect(entry, onSelect) {
    entry.addEventListener('click', () => {
      close(false);
      onSelect?.();
    });
  }

  for (const item of items) {
    const entry = createEntry(item);
    if (!item.children) {
      bindSelect(entry, item.onSelect);
      menu.append(entry);
      continue;
    }
    const subEntries = item.children.map((child) => {
      const subEntry = createSubEntry(child);
      bindSelect(subEntry, child.onSelect);
      return subEntry;
    });
    const group = createElement('div', { className: 'kebab__group', attrs: { role: 'group', 'aria-label': item.label, hidden: '' } }, subEntries);
    const submenu = { toggle: entry, group };
    submenus.push(submenu);
    entry.classList.add('kebab__item--toggle');
    entry.setAttribute('aria-haspopup', 'menu');
    entry.setAttribute('aria-expanded', 'false');
    entry.addEventListener('click', () => {
      setSubmenu(submenu, group.hidden);
      (group.hidden ? entry : subEntries[0])?.focus();
    });
    menu.append(entry, group);
  }

  button.addEventListener('click', () => (menu.hidden ? open(false) : close(true)));
  button.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    open(event.key === 'ArrowUp');
  });

  menu.addEventListener('keydown', (event) => {
    const entries = visibleEntries();
    const current = /** @type {HTMLElement} */ (document.activeElement);
    const index = entries.indexOf(current);
    const submenu = submenus.find((candidate) => candidate.toggle === current || candidate.group.contains(current));
    if (event.key === 'Escape') {
      event.preventDefault();
      close(true);
      return;
    }
    if (event.key === 'Tab') {
      close(false);
      return;
    }
    if (event.key === 'ArrowRight' && submenu?.toggle === current && submenu.group.hidden) {
      event.preventDefault();
      current.click();
      return;
    }
    if (event.key === 'ArrowLeft' && submenu && !submenu.group.hidden) {
      event.preventDefault();
      setSubmenu(submenu, false);
      submenu.toggle.focus();
      return;
    }
    const moves = { ArrowDown: 1, ArrowUp: -1 };
    if (event.key in moves) {
      event.preventDefault();
      entries[(index + moves[event.key] + entries.length) % entries.length].focus();
      return;
    }
    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      entries[event.key === 'Home' ? 0 : entries.length - 1].focus();
    }
  });

  return wrapper;
}
