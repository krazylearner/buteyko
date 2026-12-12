// Phase 5 media scaffold: render a Short with MoneyPrinterTurbo (MIT).
//
// MPT is an external Python app, not vendored here. This module only builds the
// render command from an approved post object and can run it when MPT is installed.
//
// Verified from the upstream repo on 2026-12-12 (README + cli.py):
//   - `--video-script` supplies a complete script and skips LLM script generation.
//   - `--video-aspect` accepts 9:16 / 16:9 / 1:1; output is 1080x1920 for 9:16.
//   - `--video-source` defaults to pexels; `local` uses our own files.
//   - Voice ids come from docs/voice-list.txt (e.g. en-US-AriaNeural).
//   - Publishing is a separate toggle inside MPT; we keep it off and publish
//     through tools/publish.js so the approval gate stays in front of it.
//
// NOT verified: an actual render on this machine (MPT is not installed yet).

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

// Environment for a render: MPT must not cross-post on its own.
function renderEnv(env = process.env) {
  const clean = { ...env };
  for (const key of Object.keys(clean)) {
    if (/UPLOAD_POST|UPLOADPOST/i.test(key)) delete clean[key];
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

function hasMpt(env = process.env) {
  if (env.MPT_BIN) return { ok: true, bin: env.MPT_BIN, source: 'MPT_BIN' };
  const probe = process.platform === 'win32' ? 'where' : 'which';
  const res = spawnSync(probe, ['mpt'], { encoding: 'utf8' });
  if (res.status === 0 && res.stdout.trim()) {
    return { ok: true, bin: 'mpt', source: probe, path: res.stdout.trim().split(/\r?\n/)[0] };
  }
  return { ok: false };
}

function render(post, options = {}, { env = process.env, stdio = 'inherit' } = {}) {
  const probe = hasMpt(env);
  if (!probe.ok) {
    throw new Error(
      'MoneyPrinterTurbo is not installed: no `mpt` on PATH and MPT_BIN is unset. ' +
        'Install it first (see docs/phase-5-distribution.md), then re-run.',
    );
  }
  const { cmd, args } = buildCommand(post, options);
  const res = spawnSync(probe.bin, args, { env: renderEnv(env), stdio });
  return { status: res.status, signal: res.signal };
}

module.exports = {
  DEFAULT_VOICE,
  MAX_SECONDS,
  buildCommand,
  renderEnv,
  plan,
  hasMpt,
  render,
};
