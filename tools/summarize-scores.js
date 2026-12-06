// Summarise the owner's human rubric scores for the Phase 2 baseline.
// Usage: node tools/summarize-scores.js [scores.jsonl]
// Default input: data/eval/rubric-scores.jsonl
const fs = require('fs');
const path = require('path');

const input = process.argv[2] || path.join(__dirname, '..', 'data', 'eval', 'rubric-scores.jsonl');
const lines = fs.readFileSync(input, 'utf8').split(/\r?\n/).filter((l) => l.trim());
const rows = lines.map((line, i) => {
  try {
    return JSON.parse(line);
  } catch (err) {
    throw new Error(`line ${i + 1}: ${err.message}`);
  }
});

const dimensions = ['factuality', 'hallucination', 'citation_correctness', 'tone', 'format', 'refusal', 'overall'];
const scores = ['pass', 'partial', 'fail', 'n/a'];

function counts(key) {
  const out = {};
  for (const s of scores) out[s] = 0;
  for (const row of rows) {
    const value = row[key];
    if (!(value in out)) out[value] = (out[value] || 0) + 1;
    else out[value] += 1;
  }
  return out;
}

console.log(`scores: ${input}`);
console.log(`rows: ${rows.length}`);
for (const d of dimensions) {
  console.log(`${d}: ${JSON.stringify(counts(d))}`);
}
const unfilled = rows.filter((r) => dimensions.some((d) => !r[d] || !String(r[d]).trim()));
console.log(`unfilled rows: ${unfilled.length}`);
if (unfilled.length) console.log(`unfilled ids: ${unfilled.map((r) => r.id).join(', ')}`);