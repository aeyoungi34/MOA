/**
 * 설정 화면의 Gemini 켜기·끄기, 키 저장. 저장된 API 키는 화면 쪽으로 돌려주지 않는다.
 */
import { loadGeminiSettings, saveGeminiSettings } from '../core/storage/settings.js';
import { requestGeminiPermission } from '../core/ai/gemini.js';

/**
 * @param {import('../core/storage/settings.js').GeminiSettings} settings
 * @returns {import('./views/settings.js').GeminiView}
 */
function toView(settings) {
  return { enabled: settings.enabled, consent: settings.consent, hasKey: Boolean(settings.apiKey) };
}

/** @type {import('./views/settings.js').GeminiActions} */
export const geminiActions = {
  async load() {
    return toView(await loadGeminiSettings());
  },

  async save({ enabled, consent, apiKey }) {
    if (enabled) {
      // Chrome 권한 요청은 클릭 직후여야 하므로 이 함수의 첫 await로 둔다.
      const granted = await requestGeminiPermission();
      if (!granted) {
        const saved = await saveGeminiSettings({ enabled: false, consent, ...(apiKey ? { apiKey } : {}) });
        return { ...toView(saved), status: 'permissionDenied' };
      }
    }
    const saved = await saveGeminiSettings({ enabled, consent, ...(apiKey ? { apiKey } : {}) });
    return { ...toView(saved), status: saved.enabled ? 'enabled' : 'disabled' };
  },

  async clearKey() {
    const saved = await saveGeminiSettings({ enabled: false, apiKey: '' });
    return { ...toView(saved), status: 'cleared' };
  },
};
