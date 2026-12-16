// Unified search management utility
class SearchManager {
  constructor() {
    this.models = [];
    this.collections = [];
  }

  // Load models from config
  async loadModels(category = 'search') {
    try {
      const response = await fetch(`${window.API_BASE_URL}/api/config/models-list.json`);
      const data = await response.json();
      this.models = data.models.filter(m => m.category === category).map(m => m.modelName).sort();
      return this.models;
    } catch (error) {
      console.error('Failed to load models:', error);
      return [];
    }
  }

  // Load collections
  async loadCollections() {
    try {
      const response = await window.csrfManager.fetch(`${window.API_BASE_URL}/api/multi-search/collections`);
      const data = await response.json();
      this.collections = data.collections || [];
      return this.collections;
    } catch (error) {
      console.error('Failed to load collections:', error);
      return [];
    }
  }

  // Populate select element
  populateSelect(elementId, options, storageKey = null, defaultValue = null) {
    const element = document.getElementById(elementId);
    if (!element) return;

    element.textContent = '';
    options.forEach(option => {
      const optionEl = document.createElement('option');
      optionEl.value = option;
      optionEl.textContent = option;
      element.appendChild(optionEl);
    });

    const savedValue = storageKey ? localStorage.getItem(storageKey) : null;
    if (savedValue && options.includes(savedValue)) {
      element.value = savedValue;
    } else if (defaultValue && options.includes(defaultValue)) {
      element.value = defaultValue;
    }

    if (storageKey) {
      element.addEventListener('change', () => {
        localStorage.setItem(storageKey, element.value);
      });
    }
  }

  // Unified search execution
  async executeSearch(searchType, query, options = {}) {
    const startTime = Date.now();
    
    try {
      let result;
      switch (searchType) {
        case 'line-search':
          result = await this.performLineSearch(query, options);
          break;
        case 'document-search':
          result = await window.documentSearchCommon.performDocumentSearch(query, options.collection);
          break;
        case 'smart-search':
          result = await window.smartSearchCommon.performSmartSearch(query, options.collection, 5);
          break;
        case 'hybrid-search':
          result = await this.performHybridSearch(query, options);
          break;
        case 'ai-direct':
          result = await window.aiDirectCommon.performAIDirectSearch(query, options.collection, options);
          break;
        case 'ai-document-chat':
          result = await this.performAIDocumentChat(query, options);
          break;
        default:
          throw new Error(`Unknown search type: ${searchType}`);
      }
      
      return { ...result, time: Date.now() - startTime, method: searchType };
    } catch (error) {
      console.error(`${searchType} search error:`, error);
      // Carry the failure to the page so it is shown as an error, not as "No results found".
      return { results: [], error: error.message || String(error), time: Date.now() - startTime, method: searchType };
    }
  }

  async performLineSearch(query, options) {
    const response = await window.csrfManager.fetch(`${window.API_BASE_URL}/api/multi-search/line-search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, options })
    });
    const data = await response.json();
    return { results: data.results || [] };
  }

  async getCollectionSettings(collection) {
    try {
      const response = await fetch(`${window.API_BASE_URL}/api/documents/collections/${collection}/files`);
      const data = await response.json();
      const s = data.searchSettings || {};
      const base = {
        topK:        s.topK        || 10,
        temperature: s.temperature !== undefined ? s.temperature : 0.3,
        contextSize: s.contextSize || 4096,
        tokenLimit:  s.tokenLimit  || null
      };
      // Overlay benchmark-observed settings when available. These were computed from the
      // actual collection content and stored during the last Benchmark run, so they are
      // more accurate than the values derived at Process Source Files time.
      try {
        const rr = await fetch(`${window.API_BASE_URL}/api/recommender/models?collection=${encodeURIComponent(collection)}`);
        if (rr.ok) {
          const rd = await rr.json();
          if (rd.source === 'collection' && rd.searchSettings) {
            const bs = rd.searchSettings;
            if (bs.contextSize != null) base.contextSize = bs.contextSize;
            if (bs.topK        != null) base.topK        = bs.topK;
            if (bs.temperature != null) base.temperature = bs.temperature;
            if (bs.tokenLimit  != null) base.tokenLimit  = bs.tokenLimit;
          }
        }
      } catch { /* best-effort: fall back to searchSettings */ }
      return base;
    } catch {
      return { topK: 10, temperature: 0.3, contextSize: 4096, tokenLimit: null };
    }
  }

  async performHybridSearch(query, options) {
    // Hybrid Search now runs a RAG generation step server-side (like AI Document
    // Chat). Resolve the same parameter set so the model receives proper context.
    const collectionSettings = await this.getCollectionSettings(options.collection);
    const topK        = options.topK != null ? parseInt(options.topK) : (collectionSettings.topK || 5);
    const temperature = options.temperature !== undefined ? options.temperature : collectionSettings.temperature;
    const contextSize = options.contextSize || collectionSettings.contextSize;
    const tokenLimit  = options.tokenLimit  || collectionSettings.tokenLimit;
    return await window.hybridSearchCommon.performHybridSearch(query, options.collection, topK, {
      model: options.model,
      temperature,
      contextSize,
      tokenLimit,
      score: options.score,
      scoreModel: options.scoreModel
    });
  }

  async performAIDocumentChat(query, options) {
    const collectionSettings = await this.getCollectionSettings(options.collection);
    const topK        = options.topK != null ? parseInt(options.topK) : (collectionSettings.topK || 10);
    const temperature = options.temperature !== undefined ? options.temperature : collectionSettings.temperature;
    const contextSize = options.contextSize || collectionSettings.contextSize;
    const tokenLimit  = options.tokenLimit  || collectionSettings.tokenLimit;
    const response = await window.csrfManager.fetch(`${window.API_BASE_URL}/api/multi-search/ai-document-chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        query, 
        options: { 
          collection: options.collection, 
          model: options.model, 
          topK,
          temperature,
          contextSize,
          tokenLimit,
          ...(options.score === true && { score: true, scoreModel: options.scoreModel })
        } 
      })
    });
    const data = await response.json();
    return {
      results: data.results || [],
      ...(data.feedbackToken && { feedbackToken: data.feedbackToken, feedbackMeta: data.feedbackMeta }),
      ...(data.searchLog && { searchLog: data.searchLog }),
      ...(data.scores && { scores: data.scores }),
      ...(data.scoringError && { scoringError: data.scoringError })
    };
  }
}

// Create global instance
window.searchManager = new SearchManager();