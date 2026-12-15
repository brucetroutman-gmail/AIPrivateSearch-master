 
 

import { LineSearch } from './LineSearch.mjs';
import { DocumentSearch } from './DocumentSearch.mjs';
import { SmartSearch } from './SmartSearch.mjs';
import { HybridSearch } from './HybridSearch.mjs';
import { AIDirectSearch } from './AIDirectSearch.mjs';
import { AIDocumentChat } from './AIDocumentChat.mjs';
import { CollectionsUtil } from '../utils/collectionsUtil.mjs';


export class SearchOrchestrator {
  constructor() {
    this.searchMethods = {
      'line-search': new LineSearch(),
      'document-search': new DocumentSearch(),
      'smart-search': new SmartSearch(),
      'hybrid-search': new HybridSearch(),
      'ai-direct': new AIDirectSearch(),
      'ai-document-chat': new AIDocumentChat(),
    };
  }

  async search(query, methods = ['traditional'], options = {}) {
    const results = {};
    const timing = {};

    for (const method of methods) {
      if (!this.searchMethods[method]) {
        throw new Error(`Unknown search method: ${method}`);
      }

      const startTime = Date.now();
      try {
        results[method] = await this.searchMethods[method].search(query, options);
        timing[method] = Date.now() - startTime;
      } catch (error) {
        results[method] = { error: error.message, results: [] };
        timing[method] = Date.now() - startTime;
      }
    }

    return { results, timing };
  }

  // Run ONE method and fail loudly. search() records a method's exception as { error } so a
  // multi-method run can still return the other methods' results; a single-method caller has
  // nothing else to return, so a failure there must surface as an error, not as "no results".
  async searchOne(query, method, options = {}) {
    const result = await this.search(query, [method], options);
    const methodResult = result.results[method];
    if (methodResult && methodResult.error) {
      throw new Error(`${method} failed: ${methodResult.error}`);
    }
    return result;
  }

  async searchAll(query, options = {}) {
    const allMethods = Object.keys(this.searchMethods);
    return this.search(query, allMethods, options);
  }

  getAvailableMethods() {
    return Object.keys(this.searchMethods);
  }

  async getAvailableCollections() {
    return await CollectionsUtil.getCollectionNames();
  }
}
