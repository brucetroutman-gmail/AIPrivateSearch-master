// Unified parameter management for AI search dropdowns
class ParameterManager {
  constructor() {}

  async loadConfig(configFile) {
    const response = await fetch(`${window.API_BASE_URL}/api/config/${configFile}`);
    if (!response.ok) throw new Error(`${configFile}: HTTP ${response.status}`);
    return await response.json();
  }

  // Load and populate all 4 dropdowns from config JSON files
  // elementIds allows pages with different ID conventions to use the same loader
  async loadAllDropdowns(elementIds = {}) {
    const ids = {
      temperature: elementIds.temperature || 'temperatureSelect',
      context:     elementIds.context     || 'contextSelect',
      tokens:      elementIds.tokens      || 'tokensSelect',
      topk:        elementIds.topk        || 'topKSelect'
    };

    let tempData, contextData, tokensData, topkData;
    try {
      [tempData, contextData, tokensData, topkData] = await Promise.all([
        this.loadConfig('temperature.json'),
        this.loadConfig('context.json'),
        this.loadConfig('tokens.json'),
        this.loadConfig('topk.json')
      ]);
      this.loadError = null;
    } catch (error) {
      // Leave the dropdowns empty and say so; searches refuse to run without real values.
      console.error('Failed to load search parameter lists:', error);
      this.loadError = error.message;
      if (window.showUserMessage) {
        window.showUserMessage(`Could not load search settings (${error.message}). Reload the page.`, 'error');
      }
      return;
    }

    this._populate(ids.temperature, tempData.temperature || [], 'value', 'name', 'lastTemperature');
    this._populate(ids.context,     contextData.context   || [], 'name',  'name', 'lastContext');
    this._populate(ids.tokens,      tokensData.tokens     || [], 'value', 'name', 'lastTokens');
    this._populate(ids.topk,        topkData.topk         || [], 'value', 'name', 'lastTopK');

    // Store current IDs for applyCollectionSettings
    this._currentIds = ids;
  }

  _populate(elementId, options, valueKey, textKey, storageKey) {
    const el = document.getElementById(elementId);
    if (!el || !options.length) return;

    el.textContent = '';
    options.forEach(opt => {
      const o = document.createElement('option');
      o.value = opt[valueKey] ?? opt;
      o.textContent = opt[textKey] ?? opt;
      el.appendChild(o);
    });

    // The saved value can come from a collection's computed settings (e.g. topK 12, tokens 1024)
    // that is not in the shared list. Assigning a value with no matching <option> blanks the
    // select, so add the option first.
    const saved = localStorage.getItem(storageKey);
    if (saved) {
      this._ensureOption(el, saved);
      el.value = saved;
    }

    el.addEventListener('change', () => localStorage.setItem(storageKey, el.value));
  }

  // Make sure the <select> has an <option> for `value`, inserted in numeric order.
  // Collection settings are computed (e.g. contextSize 32768, tokenLimit 1024) and are not
  // guaranteed to be in the shared config lists (context.json stops at 16384, tokens.json
  // has no 1024). Assigning select.value to a missing option blanks the select, so the page
  // would then submit an empty value instead of the collection's recommended one.
  _ensureOption(el, value) {
    const v = String(value);
    const options = Array.from(el.options);
    if (options.some(o => o.value === v)) return;
    const opt = document.createElement('option');
    opt.value = v;
    opt.textContent = v;
    const n = Number(v);
    const next = Number.isFinite(n) ? options.find(o => Number(o.value) > n) : null;
    el.insertBefore(opt, next || null);
  }

  // Apply collection searchSettings to all 4 dropdowns, overwriting user's last value
  applyCollectionSettings(settings) {
    if (!settings) return;
    const ids = this._currentIds || {
      temperature: 'temperatureSelect', context: 'contextSelect',
      tokens: 'tokensSelect', topk: 'topKSelect'
    };
    const map = [
      { id: ids.temperature, value: settings.temperature,                    key: 'lastTemperature' },
      { id: ids.context,     value: settings.contextSize,                    key: 'lastContext' },
      { id: ids.tokens,      value: settings.tokenLimit ?? '2048',          key: 'lastTokens' },
      { id: ids.topk,        value: settings.topK,                           key: 'lastTopK' }
    ];
    map.forEach(({ id, value, key }) => {
      if (value == null) return;
      const el = document.getElementById(id);
      if (!el) return;
      this._ensureOption(el, value);
      el.value = String(value);
      localStorage.setItem(key, String(value));
    });
  }

  // Fetch collection searchSettings and apply to dropdowns
  async onCollectionChange(collection) {
    if (!collection) return;
    try {
      const response = await fetch(`${window.API_BASE_URL}/api/documents/collections/${encodeURIComponent(collection)}/files`);
      const data = await response.json();
      if (data.searchSettings) {
        this.applyCollectionSettings(data.searchSettings);
        console.log(`[parameterManager] Applied settings for ${collection}:`, data.searchSettings);
      }
    } catch (error) {
      console.warn(`[parameterManager] Could not load settings for ${collection}:`, error.message);
    }
  }

  // Legacy: keep setupPersistence for any existing callers
  setupPersistence(elementConfigs) {
    elementConfigs.forEach(({ elementId, storageKey }) => {
      const el = document.getElementById(elementId);
      if (!el) return;
      const saved = localStorage.getItem(storageKey);
      if (saved) el.value = saved;
      el.addEventListener('change', () => localStorage.setItem(storageKey, el.value));
    });
  }
}

window.parameterManager = new ParameterManager();
