 
 
import express from 'express';
import { SearchOrchestrator } from '../lib/search/SearchOrchestrator.mjs';
import ScoringService from '../lib/services/ScoringService.mjs';
import loggerPkg from '../../../shared/utils/logger.mjs';
const { logger } = loggerPkg;
import { requireAuthWithRateLimit, rateLimit } from '../middleware/auth.mjs';
import { DeviceLicenseClient } from '../lib/licensing/device-license-client.mjs';
import { SearchLogger } from '../lib/utils/searchLogger.mjs';
import { sanitizeChunks } from '../lib/utils/chunkSanitizer.mjs';
import { captureModelResources } from '../lib/utils/runResources.mjs';
import { QueryAnalyzer } from '../lib/search/QueryAnalyzer.mjs';
import { ErrorLogger } from '../lib/utils/errorLogger.mjs';

const router = express.Router();

// Create instances of services
const searchOrchestrator = new SearchOrchestrator();
const scoringService = new ScoringService();
const queryAnalyzer = new QueryAnalyzer();



// POST /api/search is a search over ONE collection: a collection is required, there is no search
// without documents. The tester-only plain-model path (no documents) used by the Test-n-Save and
// Result Analyst pages is the same handler with modelOnly set, mounted at /api/tester-model.
function searchHandler({ modelOnly }) {
  return async (req, res) => {
  try {
    logger.log('Received request with keys:', Object.keys(req.body));
    let { query, score, model, temperature, context, systemPrompt, systemPromptName, tokenLimit, topK, testCode, collection, showChunks, scoreModel, searchType, useIntelligence } = req.body;
    const sourceType = modelOnly ? 'Local Model Only' : 'Local Documents Only';
    
    if (!query) {
      return res.status(400).json({ error: 'Query is required' });
    }
    if (modelOnly) {
      collection = null;
      searchType = null;
    } else if (!collection || typeof collection !== 'string') {
      return res.status(400).json({ error: 'A collection is required: searches without documents are not available' });
    }

    // ============================================================
    // QUERY INTELLIGENCE LAYER
    // ============================================================
    
    // Detect test mode and intelligence preference
    const isTestMode = testCode != null;
    const shouldUseIntelligence = useIntelligence !== false; // Default true, can be explicitly disabled

    let queryMetadata = {
      originalQuery: query,
      wasImproved: false,
      detectedType: null,
      autoSelectedMethod: false,
      testMode: isTestMode,
      intelligenceUsed: false
    };

    // Apply the Query Intelligence Layer unless it is explicitly disabled
    // (useIntelligence: false). Test scenarios (testCode present) DO use the
    // intelligence layer for their prompts; any explicit searchType/parameters
    // provided by a test are still respected (auto-select and auto-config only
    // fill in values that were not explicitly supplied).
    const applyIntelligence = shouldUseIntelligence;

    if (applyIntelligence) {
      try {
        logger.log('[QueryIntelligence] Analyzing query', isTestMode ? '(test mode)' : '');
        
        // Step 1: Analyze the query
        const analysis = await queryAnalyzer.analyzeQuery(query, { testMode: false });
        queryMetadata.detectedType = analysis.type;
        
        // Step 2: Improve query if needed
        const queryInfo = await queryAnalyzer.enhanceQuery(query, analysis);
        if (queryInfo.wasImproved) {
          query = queryInfo.enhanced; // Use improved version for search
          queryMetadata.wasImproved = true;
          queryMetadata.improvementReason = queryInfo.reasoning;
          logger.log('[QueryIntelligence] Query improved:', {
            original: queryInfo.original,
            enhanced: query
          });
        }
        
        // Step 3: Auto-select search method if not specified or set to 'auto'
        if (!searchType || searchType === 'auto') {
          searchType = queryAnalyzer.selectSearchMethod(analysis.type);
          queryMetadata.autoSelectedMethod = true;
          logger.log('[QueryIntelligence] Auto-selected method:', searchType);
        }
        
        // Step 4: Auto-configure parameters if not explicitly set
        const optimalParams = queryAnalyzer.getOptimalParameters(analysis.type);
        
        // Only override if user didn't explicitly set these
        if (temperature === undefined || temperature === null) {
          temperature = optimalParams.temperature;
          queryMetadata.autoConfiguredTemp = true;
        }
        if (!topK) {
          topK = optimalParams.topK;
          queryMetadata.autoConfiguredTopK = true;
        }
        if (!context) {
          context = optimalParams.context;
          queryMetadata.autoConfiguredContext = true;
        }
        if (!systemPrompt) {
          systemPrompt = optimalParams.systemPrompt;
          queryMetadata.autoConfiguredPrompt = true;
        }
        
        queryMetadata.intelligenceUsed = true;
        queryMetadata.configReasoning = optimalParams.reasoning;
        
        logger.log('[QueryIntelligence] Configuration applied:', {
          method: searchType,
          temperature,
          topK,
          context
        });
        
      } catch (error) {
        // Fail hard: do not silently degrade to defaults. Surface the failure.
        logger.error('[QueryIntelligence] Failed:', error.message);
        throw new Error(`Query Intelligence Layer failed: ${error.message}`);
      }
    } else {
      logger.log('[QueryIntelligence] Bypassed - explicitly disabled (useIntelligence: false)');
    }

    // ============================================================
    // END QUERY INTELLIGENCE LAYER
    // ============================================================

    if (!modelOnly && !searchType) {
      return res.status(400).json({ error: 'A search type is required (or use "auto" with the query intelligence layer on)' });
    }

    logger.log('Processing query:', query);
    logger.log('Scoring enabled:', score);
    logger.log('Search type:', searchType);
    logger.log('Collection:', collection);
    
    let searchResponse;
    // Answer text passed to the scorer. Defaults to searchResponse, but RAG methods
    // override it with the model's prose only (no server-appended source links), so
    // the scorer's non-answer guard evaluates the real answer rather than boilerplate.
    let answerForScoring = null;
    let searchMetrics = null;
    let chunks = null;
    let feedbackToken = null;
    let feedbackMeta = null;
    let methodResult = null;
    let fullPrompt = null;
    
    // Phase 1: Search using SearchOrchestrator
    if (collection && searchType) {
      // Use SearchOrchestrator for document searches
      const startTime = Date.now();
      const searchResult = await searchOrchestrator.searchOne(query, searchType, {
        collection,
        model,
        temperature,
        contextSize: context,
        tokenLimit,
        topK,
        showChunks
      });
      const endTime = Date.now();
      
      methodResult = searchResult.results[searchType];
      // Capture the exact assembled prompt the method sent to the model (when provided)
      if (methodResult && methodResult.fullPrompt) {
        fullPrompt = methodResult.fullPrompt;
      }
      if (!methodResult || !methodResult.results || methodResult.results.length === 0) {
        return res.json({
          response: 'No relevant documents found using the selected search method.',
          query,
          sourceType,
          collection,
          searchType,
          createdAt: new Date().toISOString(),
          testCode,
          queryMetadata
        });
      }
      
      // Get the search response - for line-search and document-search, return all results with context
      if (searchType === 'line-search' || searchType === 'document-search') {
        // Use common formatting logic with clickable filename links
        searchResponse = methodResult.results.map((result, index) => {
          // Create clickable filename link in title
          let filename = result.source && result.source.includes('.') ? result.source : 
                        result.title.includes('.') ? result.title : `${result.title}.md`;
          
          // For Line Search results, extract filename from source (removes :lineNumber)
          if (filename && filename.includes(':')) {
            filename = filename.split(':')[0];
          }
          
          const docCollection = result.collection || collection || 'default';
          const filenameLink = `[${result.title}](http://localhost:56306/api/documents/${docCollection}/${encodeURIComponent(filename)}/view)`;
          
          return `**Result ${index + 1}: ${filenameLink}**\n${result.excerpt}\n`;
        }).join('\n---\n\n');
      } else if (searchType === 'ai-document-chat' || searchType === 'hybrid-search') {
        // For AI Document Chat and Hybrid Search (RAG), use the generated response directly
        const firstResult = methodResult.results[0];
        searchResponse = firstResult.excerpt || firstResult.content || 'No content available';
        // Score the model's prose only, excluding server-appended source links.
        answerForScoring = firstResult.answerOnly || searchResponse;
        // Preserve feedback token for UI (AI Document Chat only)
        if (methodResult.feedbackToken) {
          feedbackToken = methodResult.feedbackToken;
          feedbackMeta = methodResult.feedbackMeta;
        }
      } else {
        const firstResult = methodResult.results[0];
        searchResponse = firstResult.excerpt || firstResult.content || 'No content available';
      }
      
      // Extract chunks if available (for RAG searches: AI Document Chat and Hybrid Search)
      if ((searchType === 'ai-document-chat' || searchType === 'hybrid-search') && methodResult.results && methodResult.results[0] && methodResult.results[0].chunks) {
        chunks = methodResult.results[0].chunks;
      } else if (methodResult.results && methodResult.results.length) {
        // For all other document search types, use result excerpts as source chunks
        chunks = methodResult.results.slice(0, 8).map(r => r.excerpt || r.content || '').filter(Boolean);
      }
      
      // Create search metrics for document searches
      searchMetrics = {
        model: model,
        total_duration: (endTime - startTime) * 1000000,
        load_duration: 100000000,
        eval_count: Math.floor(searchResponse.length / 4),
        eval_duration: (endTime - startTime - 100) * 1000000,
        context_size: context,
        temperature: temperature,
        topK: topK || null,
        token_limit: tokenLimit || null
      };
      
    } else {
      // For non-document searches, use simple model response with metrics
      const startTime = Date.now();
      // The direct-path prompt sent to the model is simply the (possibly improved) query.
      fullPrompt = query;
      const response = await fetch('http://localhost:11434/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: model,
          messages: [{ role: 'user', content: query }],
          stream: false,
          think: false,
          options: {
            temperature: temperature,
            num_ctx: context,
            thinking: false,
            ...(tokenLimit && tokenLimit !== 'No Limit' ? { num_predict: parseInt(tokenLimit) } : {})
          }
        })
      });
      
      if (!response.ok) {
        throw new Error(`Ollama API error: ${response.status}`);
      }
      
      const result = await response.json();
      searchResponse = result.message?.content || 'No response generated';
      // Strip chain-of-thought <think>...</think> blocks (qwen3.5, gemma4, etc.)
      searchResponse = searchResponse.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
      if (!searchResponse) searchResponse = 'No response generated';
      
      // Capture search metrics
      searchMetrics = {
        model: model,
        total_duration: result.total_duration || (Date.now() - startTime) * 1000000,
        load_duration: result.load_duration || 0,
        eval_count: result.eval_count || 0,
        eval_duration: result.eval_duration || 0,
        context_size: context,
        temperature: temperature,
        topK: topK || null,
        token_limit: tokenLimit || null
      };
    }
    
    // Capture the search model's resident footprint before Phase 2 scoring loads a
    // different model (which can evict it from /api/ps). Best-effort; never fails search.
    if (searchMetrics) {
      const res = await captureModelResources(model);
      if (res) {
        searchMetrics.resident_mb = res.residentMB;
        searchMetrics.loaded_context = res.loadedContext;
        searchMetrics.model_digest = res.digest;
      }
    }

    // Phase 2: Optional Scoring
    let scores = null;
    let scoringMetrics = null;
    if (score && scoreModel) {
      try {
        // Strip display-only markup from chunks so the judge sees clean document text,
        // consistent with what the RAG prompt builders now feed the answering model.
        const scoringChunks = sanitizeChunks(chunks);
        const scoringResult = await scoringService.score(query, answerForScoring || searchResponse, scoreModel, 2048, scoringChunks);
        scores = scoringResult.scores;
        scoringMetrics = scoringResult.metrics;
      } catch (error) {
        logger.error('Scoring failed:', error.message);
      }
    }
    
    // Get system information
    const deviceClient = new DeviceLicenseClient();
    const systemInfo = await deviceClient.getSystemInfo();
    
    // Build final result
    const result = {
      response: searchResponse,
      query,
      sourceType,
      collection,
      searchType,
      createdAt: new Date().toISOString(),
      testCode,
      scores,
      // Full-prompt capture fields
      systemPromptText: systemPrompt || null,
      systemPromptName: systemPromptName || null,
      originalQuery: queryMetadata.originalQuery || null,
      wasImproved: queryMetadata.wasImproved || false,
      detectedType: queryMetadata.detectedType || null,
      fullPrompt: fullPrompt || null,
      metrics: {
        ...(searchMetrics && { search: searchMetrics }),
        ...(scoringMetrics && { scoring: scoringMetrics })
      },
      queryMetadata,
      ...(chunks && { chunks }),
      ...(feedbackToken && { feedbackToken, feedbackMeta }),
      ...(methodResult?.searchLog && { searchLog: methodResult.searchLog }),
      ...systemInfo
    };
    
    // Log the search activity
    try {
      const logData = {
        ...result,
        userEmail: req.user?.email,
        sessionId: req.sessionId,
        ipAddress: req.ip,
        systemPromptName,
        collectionName: collection,
        searchMethod: searchType,
        documentsFound: chunks ? chunks.length : (searchResponse ? 1 : 0),
        documentsSearched: collection ? 'unknown' : 0
      };
      await SearchLogger.logSearch(logData);
    } catch (logError) {
      logger.error('Failed to log search:', logError.message);
    }
    
    logger.log('Sending response with keys:', Object.keys(result));
    res.json(result);
    
  } catch (error) {
    logger.error('Route error:', error.message);
    ErrorLogger.log(error, {
      source: 'search',
      method: req.method,
      url: req.originalUrl,
      statusCode: 500,
      user: req.body?.userEmail,
      extra: { query: req.body?.query, model: req.body?.model, searchType: req.body?.searchType }
    });
    res.status(500).json({ 
      error: 'Internal server error',
      message: error.message 
    });
  }
  };
}

