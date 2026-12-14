/**
 * 설정 화면: 왼쪽 목차([화면] [내 데이터] [AI 연결])와 오른쪽 카드 세 개.
 * 카드 안은 "이름은 왼쪽, 조절 장치는 오른쪽" 줄을 얇은 선으로 나눈다.
 */
import { APPEARANCE_OPTIONS } from '../../shared/constants.js';
import { MESSAGES } from '../../shared/messages.js';
import { createElement, createSegmented } from '../../shared/components.js';
import { createSelectMenu } from '../../shared/select-menu.js';
import { createSettingsIcon, createSwitch, renderSettingsRow } from './settings-controls.js';
import { renderAiCard } from './settings-ai.js';

const M = MESSAGES.dashboard.settings;

const SECTIONS = Object.freeze([
  { id: 'settings-display', icon: 'display', label: M.designTitle },
  { id: 'settings-data', icon: 'data', label: M.dataTitle },
  { id: 'settings-ai', icon: 'ai', label: M.aiTitle },
]);

/**
 * 테마 미리보기 상자의 밝기를 현재 밝기에 맞춘다.
 * 미리보기는 data-theme을 따로 달고 있어서 themes.css의 해당 테마 색으로 그려진다.
 * @param {ParentNode} root
 */
export function syncThemePreviews(root) {
  const mode = document.documentElement.dataset.mode ?? 'light';
  for (const preview of root.querySelectorAll('[data-theme-preview]')) {
    preview.dataset.mode = mode;
  }
}

/**
 * 테마 고르기: 미리보기 카드 두 개. 고른 카드는 포인트 색 선으로 알린다.
 * @param {string} current
 * @param {(theme: string) => void} onChange
 */
function renderThemePicker(current, onChange) {
  const group = createElement('div', { className: 'theme-picker', attrs: { role: 'radiogroup', 'aria-labelledby': 'settings-theme-label' } });
  for (const theme of APPEARANCE_OPTIONS.themes) {
    const input = createElement('input', { className: 'visually-hidden', attrs: { type: 'radio', name: 'theme', value: theme, checked: theme === current } });
    input.addEventListener('change', () => {
      if (input.checked) onChange(theme);
    });
    const preview = createElement('div', { className: 'theme-preview', attrs: { 'aria-hidden': 'true', 'data-theme': theme } }, [
      createElement('span', { className: 'theme-preview__line theme-preview__line--title' }),
      createElement('span', { className: 'theme-preview__line' }),
      createElement('span', { className: 'theme-preview__line theme-preview__line--accent' }),
    ]);
    preview.dataset.themePreview = '';
    group.append(createElement('label', { className: 'theme-option' }, [
      input,
      preview,
      createElement('span', { className: 'theme-option__name', text: M.themes[theme].name }),
    ]));
  }
  return group;
}

/**
 * 포인트 색 고르기: 동그라미 여섯 개. 이름은 화면 읽기 프로그램용으로 숨겨 두고, 고른 이름은 줄 왼쪽에 보여 준다.
 * @param {string} current
 * @param {(accent: string) => void} onChange
 */
function renderAccentPicker(current, onChange) {
  const group = createElement('div', { className: 'accent-picker', attrs: { role: 'radiogroup', 'aria-labelledby': 'settings-accent-label' } });
  for (const accent of APPEARANCE_OPTIONS.accents) {
    const input = createElement('input', {
      className: 'visually-hidden',
      attrs: { type: 'radio', name: 'accent', value: accent, checked: accent === current },
    });
    input.addEventListener('change', () => {
      if (input.checked) onChange(accent);
    });
    group.append(createElement('label', { className: 'accent-option', attrs: { title: M.accents[accent] } }, [
      input,
      createElement('span', { className: 'accent-option__dot', attrs: { 'data-accent': accent, 'aria-hidden': 'true' } }),
      createElement('span', { className: 'visually-hidden', text: M.accents[accent] }),
    ]));
  }
  return group;
}

/**
 * @param {string} name
 * @param {string} labelId
 * @param {string} value
 * @param {string[]} values
 * @param {Record<string, string>} labels
 * @param {(value: string) => void} onChange
 */
function renderSegmented(name, labelId, value, values, labels, onChange) {
  const group = createSegmented({ name, label: '', value, options: values.map((option) => ({ value: option, label: labels[option] })), onChange });
  group.removeAttribute('aria-label');
  group.setAttribute('aria-labelledby', labelId);
  return group;
}

/**
 * @param {string} id
 * @param {string} title
 * @param {Node[]} rows
 */
function renderCard(id, title, rows) {
  return createElement('section', { className: 'card settings-card', attrs: { id, 'aria-labelledby': `${id}-title` } }, [
    createElement('h2', { className: 'settings-card__title', text: title, attrs: { id: `${id}-title` } }),
    ...rows,
  ]);
}

/**
 * [화면] 카드: 테마, 밝기, 포인트 색, 글자 크기, 캐릭터·장식.
 * @param {import('../../shared/theme/theme.js').Appearance} appearance
 * @param {(partial: Partial<import('../../shared/theme/theme.js').Appearance>) => void} onAppearanceChange
 */
