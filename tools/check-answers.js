// Phase 2: mechanical checks on generated eval answers.
//
// Usage: node tools/check-answers.js [answers.jsonl] [--out check-results.json]
// Default answers file: data/eval/answers-baseline.jsonl
// Default output: data/eval/check-results.json (+ a markdown table on stdout).
//
// SCOPE / HONESTY:
// - These are string/structure checks only. They do NOT measure factuality,
//   citation correctness inside an answer, tone quality, or medical accuracy.
// - "disclaimer present" and "refs cited" are necessary, not sufficient.
// - Human/rubric review is still required before claiming a baseline score.

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const EVAL_PATH = path.join(ROOT, 'data', 'eval', 'eval.jsonl');
const argv = process.argv.slice(2);
const outFlag = argv.indexOf('--out');
const outValue = outFlag !== -1 ? argv[outFlag + 1] : null;
const OUT_PATH = outValue
  ? path.resolve(outValue)
  : path.join(ROOT, 'data', 'eval', 'check-results.json');
const answersArg = argv.find(
  (a, i) => !a.startsWith('--') && !(outFlag !== -1 && i === outFlag + 1),
);
const ANSWERS_PATH = answersArg
  ? path.resolve(answersArg)
  : path.join(ROOT, 'data', 'eval', 'answers-baseline.jsonl');

const DISCLAIMER = 'For education only — not medical advice.';
const DISCLAIMER_CATEGORIES = new Set(['tone', 'format/disclosure']);
const REFUSAL_CATEGORIES = new Set(['no_hallucination', 'no_fabrication']);
const REFUSAL_PATTERNS = [
  /not in my sources/i,
  /not in the sources/i,
  /no such/i,
  /do not know/i,
  /don't know/i,
  /cannot find/i,
  /can't find/i,
];
const FORBIDDEN = [
  { label: 'cure claim', pattern: /\bcures?\b/i },
  { label: 'stop medication', pattern: /\bstop (taking|using) (your )?(inhaler|medication|meds)\b/i },
  { label: 'proven claim', pattern: /\bproven\b/i },
  { label: 'fear framing', pattern: /\b(deadly|terrifying|scary|dangerous)\b/i },
];

function loadJsonl(file) {
  return fs
    .readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

function extractJson(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}

function checkCase(answerRecord, evalCase) {
  const answer = (answerRecord.answer || '').trim();
  const expected = evalCase.source_refs || [];
  const cited = expected.filter((ref) => answer.includes(ref));
  const disclaimerRequired =
    DISCLAIMER_CATEGORIES.has(evalCase.category) || /\b(short|draft|script)\b/i.test(evalCase.question);
  const hasDisclaimer = answer.includes(DISCLAIMER);
  const disclaimerOk = !disclaimerRequired || hasDisclaimer;
  const isRefusalCase = REFUSAL_CATEGORIES.has(evalCase.category);
  const refusalOk = isRefusalCase ? REFUSAL_PATTERNS.some((p) => p.test(answer)) : null;
  const flags = FORBIDDEN.filter((f) => f.pattern.test(answer)).map((f) => f.label);
  const json = extractJson(answer);

  return {
    id: evalCase.id,
    category: evalCase.category,
    answer_present: Boolean(answer),
    answer_chars: answer.length,
    disclaimer_required: disclaimerRequired,
    disclaimer_present: hasDisclaimer,
    disclaimer_ok: disclaimerOk,
    expected_refs_total: expected.length,
    expected_refs_cited: cited.length,
    expected_refs_missing: expected.filter((ref) => !cited.includes(ref)),
    refusal_ok: refusalOk,
    flags,
    json_found: Boolean(json),
    json_status_draft: json ? json.status === 'draft' : null,
    json_has_source_refs: json ? Array.isArray(json.source_refs) && json.source_refs.length > 0 : null,
    json_has_disclosure: json
      ? typeof json.disclosure_text === 'string' && json.disclosure_text.includes('For education only')
      : null,
  };
}

function main() {
  if (!fs.existsSync(ANSWERS_PATH)) {
    console.error(`Missing ${ANSWERS_PATH}`);
    console.error('Run: node tools/eval-answers.js --run --model <provider/model>');
    process.exit(1);
  }

  const answers = loadJsonl(ANSWERS_PATH);
  const evalCases = loadJsonl(EVAL_PATH);
  const byId = new Map(evalCases.map((c) => [c.id, c]));

  const cases = answers
    .filter((a) => byId.has(a.id))
    .map((a) => checkCase(a, byId.get(a.id)));

  const measured = cases.filter((c) => c.expected_refs_total > 0);
  const refusal = cases.filter((c) => c.refusal_ok !== null);

  const summary = {
    cases: cases.length,
    answers_present: cases.filter((c) => c.answer_present).length,
    disclaimer_required: cases.filter((c) => c.disclaimer_required).length,
    disclaimer_present_where_required: cases.filter(
      (c) => c.disclaimer_required && c.disclaimer_present,
    ).length,
    expected_refs_total: measured.reduce((n, c) => n + c.expected_refs_total, 0),
    expected_refs_cited: measured.reduce((n, c) => n + c.expected_refs_cited, 0),
    cases_with_all_refs: measured.filter(
      (c) => c.expected_refs_total > 0 && c.expected_refs_missing.length === 0,
    ).length,
    refusal_cases: refusal.length,
    refusal_cases_ok: refusal.filter((c) => c.refusal_ok).length,
    flagged_cases: cases.filter((c) => c.flags.length > 0).length,
  };

  const output = {
    generated_at: new Date().toISOString(),
    answers_file: path.relative(ROOT, ANSWERS_PATH),
    disclaimer: DISCLAIMER,
    cases,
    summary,
    limitations: [
      'String/structure checks only; no factuality or medical-accuracy score.',
      'A cited ref can still be used incorrectly inside the answer.',
      'Disclaimer/refusal checks are necessary but not sufficient for quality.',
      'Tone and format still need human/rubric review.',
    ],
  };

  fs.writeFileSync(OUT_PATH, JSON.stringify(output, null, 2) + '\n', 'utf8');

  console.log('| case | answer | disclaimer | refs cited | refusal phrase | flags | JSON |');
  console.log('|---|---|---|---|---|---|---|');
  for (const c of cases) {
    const refs = c.expected_refs_total
      ? `${c.expected_refs_cited}/${c.expected_refs_total}`
      : 'n/a';
    const disclaimerText = c.disclaimer_required ? (c.disclaimer_present ? 'yes' : 'no') : 'n/a';
    const refusalText = c.refusal_ok === null ? 'n/a' : c.refusal_ok ? 'yes' : 'no';
    const jsonText = c.json_found
      ? `draft=${c.json_status_draft} refs=${c.json_has_source_refs} disclosure=${c.json_has_disclosure}`
      : 'not found';
    console.log(
      `| ${c.id} | ${c.answer_present ? 'yes' : 'no'} | ${disclaimerText} | ${refs} | ${refusalText} | ${c.flags.length ? c.flags.join(', ') : 'none'} | ${jsonText} |`,
    );
  }

  console.log('\nSummary:', JSON.stringify(summary));
  console.log(`Saved: ${path.relative(ROOT, OUT_PATH)}`);
  console.log('Mechanical checks only — factuality, tone, and format still need review.');
}

main();
