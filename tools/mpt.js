// Phase 5 media scaffold: render a Short with MoneyPrinterTurbo (MIT).
//
// MPT is an external Python app, not vendored here. This module builds the render
// command from a reviewed post object and can run it when MPT is installed.
//
// Verified from the upstream repo on 2026-12-12 (README + cli.py):
//   - `--video-script` supplies a complete script and skips LLM script generation.
//   - `--video-aspect` accepts 9:16 / 16:9 / 1:1; output is 1080x1920 for 9:16.
//   - `--video-source` defaults to pexels; `local` uses our own files.
//   - Voice ids come from docs/voice-list.txt (e.g. en-US-AriaNeural).
//   - Publishing is a separate toggle inside MPT; we keep it off and hand the
//     rendered file to Postiz through tools/postiz.js, so approval stays in front.
//
// Re-checked against the cloned repo (v1.3.12, 2026-12-13): every flag used below
// still exists. `--video-source pexels` still needs PEXELS_API_KEY.
//
// How MPT is invoked on Windows: Node cannot spawn a .cmd/.bat file directly
// (`spawnSync` returns EINVAL), so point MPT_PYTHON at the venv interpreter and
// let this module call `cli.py` itself. MPT_BIN stays for a real native binary.
//
//   MPT_PYTHON=C:\path\to\.mpt\venv\Scripts\python.exe
//   MPT_DIR=C:\path\to\.mpt\MoneyPrinterTurbo      (also used as the cwd)
//
// NOT verified: an actual render on this machine.

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const DEFAULT_VOICE = 'en-US-AriaNeural';
const MAX_SECONDS = 180;

