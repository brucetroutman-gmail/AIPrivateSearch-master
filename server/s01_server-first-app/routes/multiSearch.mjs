 
 
import express from 'express';
import { SearchOrchestrator } from '../lib/search/SearchOrchestrator.mjs';
import { ErrorLogger } from '../lib/utils/errorLogger.mjs';
import { SearchLogger } from '../lib/utils/searchLogger.mjs';
import { captureModelResources } from '../lib/utils/runResources.mjs';
import { recordRun } from '../lib/utils/recommenderStore.mjs';
import ScoringService from '../lib/services/ScoringService.mjs';
import { sanitizeChunks } from '../lib/utils/chunkSanitizer.mjs';

const router = express.Router();
const searchOrchestrator = new SearchOrchestrator();

// Interactive (end-user) searches feed the machine-local recommender store with what the
// answering model actually cost to run (resident MB at its loaded context). Resource data is
// cheap to capture and needs no scoring, so every interactive run contributes to the
// context-fit evidence. Best-effort: never delays or fails the search it follows.
async function recordInteractiveResources(options) {
  try {
    const model = options && typeof options.model === 'string' ? options.model : null;
    if (!model) return;
    const res = await captureModelResources(model);
    if (!res) return;
    await recordRun({ model, digest: res.digest, loadedContext: res.loadedContext, residentMB: res.residentMB });
  } catch (error) {
    console.warn(`[multi-search] could not record interactive resources: ${error.message}`);
  }
}

const scoringService = new ScoringService();

// Hybrid Search and AI Document Chat: record resources and, when the request asks for it
// (options.score + options.scoreModel + options.collection), score the answer and feed the
// score into the recommender. Settings (context/topK/temperature/tokens) are NOT recorded
// here; those come from Benchmark only. Returns the response body with `scores` or
// `scoringError` attached when scoring was requested.
async function recordAndScore(query, options, body) {
  const wantScore = options && options.score === true;
  if (!wantScore) {
    await recordInteractiveResources(options);
    return body;
  }
  const out = { ...body };
  const model = typeof options.model === 'string' ? options.model : null;
  const collection = typeof options.collection === 'string' ? options.collection : null;
  const scoreModel = typeof options.scoreModel === 'string' ? options.scoreModel : null;
  if (!scoreModel) { out.scoringError = 'Scoring was requested but no score model was selected.'; await recordInteractiveResources(options); return out; }
  if (!collection) { out.scoringError = 'Scoring needs exactly one collection.'; await recordInteractiveResources(options); return out; }
  const first = Array.isArray(body && body.results) ? body.results[0] : null;
  if (!first || !first.answerOnly) { out.scoringError = 'No model answer to score.'; await recordInteractiveResources(options); return out; }
  let res = null;
  try {
    // Before scoring: the scorer loads another model and can evict this one from /api/ps.
    res = model ? await captureModelResources(model) : null;
  } catch (error) {
    console.warn(`[multi-search] could not capture resources: ${error.message}`);
  }
  let total = null;
  try {
    const scored = await scoringService.score(query, first.answerOnly, scoreModel, 2048, sanitizeChunks(first.chunks || []));
    out.scores = scored.scores;
    total = scored.scores && Number.isFinite(scored.scores.total) ? scored.scores.total : null;
    if (total == null) out.scoringError = `Not scored: ${(scored.scores && scored.scores.error) || 'the scorer returned no score'}`;
  } catch (error) {
    out.scoringError = `Scoring failed: ${error.message}`;
  }
  try {
    if (model) {
      await recordRun({
        model,
        digest: res ? res.digest : null,
        loadedContext: res ? res.loadedContext : null,
        residentMB: res ? res.residentMB : null,
        collection,
        score: total
      });
    }
  } catch (error) {
    console.warn(`[multi-search] could not record scored run: ${error.message}`);
  }
  return out;
}

// Write one Search Logs entry for an AI Search / Exact Search request (the same log
// POST /api/search writes). Best effort: a logging failure never fails the search.
// Stores the query, the method, the collection, the model and settings, the result count, the
// duration, the score (if scored) and the answer text (RAG methods) or the first result excerpts.
const EXACT_METHODS = new Set(['line-search', 'document-search']);
async function logInteractiveSearch(req, method, { query, options = {}, body = null, error = null, startedAt }) {
  try {
    const results = Array.isArray(body && body.results) ? body.results : [];
    const first = results[0] || null;
    const answer = first && first.answerOnly
      ? first.answerOnly
      : results.slice(0, 3).map(r => r.excerpt || r.title || '').filter(Boolean).join('\n---\n') || null;
    const elapsedNs = (Date.now() - startedAt) * 1000000;
    await SearchLogger.logSearch({
      origin: EXACT_METHODS.has(method) ? 'exact-search' : 'ai-search',
      query,
      searchType: method,
      sourceType: 'Local Documents Only',
      collectionName: options.collection || null,
      userEmail: req.user && req.user.email,
      ipAddress: req.ip,
      response: answer,
      documentsFound: first && Array.isArray(first.chunks) ? first.chunks.length : results.length,
      scores: body && body.scores ? body.scores : null,
      error: error ? String(error) : (body && body.scoringError ? `scoring: ${body.scoringError}` : null),
      metrics: {
        search: {
          model: EXACT_METHODS.has(method) || method === 'smart-search' ? null : (options.model || null),
          total_duration: elapsedNs,
          load_duration: 0,
          context_size: options.contextSize || null,
          temperature: options.temperature ?? null,
          token_limit: options.tokenLimit || null
        }
      }
    });
  } catch (logError) {
    console.warn(`[multi-search] could not write the search log: ${logError.message}`);
  }
}

