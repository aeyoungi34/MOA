import { APPEARANCE_OPTIONS } from '../../shared/constants.js';
import { MESSAGES } from '../../shared/messages.js';
import { createChip, createElement, createSegmented } from '../../shared/components.js';

const M = MESSAGES.dashboard.settings;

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

function renderField(label, control, hint) {
  return createElement('div', { className: 'settings-field' }, [
    createElement('h3', { className: 'settings-field__label', text: label }),
    control,
    hint ? createElement('p', { className: 'hint', text: hint }) : null,
  ]);
}

function renderThemePicker(current, onChange) {
  const group = createElement('div', { className: 'theme-picker', attrs: { role: 'radiogroup', 'aria-label': M.themeLabel } });
  for (const theme of APPEARANCE_OPTIONS.themes) {
    const input = createElement('input', { attrs: { type: 'radio', name: 'theme', value: theme, checked: theme === current } });
    input.addEventListener('change', () => {
      if (input.checked) onChange(theme);
    });
    const preview = createElement('div', { className: 'theme-preview', attrs: { 'aria-hidden': 'true', 'data-theme': theme } }, [
      createElement('span', { className: 'theme-preview__line theme-preview__line--title' }),
      createElement('span', { className: 'theme-preview__line' }),
      createElement('span', { className: 'theme-preview__line theme-preview__line--short' }),
      createElement('span', { className: 'theme-preview__line theme-preview__line--accent' }),
    ]);
    preview.dataset.themePreview = '';
    group.append(
      createElement('label', { className: 'theme-option' }, [
        createElement('span', { className: 'theme-option__name' }, [input, M.themes[theme].name]),
        preview,
        createElement('span', { className: 'hint', text: M.themes[theme].description }),
      ]),
    );
  }
  return group;
}

function renderAccentPicker(current, onChange) {
  const group = createElement('div', { className: 'accent-picker', attrs: { role: 'radiogroup', 'aria-label': M.accentLabel } });
  for (const accent of APPEARANCE_OPTIONS.accents) {
    const input = createElement('input', {
      className: 'visually-hidden',
      attrs: { type: 'radio', name: 'accent', value: accent, checked: accent === current },
    });
    input.addEventListener('change', () => {
      if (input.checked) onChange(accent);
    });
    group.append(
      createElement('label', { className: 'accent-option' }, [
        input,
        createElement('span', { className: 'accent-option__dot', attrs: { 'data-accent': accent, 'aria-hidden': 'true' } }),
        createElement('span', { className: 'accent-option__name', text: M.accents[accent] }),
      ]),
    );
  }
  return group;
}

function renderDesignCard(appearance, onAppearanceChange) {
  const change = (partial) => {
    onAppearanceChange(partial);
    syncThemePreviews(document);
  };
  const decorInput = createElement('input', { attrs: { type: 'checkbox', checked: appearance.decor } });
  decorInput.addEventListener('change', () => change({ decor: decorInput.checked }));

  const card = createElement('section', { className: 'card stack' }, [
    createElement('h2', { className: 'card-title', text: M.designTitle }),
    renderField(M.themeLabel, renderThemePicker(appearance.theme, (theme) => change({ theme }))),
    renderField(M.modeLabel, createSegmented({
      name: 'mode',
      label: M.modeLabel,
      value: appearance.mode,
      options: APPEARANCE_OPTIONS.modes.map((mode) => ({ value: mode, label: M.modes[mode] })),
      onChange: (mode) => change({ mode }),
    })),
    renderField(M.accentLabel, renderAccentPicker(appearance.accent, (accent) => change({ accent }))),
    renderField(M.fontSizeLabel, createSegmented({
      name: 'font-size',
      label: M.fontSizeLabel,
      value: appearance.fontSize,
      options: APPEARANCE_OPTIONS.fontSizes.map((size) => ({ value: size, label: M.fontSizes[size] })),
      onChange: (fontSize) => change({ fontSize }),
    })),
    renderField(
      M.decorLabel,
      createElement('label', { className: 'check' }, [decorInput, createElement('span', { className: 'check__label', text: M.decorToggle })]),
      M.decorHint,
    ),
  ]);
  syncThemePreviews(card);
  return card;
}

function renderDataCard() {
  const button = (text) => createElement('button', { className: 'btn btn--small', text, attrs: { type: 'button' } });
  return createElement('section', { className: 'card stack' }, [
    createElement('h2', { className: 'card-title', text: M.dataTitle }),
    renderField(M.exportLabel, createElement('div', { className: 'row row--wrap' }, M.exportFormats.map(button)), M.exportHint),
    renderField(M.importLabel, createElement('div', {}, [button(M.importAction)])),
    renderField(M.historyLabel, createElement('div', {}, [button(M.historyAction)]), M.historyHint),
  ]);
}

/**
 * @typedef {Object} GeminiView
 * @property {boolean} enabled
 * @property {boolean} consent
 * @property {boolean} hasKey 저장된 키가 있는지 (키 자체는 화면에 돌려주지 않는다)
 */

