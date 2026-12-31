// Collection-wide questions ("What are the most common types of documents in this collection?",
// "Summarize these documents") need every document represented, not the ten chunks that score
// highest, which can all come from two or three files. Used by Hybrid Search and AI Document Chat.
//
//   isCollectionWide(query)  the question is about the collection as a whole
//   isInventoryQuery(query)  it asks about the documents themselves (types, counts, a list)
//   coverageFirst(chunks, n) n chunks, taking each document's best chunk before any second chunk
//   documentTitles(name)     prompt section listing the collection's document names (capped)

import path from 'path';
import { secureFs } from '../utils/secureFileOps.mjs';
import { CollectionsUtil } from '../utils/collectionsUtil.mjs';

const COLLECTION_WIDE = /\b(this|the|these|whole|entire)\s+(collection|documents|files|library|records)\b|\bacross\b|\bmost\s+common\b|\b(types|kinds)\s+of\b|\boverview\b|\bsummar(y|ize|ise)\b|\bmain\s+topics\b/i;
const INVENTORY = /\b(types|kinds|list|number|how\s+many|which)\b[^.?!]{0,40}?\b(documents?|files?|records?|forms?)\b/i;
const MAX_TITLES = 100;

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

// "" when the collection has no collection.json. Titles only: the model is told they are not evidence.
export async function documentTitles(collection) {
  try {
    const file = path.join(CollectionsUtil.getCollectionsPath(), collection, 'collection.json');
    const manifest = JSON.parse(await secureFs.readFile(file, 'utf8'));
    const docs = Array.isArray(manifest.documents) ? manifest.documents : [];
    const names = docs.map(d => (typeof d === 'string' ? d : d && d.name)).filter(Boolean);
    if (names.length === 0) return '';
    if (names.length > MAX_TITLES) {
      const byType = {};
      docs.forEach(d => { const t = (d && d.sourceExt) || 'other'; byType[t] = (byType[t] || 0) + 1; });
      const counts = Object.entries(byType).map(([t, n]) => `${n} ${t}`).join(', ');
      return `\nThis collection has ${names.length} documents (${counts}); too many to list by title.\n`;
    }
    return `\nDocument titles in this collection (${names.length}; titles only, contents not shown, so use them to count or name documents, not as evidence of what a document says):\n${names.map(n => `- ${n}`).join('\n')}\n`;
  } catch (error) {
    if (error.code === 'ENOENT') return '';
    throw new Error(`Cannot read document titles for ${collection}: ${error.message}`);
  }
}