// Multi-method search endpoint
router.post('/multi-method', async (req, res) => {
  try {
    const { query, methods = ['traditional'], options = {} } = req.body;
    
    if (!query || typeof query !== 'string') {
      return res.status(400).json({ 
        error: 'Query parameter is required and must be a string' 
      });
    }

    const result = await searchOrchestrator.search(query, methods, options);
    
    res.json({
      success: true,
      query,
      methods,
      ...result
    });
  } catch (error) {
    console.error('Multi-search error:', error);
    ErrorLogger.log(error, {
      source: 'multi-search',
      method: req.method,
      url: req.originalUrl,
      statusCode: 500,
      extra: { query: req.body?.query, methods: req.body?.methods, options: req.body?.options }
    });
    res.status(500).json({ 
      error: 'Search failed', 
      message: error.message 
    });
  }
});

// Individual method endpoints
router.post('/line-search', async (req, res) => {
  const startedAt = Date.now();
  const { query, options = {} } = req.body;
  try {
    const result = await searchOrchestrator.searchOne(query, 'line-search', options);
    const body = result.results['line-search'];
    await logInteractiveSearch(req, 'line-search', { query, options, body, startedAt });
    res.json(body);
  } catch (error) {
    await logInteractiveSearch(req, 'line-search', { query, options, error: error.message, startedAt });
    res.status(500).json({ error: error.message });
  }
});

router.post('/document-search', async (req, res) => {
  const startedAt = Date.now();
  const { query, options = {} } = req.body;
  try {
    const result = await searchOrchestrator.searchOne(query, 'document-search', options);
    const body = result.results['document-search'];
    await logInteractiveSearch(req, 'document-search', { query, options, body, startedAt });
    res.json(body);
  } catch (error) {
    await logInteractiveSearch(req, 'document-search', { query, options, error: error.message, startedAt });
    res.status(500).json({ error: error.message });
  }
});

router.post('/smart-search', async (req, res) => {
  const startedAt = Date.now();
  const { query, options = {} } = req.body;
  try {
    const result = await searchOrchestrator.searchOne(query, 'smart-search', options);
    const body = result.results['smart-search'];
    await logInteractiveSearch(req, 'smart-search', { query, options, body, startedAt });
    res.json(body);
  } catch (error) {
    await logInteractiveSearch(req, 'smart-search', { query, options, error: error.message, startedAt });
    res.status(500).json({ error: error.message });
  }
});

router.post('/hybrid-search', async (req, res) => {
  const startedAt = Date.now();
  const { query, options = {} } = req.body;
  try {
    const result = await searchOrchestrator.searchOne(query, 'hybrid-search', options);
    const body = await recordAndScore(query, options, result.results['hybrid-search']);
    await logInteractiveSearch(req, 'hybrid-search', { query, options, body, startedAt });
    res.json(body);
  } catch (error) {
    await logInteractiveSearch(req, 'hybrid-search', { query, options, error: error.message, startedAt });
    res.status(500).json({ error: error.message });
  }
});

router.post('/ai-document-chat', async (req, res) => {
  const startedAt = Date.now();
  const { query, options = {} } = req.body;
  try {
    const result = await searchOrchestrator.searchOne(query, 'ai-document-chat', options);
    const body = await recordAndScore(query, options, result.results['ai-document-chat']);
    await logInteractiveSearch(req, 'ai-document-chat', { query, options, body, startedAt });
    res.json(body);
  } catch (error) {
    await logInteractiveSearch(req, 'ai-document-chat', { query, options, error: error.message, startedAt });
    res.status(500).json({ error: error.message });
  }
});



// Get available methods
router.get('/methods', (req, res) => {
  res.json({
    methods: searchOrchestrator.getAvailableMethods(),
    descriptions: {
      'line-search': 'Line-by-line search with context and Boolean logic',
      'document-search': 'Indexed search with ranking and stemming',
      'smart-search': 'Semantic similarity using embeddings',
      'hybrid-search': 'Combined keyword and semantic methods',
      'ai-document-chat': 'Chunked documents with AI retrieval',

    }
  });
});

// Get available collections
router.get('/collections', async (req, res) => {
  try {
    const collections = await searchOrchestrator.getAvailableCollections();
    res.json({ collections });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;