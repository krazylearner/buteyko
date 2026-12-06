// Phase 2: build a citation-ready source context block for the content agent.
//
// Usage: node tools/rag-context.js "query" [topN]
//
// Uses the same BM25 search() as tools/retrieve.js. No network calls, no API keys.
// This is still lexical retrieval, not semantic embeddings; paraphrases can be missed.

const { loadChunks, search } = require('./retrieve');

function main() {
  const query = process.argv[2];
  const topN = parseInt(process.argv[3] || '5', 10);
  if (!query) {
    console.error('Usage: node tools/rag-context.js "query" [topN]');
    process.exit(1);
  }

  const hits = search(loadChunks(), query, topN);

  if (!hits.length) {
    console.log('No lexical matches. This retriever does not do semantic matching.');
    console.log('Do not invent an answer. Say "not in my sources" or rephrase the query.');
    return;
  }

  console.log(`SOURCE CONTEXT — query: "${query}"`);
  console.log('Cite only these source_ref values. If a fact is not here, say "not in my sources".\n');

  hits.forEach((h, i) => {
    const c = h.chunk;
    console.log(`[${i + 1}] chunk_id=${c.id}`);
    console.log(`    source_ref=${c.source_ref}`);
    console.log(`    title=${c.title}`);
    console.log(c.text.trim());
    console.log('');
  });
}

main();
