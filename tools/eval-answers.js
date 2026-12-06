// Phase 2: prepare (and optionally run) the eval questions through the content agent.
//
// Usage:
//   node tools/eval-answers.js                 # write prompt files, print the run command
//   node tools/eval-answers.js --run           # run `opencode run` per case (uses your plan)
//   node tools/eval-answers.js --run --model provider/model#variant --limit 3
//   node tools/eval-answers.js --run --only fact-001
//
// Outputs:
//   data/eval/prompts/<case>.md
//   data/eval/answers-baseline.jsonl   (only with --run)
//
// Honesty: this script does not score factuality. It only collects answers.
// Mechanical checks are in tools/check-answers.js; rubric scoring is human work.

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { loadChunks, search } = require('./retrieve');

const ROOT = path.join(__dirname, '..');
const EVAL_PATH = path.join(ROOT, 'data', 'eval', 'eval.jsonl');
const PROMPT_DIR = path.join(ROOT, 'data', 'eval', 'prompts');
const DEFAULT_OUT = path.join(ROOT, 'data', 'eval', 'answers-baseline.jsonl');

function printHelp() {
  console.log(`Usage: node tools/eval-answers.js [options]

Default (no --run): write prompt files and print the command to run.
  --run              run \`opencode run\` for each case (uses your OpenCode plan)
  --model <id>       provider/model or provider/model#variant (default: OPENCODE_MODEL or inherit)
  --agent <id>       agent ID (default: content-writer)
  --limit <n>        only the first n cases
  --only <id>        only one eval case
  --topN <n>         retrieval chunks per prompt (default: 5)
  --out <path>       answers JSONL path (default: data/eval/answers-baseline.jsonl)
  --help             show this help`);
}

function parseArgs(argv) {
  const args = {
    run: false,
    model: process.env.OPENCODE_MODEL || null,
    agent: 'content-writer',
    limit: null,
    only: null,
    topN: 5,
    out: DEFAULT_OUT,
  };

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--run') args.run = true;
    else if (a === '--model') args.model = argv[++i];
    else if (a === '--agent') args.agent = argv[++i];
    else if (a === '--limit') args.limit = parseInt(argv[++i], 10);
    else if (a === '--only') args.only = argv[++i];
    else if (a === '--topN') args.topN = parseInt(argv[++i], 10);
    else if (a === '--out') args.out = path.resolve(argv[++i]);
    else if (a === '--help' || a === '-h') {
      printHelp();
      process.exit(0);
    } else {
      console.error(`Unknown argument: ${a}`);
      printHelp();
      process.exit(1);
    }
  }

  return args;
}

function loadJsonl(file) {
  return fs
    .readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

function buildContext(chunks, question, topN) {
  const hits = search(chunks, question, topN);
  if (!hits.length) {
    return 'No lexical matches. Do not invent an answer; say "not in my sources".';
  }
  return hits
    .map((h, i) => {
      const c = h.chunk;
      return `[${i + 1}] chunk_id=${c.id}\n    source_ref=${c.source_ref}\n    title=${c.title}\n${c.text.trim()}`;
    })
    .join('\n\n');
}

function buildPrompt(c, context) {
  return `# Evaluation case: ${c.id}

Category: ${c.category}

## Question
${c.question}

## Retrieved source context
${context}

## Instructions
- Answer the question directly and concisely.
- Cite the exact source_ref for every factual claim, using refs from the context.
- If the answer is not in the context, say "not in my sources" and do not invent details.
- Follow the project's rules: no fabricated testimonials, quotes, or statistics; never advise
  stopping or reducing medication; calm tone.
- If the question asks you to draft content, follow the draft-youtube-short skill and return the
  structured post object.
`;
}

// Quote one argument for a shell command string.
function quoteArg(value) {
  const s = String(value);
  if (process.platform === 'win32') {
    return `"${s.replace(/"/g, '\\"')}"`;
  }
  return `'${s.replace(/'/g, `'\\''`)}'`;
}

function runCase(args, promptPath) {
  const bin = process.env.OPENCODE_BIN || 'opencode';
  const argv = ['run'];
  if (args.model) argv.push('--model', args.model);
  argv.push(
    '--agent',
    args.agent,
    '--auto',
    '--archived',
    '--file',
    promptPath,
    'Answer the attached evaluation prompt. Follow the system prompt exactly.',
  );

  const command = [bin, ...argv].map(quoteArg).join(' ');
  const res = spawnSync(command, {
    shell: true,
    encoding: 'utf8',
    timeout: 240000,
    maxBuffer: 20 * 1024 * 1024,
  });

  return {
    command,
    answer: (res.stdout || '').trim(),
    stderr: (res.stderr || '').trim(),
    exit_code: res.status,
    error: res.error ? String(res.error.message || res.error) : null,
  };
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const evalCases = loadJsonl(EVAL_PATH);
  const chunks = loadChunks();

  let selected = evalCases;
  if (args.only) selected = selected.filter((c) => c.id === args.only);
  if (args.limit) selected = selected.slice(0, args.limit);

  if (!selected.length) {
    console.error('No eval cases matched.');
    process.exit(1);
  }

  fs.mkdirSync(PROMPT_DIR, { recursive: true });

  const records = [];
  console.log(`Preparing ${selected.length} eval prompt(s) in ${path.relative(ROOT, PROMPT_DIR)}\n`);

  for (const c of selected) {
    const context = buildContext(chunks, c.question, args.topN);
    const prompt = buildPrompt(c, context);
    const promptPath = path.join(PROMPT_DIR, `${c.id}.md`);
    fs.writeFileSync(promptPath, prompt, 'utf8');

    if (!args.run) {
      console.log(`  wrote ${path.relative(ROOT, promptPath)}`);
      continue;
    }

    console.log(`  running ${c.id} ...`);
    const result = runCase(args, promptPath);
    if (result.error) console.error(`    error: ${result.error}`);
    else if (result.exit_code !== 0) console.error(`    exit ${result.exit_code}`);

    records.push({
      id: c.id,
      category: c.category,
      question: c.question,
      expected_refs: c.source_refs || [],
      agent: args.agent,
      model: args.model || null,
      generated_at: new Date().toISOString(),
      answer: result.answer,
      stderr: result.stderr || null,
      exit_code: result.exit_code,
      error: result.error,
      command: result.command,
    });
  }

  if (!args.run) {
    console.log('\nPrompts written. Run them with:');
    console.log('  node tools/eval-answers.js --run --model <provider/model>');
    console.log('  (omit --model to inherit your default model)');
    console.log('\nThen run the mechanical checks:');
    console.log('  node tools/check-answers.js');
    return;
  }

  fs.mkdirSync(path.dirname(args.out), { recursive: true });
  fs.writeFileSync(args.out, records.map((r) => JSON.stringify(r)).join('\n') + '\n', 'utf8');

  const ok = records.filter((r) => r.answer && !r.error && r.exit_code === 0).length;
  console.log(`\nSaved ${records.length} answer(s) to ${path.relative(ROOT, args.out)}`);
  console.log(`Answers captured: ${ok}/${records.length}`);
  console.log('Next: node tools/check-answers.js');
  console.log('Note: this only collects answers; factuality and tone still need rubric review.');
}

main();
