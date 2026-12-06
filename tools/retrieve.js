// Phase 1: lexical (BM25) baseline retriever over data/rag/chunks.jsonl.
// No network calls, no API keys, no dependencies.
//
// Usage: node tools/retrieve.js "your query" [topN]
//
// This is a BASELINE, not semantic embeddings. It can retrieve chunks whose
// wording overlaps the query; it will miss paraphrases. See data/rag/README.md
// for how to swap in embeddings once OpenCode console access is verified.
//
// Also exports loadChunks() + search() so tools/eval-retrieval.js measures the
// exact same retrieval path as the CLI (no second, divergent implementation).

const fs = require('fs');
const path = require('path');

const CHUNKS_PATH = path.join(__dirname, '..', 'data', 'rag', 'chunks.jsonl');
const K1 = 1.5;
const B = 0.75;
const STOP = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'how', 'i',
  'in', 'is', 'it', 'of', 'on', 'or', 'that', 'the', 'this', 'to', 'was',
  'what', 'when', 'where', 'which', 'with', 'you', 'your', 'do', 'does',
]);

function tokenize(text) {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1 && !STOP.has(t));
}

function loadChunks() {
  if (!fs.existsSync(CHUNKS_PATH)) {
    console.error(`Missing ${CHUNKS_PATH}. Run tools/ingest.py first.`);
    process.exit(1);
  }
  return fs
    .readFileSync(CHUNKS_PATH, 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

// Returns [{ chunk, score }, ...] with score > 0, best first, capped at topN.
function search(chunks, query, topN) {
  const docs = chunks.map((c) => tokenize(c.text));
  const lengths = docs.map((d) => d.length);
  const avgdl = lengths.reduce((a, b) => a + b, 0) / (lengths.length || 1);
  const df = new Map();
  for (const doc of docs) {
    for (const term of new Set(doc)) df.set(term, (df.get(term) || 0) + 1);
  }

  const terms = [...new Set(tokenize(query))];
  const scores = chunks.map((chunk, i) => {
    const tf = new Map();
    for (const term of docs[i]) tf.set(term, (tf.get(term) || 0) + 1);
    let score = 0;
    for (const term of terms) {
      const f = tf.get(term) || 0;
      if (!f) continue;
      const n = df.get(term) || 0;
      const idf = Math.log(1 + (chunks.length - n + 0.5) / (n + 0.5));
      const norm = f * (K1 + 1) / (f + K1 * (1 - B + B * lengths[i] / avgdl));
      score += idf * norm;
    }
    return { chunk, score };
  });

  return scores
    .filter((h) => h.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topN);
}

function main() {
  const query = process.argv[2];
  const topN = parseInt(process.argv[3] || '5', 10);
  if (!query) {
    console.error('Usage: node tools/retrieve.js "your query" [topN]');
    process.exit(1);
  }

  const hits = search(loadChunks(), query, topN);

  if (!hits.length) {
    console.log('No lexical matches. (This retriever does not do semantic matching.)');
    return;
  }
  console.log(`BM25 lexical baseline — query: "${query}"\n`);
  hits.forEach((h, i) => {
    const c = h.chunk;
    const snippet = c.text.length > 240 ? c.text.slice(0, 240) + '…' : c.text;
    console.log(`${i + 1}. [${h.score.toFixed(2)}] ${c.id}`);
    console.log(`   source: ${c.source_ref}`);
    console.log(`   ${snippet.replace(/\s+/g, ' ')}\n`);
  });
}

if (require.main === module) main();

module.exports = { loadChunks, search };
