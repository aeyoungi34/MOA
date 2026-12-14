/**
 * 설정의 [AI 연결] 카드: Gemini 켜기, 외부 전송 동의, API 키.
 * 바꾼 값은 [저장]을 눌러야 적용된다. (Chrome 권한 요청은 클릭 직후에만 할 수 있어서)
 * API 키는 화면에 다시 보여 주지 않고, 저장돼 있는지만 알린다.
 */
import { MESSAGES } from '../../shared/messages.js';
import { createChip, createElement } from '../../shared/components.js';
import { logFailure } from '../../shared/debug-log.js';
import { createSwitch, renderSettingsRow } from './settings-controls.js';

const M = MESSAGES.dashboard.settings;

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
export function renderAiCard(gemini) {
  const enabledInput = createSwitch({ id: 'gemini-enabled', disabled: true, describedBy: 'gemini-enabled-hint' });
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
  const savedChip = createChip(`✓ ${M.apiKeySaved}`, 'green');
  savedChip.hidden = true;
  const saveButton = createElement('button', { className: 'btn btn--primary', text: M.aiSave, attrs: { type: 'button', disabled: true } });
  const clearButton = createElement('button', { className: 'btn btn--ghost', text: M.aiClearKey, attrs: { type: 'button', disabled: true } });
  const status = createElement('p', { className: 'hint', text: M.aiStatus.loading, attrs: { role: 'status' } });
  let hasKey = false;

  /** @param {GeminiView} view */
  function show(view) {
    enabledInput.checked = view.enabled;
    consentInput.checked = view.consent;
    hasKey = view.hasKey;
    savedChip.hidden = !hasKey;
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
        logFailure('Gemini 설정 저장 실패', { 오류: error?.message });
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
      logFailure('Gemini 설정 불러오기 실패', { 오류: error?.message });
      status.textContent = M.aiStatus.loadFailed;
    });

  // 동의, API 키, 저장은 연한 칸 하나에 모아 "Gemini로 요약"에 딸린 설정임을 보여 준다.
  const keyPanel = createElement('div', { className: 'settings-subpanel' }, [
    createElement('label', { className: 'check' }, [consentInput, createElement('span', { text: M.geminiConsent })]),
    createElement('div', { className: 'stack stack--tight' }, [
      createElement('div', { className: 'row' }, [
        createElement('label', { className: 'field-label settings-subpanel__label', text: M.apiKeyLabel, attrs: { for: 'gemini-api-key' } }),
        savedChip,
      ]),
      createElement('div', { className: 'settings-key-row' }, [keyInput, saveButton, clearButton]),
      createElement('p', { className: 'hint', text: M.apiKeyHint, attrs: { id: 'gemini-api-key-hint' } }),
    ]),
    status,
  ]);

  return createElement('section', { className: 'card settings-card', attrs: { id: 'settings-ai', 'aria-labelledby': 'settings-ai-title' } }, [
    createElement('h2', { className: 'settings-card__title', attrs: { id: 'settings-ai-title' } }, [
      M.aiTitle,
      createChip(MESSAGES.common.optional, 'lilac'),
    ]),
    renderSettingsRow({
      label: M.geminiToggle,
      labelFor: 'gemini-enabled',
      hint: M.geminiHint,
      hintId: 'gemini-enabled-hint',
      help: M.geminiHelp,
      control: enabledInput,
    }),
    keyPanel,
  ]);
}