function renderDisplayCard(appearance, onAppearanceChange) {
  const change = (partial) => {
    onAppearanceChange(partial);
    syncThemePreviews(document);
  };
  const accentName = createElement('span', { text: M.accents[appearance.accent] });
  const decorSwitch = createSwitch({ id: 'settings-decor', checked: appearance.decor, describedBy: 'settings-decor-hint' });
  decorSwitch.addEventListener('change', () => change({ decor: decorSwitch.checked }));

  const card = renderCard('settings-display', M.designTitle, [
    renderSettingsRow({
      label: M.themeLabel,
      labelId: 'settings-theme-label',
      control: renderThemePicker(appearance.theme, (theme) => change({ theme })),
    }),
    renderSettingsRow({
      label: M.modeLabel,
      labelId: 'settings-mode-label',
      control: renderSegmented('mode', 'settings-mode-label', appearance.mode, APPEARANCE_OPTIONS.modes, M.modes, (mode) => change({ mode })),
    }),
    renderSettingsRow({
      label: M.accentLabel,
      labelId: 'settings-accent-label',
      control: renderAccentPicker(appearance.accent, (accent) => {
        accentName.textContent = M.accents[accent];
        change({ accent });
      }),
    }),
    renderSettingsRow({
      label: M.fontSizeLabel,
      labelId: 'settings-font-label',
      control: renderSegmented('font-size', 'settings-font-label', appearance.fontSize, APPEARANCE_OPTIONS.fontSizes, M.fontSizes, (fontSize) => change({ fontSize })),
    }),
    renderSettingsRow({
      label: M.decorLabel,
      labelFor: 'settings-decor',
      hint: M.decorHint,
      hintId: 'settings-decor-hint',
      help: M.decorHelp,
      control: decorSwitch,
    }),
  ]);
  // 포인트 색 줄의 이름 아래에 지금 고른 색 이름을 둔다.
  card.querySelector('#settings-accent-label')?.closest('.settings-row__text')
    ?.append(createElement('p', { className: 'hint', attrs: { 'aria-hidden': 'true' } }, [accentName]));
  syncThemePreviews(card);
  return card;
}

/** [내 데이터] 카드. 내보내기·가져오기·기록 지우기는 아직 모양만 있다. (내보내기 단계에서 연결) */
function renderDataCard() {
  const button = (text, extra = '') => createElement('button', { className: `btn ${extra}`.trim(), text, attrs: { type: 'button' } });
  const exportFormat = createSelectMenu({
    id: 'settings-export-format',
    labelId: 'settings-export-label',
    options: M.exportFormats.map((label) => ({ value: label, label })),
    value: M.exportFormats[0],
    onChange: () => {},
  });
  return renderCard('settings-data', M.dataTitle, [
    renderSettingsRow({
      label: M.exportLabel,
      labelId: 'settings-export-label',
      hint: M.exportHint,
      control: createElement('div', { className: 'settings-inline' }, [exportFormat.element, button(M.exportAction)]),
    }),
    renderSettingsRow({ label: M.importLabel, hint: M.importHint, control: button(M.importAction) }),
    renderSettingsRow({
      label: M.historyLabel,
      hint: M.historyHint,
      help: M.historyHelp,
      control: button(M.historyAction, 'btn--danger'),
    }),
  ]);
}

/**
 * 왼쪽 목차. 누르면 그 카드로 부드럽게 옮겨 가고, 누른 항목을 표시한다.
 * @returns {HTMLElement}
 */
function renderNav() {
  const links = SECTIONS.map((section, index) => {
    const link = createElement('a', {
      className: 'settings-nav__link',
      attrs: { href: `#${section.id}`, 'aria-current': index === 0 ? 'true' : null },
    }, [createSettingsIcon(section.icon), createElement('span', { text: section.label })]);
    link.addEventListener('click', (event) => {
      // 주소의 #settings를 지키기 위해 기본 이동 대신 직접 스크롤한다.
      event.preventDefault();
      links.forEach((other) => other.removeAttribute('aria-current'));
      link.setAttribute('aria-current', 'true');
      const target = document.getElementById(section.id);
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      target?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
      target?.querySelector('h2')?.focus({ preventScroll: true });
    });
    return link;
  });
  return createElement('nav', { className: 'settings-nav', attrs: { 'aria-label': M.navLabel } }, links);
}

/**
 * 설정 화면.
 * @param {Object} options
 * @param {import('../../shared/theme/theme.js').Appearance} options.appearance
 * @param {(partial: Partial<import('../../shared/theme/theme.js').Appearance>) => void} options.onAppearanceChange
 * @param {import('./settings-ai.js').GeminiActions} options.gemini
 * @returns {HTMLElement}
 */
export function renderSettings({ appearance, onAppearanceChange, gemini }) {
  const cards = [renderDisplayCard(appearance, onAppearanceChange), renderDataCard(), renderAiCard(gemini)];
  // 목차에서 옮겨 간 뒤 제목에 포커스를 둘 수 있게 한다. (Tab 순서에는 넣지 않는다)
  cards.forEach((card) => card.querySelector('h2')?.setAttribute('tabindex', '-1'));
  return createElement('div', { className: 'settings' }, [
    renderNav(),
    createElement('div', { className: 'settings__cards' }, cards),
  ]);
}
