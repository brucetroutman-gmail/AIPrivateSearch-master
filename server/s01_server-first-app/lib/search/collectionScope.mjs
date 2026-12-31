// Collection-wide questions ("What are the most common types of documents in this collection?",
// "Summarize these documents") need every document represented, not the ten chunks that score
// highest, which can all come from two or three files. Used by Hybrid Search and AI Document Chat.
//
//   isCollectionWide(query)  the question is about the collection as a whole
//   isInventoryQuery(query)  it asks about the documents themselves (types, counts, a list)
//   coverageFirst(chunks, n) n chunks, taking each document's best chunk before any second chunk
//   coveragePick(chunks, n, budget)  coverage-first, raised to one chunk per document when the
//                            collection has more documents than n and the context has room
//   coverageWithContext(chunks, n, settings)  coveragePick after raising the context (up to
//                            16384) as far as one chunk per document needs
//   documentTitles(name)     prompt section listing the collection's document names (capped),
//                            and the answer rule that goes with it

import path from 'path';
import { secureFs } from '../utils/secureFileOps.mjs';
import { CollectionsUtil } from '../utils/collectionsUtil.mjs';

const COLLECTION_WIDE = /\b(this|the|these|whole|entire)\s+(collection|documents|files|library|records)\b|\bacross\b|\bmost\s+common\b|\b(types|kinds)\s+of\b|\boverview\b|\bsummar(y|ize|ise)\b|\bmain\s+topics\b/i;
const INVENTORY = /\b(types|kinds|list|number|how\s+many|which)\b[^.?!]{0,40}?\b(documents?|files?|records?|forms?)\b/i;
const MAX_TITLES = 100;
// Added to the answer instructions when the titles are listed. Without it the models counted
// only the excerpts (10 of 15 documents for L3) and ignored the list.
const TITLES_RULE = ' To count, list or name documents, use the document titles list, not the excerpts: each title is one document, and the title states its type. Count every title of a type. Use the excerpts only for what a document says.';

export function isCollectionWide(query) {
  return COLLECTION_WIDE.test(String(query || ''));
}

export function isInventoryQuery(query) {
  return isCollectionWide(query) && INVENTORY.test(String(query || ''));
}

// `chunks` must already be in best-first order; each needs a `filename`.
export function coverageFirst(chunks, limit) {
  const byFile = new Map();
  for (const chunk of chunks) {
    if (!byFile.has(chunk.filename)) byFile.set(chunk.filename, []);
    byFile.get(chunk.filename).push(chunk);
  }
  const queues = [...byFile.values()];
  const picked = [];
  for (let round = 0; picked.length < limit && queues.some(q => q.length > round); round++) {
    for (const q of queues) {
      if (picked.length >= limit) break;
      if (q[round]) picked.push(q[round]);
    }
  }
  return picked;
}

// Context left for excerpts = context - answer tokens - the fixed prompt text, in characters.
const CHARS_PER_TOKEN = 3.3; // measured on the L3 prompt: mistral:7b 3.33, gemma4:12b 3.70, granite4.2:3b 3.87
const PROMPT_TOKENS = 400;   // instructions, question and source headers (about 1,100 characters)
const DEFAULT_ANSWER_TOKENS = 1024;

export function excerptBudgetChars({ contextSize, tokenLimit, reservedChars = 0 }) {
  const answer = Number.parseInt(tokenLimit, 10) || DEFAULT_ANSWER_TOKENS;
  return (Number(contextSize) - answer - PROMPT_TOKENS) * CHARS_PER_TOKEN - reservedChars;
}

// Up to `limit` chunks coverage-first, as before. When the collection has more documents than
// `limit`, the best chunk of each further document is added while the excerpts fit `budgetChars`,
// so a question about the whole collection can see every document (L3: 15 documents, topK 10).
export function coveragePick(chunks, limit, budgetChars) {
  const ordered = coverageFirst(chunks, chunks.length);
  const docCount = new Set(chunks.map(c => c.filename)).size;
  const picked = ordered.slice(0, limit);
  let used = picked.reduce((n, c) => n + c.content.length, 0);
  for (const chunk of ordered.slice(limit, docCount)) {
    if (used + chunk.content.length > budgetChars) break;
    picked.push(chunk);
    used += chunk.content.length;
  }
  return picked;
}

// A collection-wide question may raise the context to these sizes (never lowers it). Other
// questions keep the collection's context, so their memory use and test results do not change.
const CONTEXT_STEPS = [12288, 16384];

// Picks the smallest context in [contextSize, ...CONTEXT_STEPS] that holds one chunk per document
// (or `limit` chunks, whichever is more); if none does, the largest, with as many documents as fit.
export function coverageWithContext(chunks, limit, { contextSize, tokenLimit, reservedChars = 0 }) {
  const base = Number(contextSize);
  const docCount = new Set(chunks.map(c => c.filename)).size;
  const wanted = coverageFirst(chunks, Math.max(limit, docCount));
  const wantedChars = wanted.reduce((n, c) => n + c.content.length, 0);
  const sizes = [base, ...CONTEXT_STEPS.filter(n => n > base)];
  const fit = sizes.find(n => wantedChars <= excerptBudgetChars({ contextSize: n, tokenLimit, reservedChars }));
  const size = fit || sizes[sizes.length - 1];
  const chunksPicked = fit ? wanted : coveragePick(chunks, limit, excerptBudgetChars({ contextSize: size, tokenLimit, reservedChars }));
  return { chunks: chunksPicked, contextSize: size };
}

// { section, rule } for the prompt; both "" when the collection has no collection.json.
// Titles only: the model is told they are not evidence of what a document says.
export async function documentTitles(collection) {
  const none = { section: '', rule: '' };
  try {
    const file = path.join(CollectionsUtil.getCollectionsPath(), collection, 'collection.json');
    const manifest = JSON.parse(await secureFs.readFile(file, 'utf8'));
    const docs = Array.isArray(manifest.documents) ? manifest.documents : [];
    const names = docs.map(d => (typeof d === 'string' ? d : d && d.name)).filter(Boolean);
    if (names.length === 0) return none;
    if (names.length > MAX_TITLES) {
      const byType = {};
      docs.forEach(d => { const t = (d && d.sourceExt) || 'other'; byType[t] = (byType[t] || 0) + 1; });
      const counts = Object.entries(byType).map(([t, n]) => `${n} ${t}`).join(', ');
      return { section: `\nThis collection has ${names.length} documents (${counts}); too many to list by title.\n`, rule: '' };
    }
    const section = `\nDocument titles in this collection (${names.length}; titles only, contents not shown, so use them to count or name documents, not as evidence of what a document says):\n${names.map(n => `- ${n}`).join('\n')}\n`;
    return { section, rule: TITLES_RULE };
  } catch (error) {
    if (error.code === 'ENOENT') return none;
    throw new Error(`Cannot read document titles for ${collection}: ${error.message}`);
  }
}
