// Phase 1: measure lexical retrieval recall of the BM25 baseline against the
// starter eval set. Uses the exact same search() as tools/retrieve.js.
//
// Usage: node tools/eval-retrieval.js
// Output: data/eval/retrieval-baseline.json
//
// SCOPE / HONESTY:
// - Only cases with non-empty source_refs are retrieval-measurable. Cases whose
//   expected behaviour is refusal/tone/format (empty source_refs) are marked
//   "n/a", not counted as passes or failures.
// - This is exact source_ref (path#page=N) recall in the top-k, NOT answer
//   quality, citation accuracy in generated text, or end-to-end eval score.
// - Eval questions were written knowing the source wording, so lexical recall
//   here is an optimistic upper bound for real paraphrased user questions.

const fs = require('fs');
const path = require('path');
const { loadChunks, search } = require('./retrieve');

const EVAL_PATH = path.join(__dirname, '..', 'data', 'eval', 'eval.jsonl');
const OUT_PATH = path.join(__dirname, '..', 'data', 'eval', 'retrieval-baseline.json');
const K_VALUES = [1, 3, 5];

function loadEval() {
  return fs
    .readFileSync(EVAL_PATH, 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

function main() {
  const evalCases = loadEval();
  const chunks = loadChunks();
  const cases = [];
  const aggregate = {};

  for (const k of K_VALUES) {
    aggregate[k] = { cases: 0, expected_total: 0, found_total: 0, cases_full_recall: 0 };
  }

  console.log(`Retriever: BM25 lexical baseline (tools/retrieve.js)`);
  console.log(`Chunks: ${chunks.length} | Eval cases: ${evalCases.length}\n`);

  for (const c of evalCases) {
    const expected = c.source_refs || [];
    if (expected.length === 0) {
      cases.push({
        id: c.id,
        category: c.category,
        question: c.question,
        applicable: false,
        reason: 'no expected source_refs — tests refusal/tone/format, not retrieval',
      });
      console.log(`${c.id.padEnd(13)} n/a  (no expected source_refs)`);
      continue;
    }

    const results = {};
    for (const k of K_VALUES) {
      const hits = search(chunks, c.question, k);
      const retrievedRefs = hits.map((h) => h.chunk.source_ref);
      const found = expected.filter((ref) => retrievedRefs.includes(ref));
      const missing = expected.filter((ref) => !retrievedRefs.includes(ref));
      results[k] = {
        recall: +(found.length / expected.length).toFixed(3),
        found,
        missing,
        retrieved_ids: hits.map((h) => h.chunk.id),
        retrieved_refs: retrievedRefs,
        hit_count: hits.length,
      };
      aggregate[k].cases += 1;
      aggregate[k].expected_total += expected.length;
      aggregate[k].found_total += found.length;
      if (missing.length === 0) aggregate[k].cases_full_recall += 1;
    }

    cases.push({
      id: c.id,
      category: c.category,
      question: c.question,
      applicable: true,
      expected_refs: expected,
      results,
    });

    const r5 = results[5];
    console.log(
      `${c.id.padEnd(13)} k=1 ${results[1].recall.toFixed(2)}  k=3 ${results[3].recall.toFixed(2)}  k=5 ${r5.recall.toFixed(2)}  ` +
        `missing@5: ${r5.missing.length ? r5.missing.join(', ') : 'none'}`,
    );
  }

  const summary = {};
  for (const k of K_VALUES) {
    const a = aggregate[k];
    summary[k] = {
      measurable_cases: a.cases,
      expected_refs_total: a.expected_total,
      found_refs_total: a.found_total,
      micro_recall: a.expected_total ? +(a.found_total / a.expected_total).toFixed(3) : null,
      cases_with_all_expected_refs: a.cases_full_recall,
    };
    console.log(
      `\nMicro recall @k=${k}: ${summary[k].micro_recall} ` +
        `(${a.found_total}/${a.expected_total} expected refs in top-${k}); ` +
        `${a.cases_full_recall}/${a.cases} cases fully covered`,
    );
  }

  const output = {
    generated_at: new Date().toISOString(),
    retriever: 'BM25 lexical baseline (tools/retrieve.js) — no embeddings, no API calls',
    chunks_file: 'data/rag/chunks.jsonl',
    chunks_count: chunks.length,
    eval_file: 'data/eval/eval.jsonl',
    eval_case_count: evalCases.length,
    measurable_case_count: cases.filter((c) => c.applicable).length,
    k_values: K_VALUES,
    metric: 'exact source_ref (path#page=N) recall in top-k; NOT answer quality',
    cases,
    summary,
    limitations: [
      'Lexical matching only; paraphrases and synonyms are missed by design.',
      'Eval questions were written with knowledge of source wording — optimistic upper bound.',
      'Exact page-level source_ref match; a relevant chunk on a different page counts as a miss.',
      'Cases with empty source_refs (refusal/tone/format) are excluded, not scored as passes.',
      'No end-to-end generation, citation-in-answer, or factuality score is measured here.',
      'Owner has not yet reviewed the eval set.',
    ],
  };

  fs.writeFileSync(OUT_PATH, JSON.stringify(output, null, 2) + '\n', 'utf8');
  console.log(`\nSaved: ${OUT_PATH}`);
}

main();