// One render command for one post. Nothing here decides content: the script is the
// approved body, verbatim.
function buildCommand(post, options = {}) {
  const {
    aspect = '9:16',
    language = 'en-US',
    source = 'pexels',
    voice = DEFAULT_VOICE,
    materials = null,
    count = 1,
  } = options;

  if (!post || typeof post.body !== 'string' || !post.body.trim()) {
    throw new Error('post.body is empty; there is no script to render');
  }
  if (!['9:16', '16:9', '1:1'].includes(aspect)) {
    throw new Error(`unsupported aspect "${aspect}"`);
  }

  const terms = (post.hashtags || [])
    .map((tag) => String(tag).replace(/^#/, '').trim())
    .filter(Boolean)
    .join(',');

  const args = [
    'cli',
    '--video-script',
    post.body,
    '--video-aspect',
    aspect,
    '--video-language',
    language,
    '--video-source',
    source,
    '--video-count',
    String(count),
  ];
  if (terms) args.push('--video-terms', terms);
  if (voice) args.push('--voice-name', voice);
  if (source === 'local') {
    if (!materials || materials.length === 0) {
      throw new Error('--video-source local requires at least one local file');
    }
    args.push('--video-materials', materials.join(','));
  }
  return { cmd: 'mpt', args };
}

// Environment for a render: MPT must not cross-post on its own, and the Postiz
// credentials must not leak into a render process.
function renderEnv(env = process.env) {
  const clean = { ...env };
  for (const key of Object.keys(clean)) {
    if (/UPLOAD_POST|UPLOADPOST|POSTIZ_/i.test(key)) delete clean[key];
  }
  return clean;
}

function shellQuote(value) {
  return /[\s"&|<>^]/.test(value) ? `"${String(value).replace(/"/g, '\\"')}"` : String(value);
}

function plan(post, options = {}) {
  const { cmd, args } = buildCommand(post, options);
  const warnings = [];
  if (!Number.isFinite(post?.media?.[0]?.duration_seconds)) {
    warnings.push('duration is unknown until a file exists; MPT output must be checked with ffprobe');
  }
  return {
    cmd,
    args,
    command: [cmd, ...args.map(shellQuote)].join(' '),
    script_words: post.body.trim().split(/\s+/).length,
    max_seconds: MAX_SECONDS,
    autoPublish: false,
    warnings,
  };
}

// Work out how to start MPT. Preference order:
//   1. MPT_PYTHON (+ MPT_CLI, or MPT_DIR/cli.py) — works on Windows.
//   2. MPT_BIN — a real executable (not a .cmd/.bat).
//   3. `mpt` on PATH.
//   `mode` matters: the `mpt` console script takes a subcommand (`mpt cli ...`),
//   while a direct `python cli.py` run must not receive that extra `cli` token.
function resolveRunner(env = process.env) {
  if (env.MPT_PYTHON) {
    const dir = env.MPT_DIR || '';
    const cli = env.MPT_CLI || (dir ? path.join(dir, 'cli.py') : 'cli.py');
    return {
      ok: true,
      mode: 'script',
      cmd: env.MPT_PYTHON,
      prefixArgs: [cli],
      cwd: dir || undefined,
      source: 'MPT_PYTHON',
    };
  }
  if (env.MPT_BIN) {
    return { ok: true, mode: 'command', cmd: env.MPT_BIN, prefixArgs: [], cwd: env.MPT_DIR || undefined, source: 'MPT_BIN' };
  }
  const probe = process.platform === 'win32' ? 'where' : 'which';
  const res = spawnSync(probe, ['mpt'], { encoding: 'utf8' });
  if (res.status === 0 && res.stdout.trim()) {
    const found = res.stdout.trim().split(/\r?\n/)[0];
    return { ok: true, mode: 'command', cmd: 'mpt', prefixArgs: [], cwd: env.MPT_DIR || undefined, source: probe, path: found };
  }
  return { ok: false };
}

// Turn the upstream `mpt cli <flags>` argument list into what this runner needs.
function runnerArgs(runner, args) {
  const flags = runner.mode === 'script' ? args.slice(1) : args;
  return [...runner.prefixArgs, ...flags];
}

// Kept for the existing self-test/API surface.
function hasMpt(env = process.env) {
  return resolveRunner(env);
}

function batchFileError(bin) {
  return new Error(
    `MPT is resolved to a batch file (${bin}); Node cannot spawn .cmd/.bat without a shell. ` +
      'Set MPT_PYTHON to the venv python and MPT_DIR to the MPT checkout instead of MPT_BIN.',
  );
}

function render(post, options = {}, { env = process.env, stdio = 'inherit' } = {}) {
  const runner = resolveRunner(env);
  if (!runner.ok) {
    throw new Error(
      'MoneyPrinterTurbo is not installed: no `mpt` on PATH, and neither MPT_PYTHON nor MPT_BIN is set. ' +
        'Install it first (see docs/phase-5-distribution.md), then re-run.',
    );
  }
  const resolved = runner.path || runner.cmd;
  if (/\.(cmd|bat)$/i.test(resolved)) throw batchFileError(resolved);

  const { args } = buildCommand(post, options);
  const res = spawnSync(runner.cmd, runnerArgs(runner, args), {
    env: renderEnv(env),
    cwd: runner.cwd,
    stdio,
  });
  return { status: res.status, signal: res.signal, error: res.error ? res.error.message : undefined };
}

// --- CLI -------------------------------------------------------------------
// Planning is the default; only `run` (and --run) touches disk/network.

function flag(argv, name) {
  const index = argv.indexOf(`--${name}`);
  if (index === -1) return undefined;
  const next = argv[index + 1];
  return next === undefined || next.startsWith('--') ? true : next;
}

function parseOptions(argv) {
  const materials = flag(argv, 'materials');
  return {
    aspect: typeof flag(argv, 'aspect') === 'string' ? flag(argv, 'aspect') : '9:16',
    source: typeof flag(argv, 'source') === 'string' ? flag(argv, 'source') : 'pexels',
    voice: typeof flag(argv, 'voice') === 'string' ? flag(argv, 'voice') : DEFAULT_VOICE,
    language: typeof flag(argv, 'language') === 'string' ? flag(argv, 'language') : 'en-US',
    materials: typeof materials === 'string' ? materials.split(',').map((item) => item.trim()).filter(Boolean) : null,
  };
}

function main(argv) {
  const positional = argv.filter((value, index) => {
    if (value.startsWith('--')) return false;
    const previous = argv[index - 1];
    return !(previous && previous.startsWith('--'));
  });
  const command = positional[0];
  const id = positional[1];
  const runner = resolveRunner();
  const options = parseOptions(argv);

  if (command === 'probe') {
    console.log(JSON.stringify(runner, null, 2));
    if (!runner.ok) process.exitCode = 1;
    return 'probe';
  }

  if (command === 'plan' || command === 'run') {
    if (!id) throw new Error('usage: node tools/mpt.js plan|run <post-id> [--source local --materials a,b]');
    const { createStore } = require('./store');
    const store = createStore();
    try {
      const post = store.getPost(id);
      if (!post) throw new Error(`no post with id "${id}"`);

      const preview = plan(post, options);
      const shown = runner.ok
        ? [runner.cmd, ...runnerArgs(runner, preview.args)].map(shellQuote).join(' ')
        : preview.command;
      console.log(`MPT ${command.toUpperCase()}  ${post.id} (${post.status})  ~${preview.script_words} words`);
      console.log(shown);
      for (const warning of preview.warnings) console.log(`  warn  ${warning}`);

      if (command === 'plan') {
        console.log(`\nNothing rendered. Runner: ${runner.ok ? `${runner.source} -> ${runner.cmd}` : 'not found'}`);
        if (!runner.ok) process.exitCode = 1;
        return 'plan';
      }

      const result = render(post, options);
      console.log(JSON.stringify(result, null, 2));
      if (result.status !== 0) process.exitCode = 1;
      return 'run';
    } finally {
      store.close();
    }
  }

  console.log(`Phase 5 media scaffold — planning is the default; only \`run\` renders.

  probe                          show how MPT will be started (env only)
  plan <post-id>                 print the MPT command; nothing rendered
  run  <post-id>                 render the reviewed body to video
       [--aspect 9:16|16:9|1:1] [--voice NAME] [--language en-US]
       [--source pexels|local] [--materials path1,path2]

Environment: MPT_PYTHON + MPT_DIR (Windows), or MPT_BIN, or \`mpt\` on PATH.
Renders are never published here; tools/postiz.js hands the file to Postiz.`);
  process.exitCode = command ? 1 : 0;
  return 'help';
}

if (require.main === module) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = {
  DEFAULT_VOICE,
  MAX_SECONDS,
  buildCommand,
  renderEnv,
  plan,
  resolveRunner,
  runnerArgs,
  hasMpt,
  render,
};