/**
 * @typedef {Object} GeminiActions
 * @property {() => Promise<GeminiView>} load
 * @property {(input: { enabled: boolean, consent: boolean, apiKey: string }) => Promise<GeminiView & { status: string }>} save
 *   클릭 처리 안에서 바로 불러야 한다. (Chrome 권한 요청은 사용자 동작이 필요하다)
 * @property {() => Promise<GeminiView & { status: string }>} clearKey
 */

/**
 * @param {GeminiActions} gemini
 * @returns {HTMLElement}
 */
function renderAiCard(gemini) {
  const enabledInput = createElement('input', { attrs: { type: 'checkbox', name: 'gemini-enabled', disabled: true } });
  const consentInput = createElement('input', { attrs: { type: 'checkbox', name: 'gemini-consent', disabled: true } });
  const keyInput = createElement('input', {
    className: 'field',
    attrs: {
      id: 'gemini-api-key',
      type: 'password',
      autocomplete: 'off',
      spellcheck: 'false',
      placeholder: M.apiKeyPlaceholder,
      'aria-describedby': 'gemini-api-key-hint',
      disabled: true,
    },
  });
  const saveButton = createElement('button', { className: 'btn btn--primary btn--small', text: M.aiSave, attrs: { type: 'button', disabled: true } });
  const clearButton = createElement('button', { className: 'btn btn--small', text: M.aiClearKey, attrs: { type: 'button', disabled: true } });
  const status = createElement('p', { className: 'hint', text: M.aiStatus.loading, attrs: { role: 'status' } });
  let hasKey = false;

  /** @param {GeminiView} view */
  function show(view) {
    enabledInput.checked = view.enabled;
    consentInput.checked = view.consent;
    hasKey = view.hasKey;
    keyInput.value = '';
    keyInput.placeholder = hasKey ? M.apiKeySavedPlaceholder : M.apiKeyPlaceholder;
  }

  function setBusy(busy) {
    for (const control of [enabledInput, consentInput, keyInput, saveButton]) control.disabled = busy;
    clearButton.disabled = busy || !hasKey;
  }

  /** @param {Promise<GeminiView & { status: string }>} task */
  function finish(task) {
    task
      .then((result) => {
        show(result);
        status.textContent = M.aiStatus[result.status] ?? M.aiStatus.failed;
      })
      .catch((error) => {
        console.warn('[MOA] Gemini 설정 저장 실패', error?.message);
        status.textContent = M.aiStatus.failed;
      })
      .finally(() => setBusy(false));
  }

  saveButton.addEventListener('click', () => {
    const input = { enabled: enabledInput.checked, consent: consentInput.checked, apiKey: keyInput.value.trim() };
    if (input.enabled && !input.consent) {
      status.textContent = M.aiStatus.needConsent;
      return;
    }
    if (input.enabled && !input.apiKey && !hasKey) {
      status.textContent = M.aiStatus.needKey;
      return;
    }
    // 권한 요청이 클릭 직후에 일어나도록 다른 비동기 작업 없이 바로 부른다.
    const task = gemini.save(input);
    status.textContent = M.aiStatus.saving;
    setBusy(true);
    finish(task);
  });

  clearButton.addEventListener('click', () => {
    setBusy(true);
    finish(gemini.clearKey());
  });

  gemini
    .load()
    .then((view) => {
      show(view);
      status.textContent = '';
      setBusy(false);
    })
    .catch((error) => {
      console.warn('[MOA] Gemini 설정 불러오기 실패', error?.message);
      status.textContent = M.aiStatus.loadFailed;
    });

  return createElement('section', { className: 'card stack' }, [
    createElement('h2', { className: 'card-title row' }, [M.aiTitle, createChip(MESSAGES.common.optional, 'lilac')]),
    createElement('p', { className: 'notice notice--yellow', text: M.aiNotice }),
    createElement('label', { className: 'check' }, [
      enabledInput,
      createElement('span', { className: 'check__label', text: M.geminiToggle }),
    ]),
    createElement('label', { className: 'check' }, [consentInput, createElement('span', { text: M.geminiConsent })]),
    createElement('div', {}, [
      createElement('label', { className: 'field-label', text: M.apiKeyLabel, attrs: { for: 'gemini-api-key' } }),
      keyInput,
      createElement('p', { className: 'hint', text: M.apiKeyHint, attrs: { id: 'gemini-api-key-hint' } }),
    ]),
    createElement('div', { className: 'row' }, [saveButton, clearButton]),
    status,
  ]);
}

/**
 * 설정 화면: 디자인, 내 데이터, 외부 AI.
 * @param {Object} options
 * @param {import('../../shared/theme/theme.js').Appearance} options.appearance
 * @param {(partial: Partial<import('../../shared/theme/theme.js').Appearance>) => void} options.onAppearanceChange
 * @param {GeminiActions} options.gemini
 * @returns {HTMLElement}
 */
export function renderSettings({ appearance, onAppearanceChange, gemini }) {
  return createElement('div', { className: 'settings' }, [
    renderDesignCard(appearance, onAppearanceChange),
    createElement('div', { className: 'stack' }, [renderDataCard(), renderAiCard(gemini)]),
  ]);
}