router.post('/', requireAuthWithRateLimit(30, 60000), searchHandler({ modelOnly: false }));

// Session, CSRF and the tester check are applied where this router is mounted (server.mjs).
export const modelOnlyRouter = express.Router();
modelOnlyRouter.post('/', rateLimit(30, 60000), searchHandler({ modelOnly: true }));

// Exact Match Search endpoint
router.post('/line-search', async (req, res) => {
  try {
    const { query, options = {} } = req.body;
    const result = await searchOrchestrator.searchOne(query, 'line-search', options);
    res.json(result.results['line-search']);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Query Analysis endpoint - analyze query without running search
router.post('/analyze-query', async (req, res) => {
  try {
    const { query } = req.body;
    
    if (!query) {
      return res.status(400).json({ error: 'Query is required' });
    }
    
    // Analyze query
    const analysis = await queryAnalyzer.analyzeQuery(query, { testMode: false });
    
    // Get improvements
    const improved = await queryAnalyzer.enhanceQuery(query, analysis);
    
    // Get recommendations
    const recommendedMethod = queryAnalyzer.selectSearchMethod(analysis.type);
    const recommendedParams = queryAnalyzer.getOptimalParameters(analysis.type);
    
    res.json({
      original: query,
      analysis: analysis,
      improved: improved,
      recommendedMethod: recommendedMethod,
      recommendedParams: recommendedParams
    });
    
  } catch (error) {
    logger.error('Query analysis endpoint error:', error.message);
    res.status(500).json({ 
      error: 'Analysis failed',
      message: error.message 
    });
  }
});



export default router;
