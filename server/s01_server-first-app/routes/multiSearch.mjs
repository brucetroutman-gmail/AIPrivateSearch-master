 
 
import express from 'express';
import { SearchOrchestrator } from '../lib/search/SearchOrchestrator.mjs';
import { ErrorLogger } from '../lib/utils/errorLogger.mjs';
import { captureModelResources } from '../lib/utils/runResources.mjs';
import { recordRun } from '../lib/utils/recommenderStore.mjs';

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
  try {
    const { query, options = {} } = req.body;
    const result = await searchOrchestrator.searchOne(query, 'line-search', options);
    res.json(result.results['line-search']);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/document-index', async (req, res) => {
  try {
    const { query, options = {} } = req.body;
    const result = await searchOrchestrator.searchOne(query, 'document-index', options);
    res.json(result.results['document-index']);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/document-search', async (req, res) => {
  try {
    const { query, options = {} } = req.body;
    const result = await searchOrchestrator.searchOne(query, 'document-search', options);
    res.json(result.results['document-search']);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/smart-search', async (req, res) => {
  try {
    const { query, options = {} } = req.body;
    const result = await searchOrchestrator.searchOne(query, 'smart-search', options);
    res.json(result.results['smart-search']);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/hybrid-search', async (req, res) => {
  try {
    const { query, options = {} } = req.body;
    const result = await searchOrchestrator.searchOne(query, 'hybrid-search', options);
    await recordInteractiveResources(options);
    res.json(result.results['hybrid-search']);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/ai-direct', async (req, res) => {
  try {
    const { query, options = {} } = req.body;
    const result = await searchOrchestrator.searchOne(query, 'ai-direct', options);
    await recordInteractiveResources(options);
    res.json(result.results['ai-direct']);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/ai-document-chat', async (req, res) => {
  try {
    const { query, options = {} } = req.body;
    const result = await searchOrchestrator.searchOne(query, 'ai-document-chat', options);
    await recordInteractiveResources(options);
    res.json(result.results['ai-document-chat']);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});



// Get available methods
router.get('/methods', (req, res) => {
  res.json({
    methods: searchOrchestrator.getAvailableMethods(),
    descriptions: {
      'line-search': 'Line-by-line search with context and Boolean logic',
      'document-index': 'Structured queries using document metadata',
      'document-search': 'Indexed search with ranking and stemming',
      'smart-search': 'Semantic similarity using embeddings',
      'hybrid-search': 'Combined keyword and semantic methods',
      'ai-direct': 'Question-answering models for contextual understanding',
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

// Index collection document indexes into SQLite database
router.post('/document-index-create', async (req, res) => {
  try {
    const { collection } = req.body;
    
    if (!collection) {
      return res.status(400).json({ error: 'Collection parameter is required' });
    }
    
    const result = await searchOrchestrator.indexCollectionDocumentIndex(collection);
    res.json({
      success: true,
      collection,
      documentsProcessed: result.documentsProcessed
    });
  } catch (error) {
    console.error('Document index creation error:', error);
    res.status(500).json({ 
      error: 'Doc Index creation failed', 
      message: error.message 
    });
  }
});

// Index single document for real-time progress
router.post('/document-index-create-single', async (req, res) => {
  try {
    const { collection, filename } = req.body;
    
    if (!collection || !filename) {
      return res.status(400).json({ error: 'Collection and filename parameters are required' });
    }
    
    const result = await searchOrchestrator.indexSingleDocument(collection, filename);
    res.json({
      success: true,
      collection,
      filename,
      docId: result.docId,
      updated: result.updated
    });
  } catch (error) {
    console.error('Single document index creation error:', error);
    console.error('Error stack:', error.stack);
    res.status(500).json({ 
      error: 'Single Doc Index creation failed', 
      message: error.message,
      stack: error.stack
    });
  }
});

// Cleanup META_ files
router.post('/cleanup-meta-files', async (req, res) => {
  try {
    const { collection } = req.body;
    
    if (!collection) {
      return res.status(400).json({ error: 'Collection parameter is required' });
    }
    
    const result = await searchOrchestrator.cleanupMetaFiles(collection);
    res.json({
      success: true,
      collection,
      filesDeleted: result.filesDeleted
    });
  } catch (error) {
    console.error('META file cleanup error:', error);
    res.status(500).json({ 
      error: 'META file cleanup failed', 
      message: error.message 
    });
  }
});

// View document index for a specific document
router.post('/document-index-view', async (req, res) => {
  try {
    const { collection, filename } = req.body;
    
    if (!collection || !filename) {
      return res.status(400).json({ error: 'Collection and filename parameters are required' });
    }
    
    const result = await searchOrchestrator.getDocumentIndex(collection, filename);
    res.json({
      success: !!result,
      documentIndex: result
    });
  } catch (error) {
    console.error('Document index view error:', error);
    res.status(500).json({ 
      error: 'Failed to load Doc Index', 
      message: error.message 
    });
  }
});

// Update document index comments
router.post('/document-index-update', async (req, res) => {
  try {
    const { id, comments } = req.body;
    
    if (!id) {
      return res.status(400).json({ error: 'Document Index ID is required' });
    }
    
    const result = await searchOrchestrator.updateDocumentIndexComments(id, comments);
    res.json({
      success: true,
      updated: result.updated
    });
  } catch (error) {
    console.error('Document index update error:', error);
    res.status(500).json({ 
      error: 'Failed to update Doc Index', 
      message: error.message 
    });
  }
});

// Update all document index fields
router.post('/document-index-update-all', async (req, res) => {
  try {
    const documentIndex = req.body;
    
    if (!documentIndex.id) {
      return res.status(400).json({ error: 'Document Index ID is required' });
    }
    
    const result = await searchOrchestrator.updateAllDocumentIndex(documentIndex);
    res.json({
      success: true,
      updated: result.updated
    });
  } catch (error) {
    console.error('Document index update all error:', error);
    res.status(500).json({ 
      error: 'Failed to update Doc Index', 
      message: error.message 
    });
  }
});

// Get document index status for collection
router.post('/document-index-status', async (req, res) => {
  try {
    const { collection } = req.body;
    
    if (!collection) {
      return res.status(400).json({ error: 'Collection parameter is required' });
    }
    
    const result = await searchOrchestrator.getDocumentIndexStatus(collection);
    res.json({
      success: true,
      documents: result
    });
  } catch (error) {
    console.error('Document index status error:', error);
    res.status(500).json({ 
      error: 'Failed to get Doc Index status', 
      message: error.message 
    });
  }
});

// Remove document index from SQLite database
router.post('/document-index-remove', async (req, res) => {
  try {
    const { collection, filename } = req.body;
    
    if (!collection || !filename) {
      return res.status(400).json({ error: 'Collection and filename parameters are required' });
    }
    
    const result = await searchOrchestrator.removeDocumentIndex(collection, filename);
    res.json({
      success: true,
      removed: result.removed
    });
  } catch (error) {
    console.error('Document index removal error:', error);
    res.status(500).json({ 
      error: 'Failed to remove Doc Index', 
      message: error.message 
    });
  }
});

export default router;