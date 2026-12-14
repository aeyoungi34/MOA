import { createElement } from '../../shared/components.js';

/**
 * @typedef {Object} KebabSubItem
 * @property {string} label
 * @property {boolean} [checked] 고르는 목록(예: 카테고리)이면 지금 값에 true (✓ 표시). 실행 목록이면 비운다.
 * @property {() => void} onSelect
 */

/**
 * @typedef {Object} KebabMenuItem
 * @property {string} label
 * @property {() => void} [onSelect] 버튼 항목일 때
 * @property {string} [href] 링크 항목일 때 (새 탭으로 연다)
 * @property {string} [title]
 * @property {KebabSubItem[]} [children] 누르면 옆에 따로 뜨는 하위 목록일 때
 */

const ITEM_ATTRS = { tabindex: '-1' };
// 하위 목록이 화면 오른쪽 끝에서 이만큼은 떨어져 있어야 오른쪽에 연다. (안 되면 왼쪽)
const VIEWPORT_GAP = 8;

let submenuCount = 0;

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
 * 하위 목록 항목. 고르는 목록이면 고른 값을 ✓와 aria-checked로 알린다.
 * @param {KebabSubItem} child
 * @returns {HTMLElement}
 */
function createSubEntry(child) {
  const isChoice = typeof child.checked === 'boolean';
  return createElement('button', {
    className: 'kebab__item kebab__item--sub',
    attrs: {
      type: 'button',
      role: isChoice ? 'menuitemradio' : 'menuitem',
      'aria-checked': isChoice ? String(child.checked) : null,
      title: child.label,
      ...ITEM_ATTRS,
    },
  }, [
    isChoice ? createElement('span', { className: 'kebab__check', text: child.checked ? '✓' : '', attrs: { 'aria-hidden': 'true' } }) : null,
    createElement('span', { className: 'kebab__sub-label', text: child.label }),
  ]);
}

/**
 * 항목 목록 안에서 위·아래·처음·끝 키로 포커스를 옮긴다. 옮겼으면 true.
 * @param {KeyboardEvent} event
 * @param {HTMLElement[]} entries
 * @returns {boolean}
 */
function moveFocus(event, entries) {
  const index = entries.indexOf(/** @type {HTMLElement} */ (document.activeElement));
  const targets = {
    ArrowDown: () => entries[(index + 1) % entries.length],
    ArrowUp: () => entries[(index - 1 + entries.length) % entries.length],
    Home: () => entries[0],
    End: () => entries[entries.length - 1],
  };
  if (!(event.key in targets)) return false;
  event.preventDefault();
  targets[event.key]()?.focus();
  return true;
}

/**
 * 케밥 메뉴(⋮): 누르면 작은 메뉴가 열린다.
 * 바깥을 누르거나 Esc를 누르면 닫히고, 위·아래 화살표로 항목을 옮겨 다닌다.
 * 하위 목록이 있는 항목은 누르거나 → 키로 메뉴 옆에 목록을 띄우고, ← 키나 Esc로 닫는다.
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
  /** @type {HTMLElement[]} 메뉴 첫 단계의 항목 (하위 목록 안의 항목은 빼고) */
  const topEntries = [];
  /** @type {{ toggle: HTMLElement, panel: HTMLElement, entries: HTMLElement[] }[]} */
  const submenus = [];

  // 메뉴가 열려 있을 때만 문서 전체의 클릭을 듣고, 닫을 때 바로 해제한다.
  const onOutsideClick = (event) => {
    if (!wrapper.contains(event.target)) close(false);
  };

  /**
   * 하위 목록을 열고, 오른쪽에 자리가 없으면 왼쪽에 연다.
   * 위치는 열린 뒤에야 잴 수 있어서, 먼저 오른쪽에 열고 넘치면 왼쪽으로 옮긴다.
   */
  function openSubmenu(submenu) {
    submenus.forEach((other) => { if (other !== submenu) closeSubmenu(other); });
    submenu.panel.hidden = false;
    submenu.toggle.setAttribute('aria-expanded', 'true');
    submenu.panel.classList.remove('kebab__submenu--left');
    if (submenu.panel.getBoundingClientRect().right > window.innerWidth - VIEWPORT_GAP) {
      submenu.panel.classList.add('kebab__submenu--left');
    }
  }

  function closeSubmenu(submenu) {
    submenu.panel.hidden = true;
    submenu.toggle.setAttribute('aria-expanded', 'false');
  }

  function open(focusLast) {
    menu.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    document.addEventListener('click', onOutsideClick);
    topEntries[focusLast ? topEntries.length - 1 : 0]?.focus();
  }

  function close(returnFocus) {
    if (menu.hidden) return;
    menu.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    submenus.forEach(closeSubmenu);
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
    topEntries.push(entry);
    if (!item.children) {
      bindSelect(entry, item.onSelect);
      menu.append(entry);
      continue;
    }
    submenuCount += 1;
    const panelId = `kebab-submenu-${submenuCount}`;
    const subEntries = item.children.map((child) => {
      const subEntry = createSubEntry(child);
      bindSelect(subEntry, child.onSelect);
      return subEntry;
    });
    const panel = createElement('div', {
      className: 'kebab__submenu',
      attrs: { id: panelId, role: 'menu', 'aria-label': item.label, hidden: '' },
    }, subEntries);
    const submenu = { toggle: entry, panel, entries: subEntries };
    submenus.push(submenu);
    entry.classList.add('kebab__item--toggle');
    entry.setAttribute('aria-haspopup', 'menu');
    entry.setAttribute('aria-expanded', 'false');
    entry.setAttribute('aria-controls', panelId);
    entry.addEventListener('click', () => {
      if (!panel.hidden) {
        closeSubmenu(submenu);
        return;
      }
      openSubmenu(submenu);
      subEntries[0]?.focus();
    });

    // 하위 목록 안의 키: 위·아래로 이동, ←·Esc로 닫고 [이동하기]로 돌아간다.
    panel.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowLeft' || event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeSubmenu(submenu);
        entry.focus();
        return;
      }
      if (event.key === 'Tab') return;
      event.stopPropagation();
      moveFocus(event, subEntries);
    });
    menu.append(createElement('div', { className: 'kebab__branch' }, [entry, panel]));
  }

  button.addEventListener('click', () => (menu.hidden ? open(false) : close(true)));
  button.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    open(event.key === 'ArrowUp');
  });

  menu.addEventListener('keydown', (event) => {
    const current = /** @type {HTMLElement} */ (document.activeElement);
    const submenu = submenus.find((candidate) => candidate.toggle === current);
    if (event.key === 'Escape') {
      event.preventDefault();
      close(true);
      return;
    }
    if (event.key === 'Tab') {
      close(false);
      return;
    }
    if (event.key === 'ArrowRight' && submenu) {
      event.preventDefault();
      openSubmenu(submenu);
      submenu.entries[0]?.focus();
      return;
    }
    // 첫 단계에서 다른 항목으로 옮기면 열려 있던 하위 목록은 닫는다.
    if (moveFocus(event, topEntries)) submenus.forEach(closeSubmenu);
  });

  return wrapper;
}
