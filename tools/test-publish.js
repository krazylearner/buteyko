// Phase 5 scaffold self-test: publish preflight, gating, idempotency, store recording,
// and the MoneyPrinterTurbo command builder.
//
// No network: the HTTP layer is injected. No real upload ever happens here.
//
// Usage: node tools/test-publish.js

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createStore } = require('./store');
const { checkPost } = require('./compliance');
const { createHash } = require('crypto');

const ROOT = path.join(__dirname, '..');
const FIXTURE = path.join(ROOT, 'data', 'store', 'fixtures', 'youtube-short-example.json');
const fixture = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));

const publish = require('./publish');
const mpt = require('./mpt');

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`ok   ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL ${name}\n     ${error.message}`);
  }
}

async function testAsync(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`ok   ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL ${name}\n     ${error.message}`);
  }
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'buteyko-publish-'));
const fakeVideo = path.join(tmp, 'short.mp4');
fs.writeFileSync(fakeVideo, Buffer.from('not-a-real-mp4-but-a-real-file'));

function media(overrides = {}) {
  return {
    type: 'video',
    url_or_path: fakeVideo,
    duration_seconds: 50,
    aspect_ratio: '9:16',
    alt_text: 'Vertical video: a pale blue dot drifts against a dark background.',
    caption: 'Caption text.',
    ...overrides,
  };
}

function draft(overrides = {}) {
  const post = clone(fixture);
  post.media = [media()];
  return Object.assign(post, overrides);
}

function scheduledStore() {
  const store = createStore(':memory:');
  const post = draft();
  store.createPost(post, { actor: 'test' });
  store.recordChecks(post.id, checkPost(post), { actor: 'test' });
  store.transition(post.id, 'in_review', { actor: 'test' });
  store.transition(post.id, 'approved', { actor: 'test' });
  store.transition(post.id, 'scheduled', { actor: 'test', scheduledAt: '2026-12-20T09:00' });
  return { store, id: post.id };
}

function calls() {
  const log = [];
  const fetchImpl = async (url, options = {}) => {
    log.push({ url, options });
    return {
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        results: { youtube: { success: true, url: 'https://youtu.be/abc123' } },
      }),
    };
  };
  return { log, fetchImpl };
}

function config(overrides = {}) {
  return {
    apiBase: 'https://api.test',
    apiKey: 'test-key',
    username: 'test-user',
    enabled: true,
    ...overrides,
  };
}

test('request id is deterministic and hex', () => {
  const a = publish.requestIdFor('youtube:co2:2026-12-12:v1');
  const b = publish.requestIdFor('youtube:co2:2026-12-12:v1');
  assert.strictEqual(a, b);
  assert.match(a, /^[0-9a-f]{32}$/);
  assert.notStrictEqual(a, publish.requestIdFor('youtube:other:2026-12-12:v1'));
});

test('request id equals sha256 prefix of the idempotency key', () => {
  const expected = createHash('sha256').update('abc').digest('hex').slice(0, 32);
  assert.strictEqual(publish.requestIdFor('abc'), expected);
});

test('preflight passes for an approved, scheduled post', () => {
  const checks = publish.preflight(draft({ status: 'scheduled', approved_by: 'Owner' }));
  assert.ok(checks.ok, JSON.stringify(checks.errors));
});

test('preflight rejects a draft', () => {
  const checks = publish.preflight(draft({ status: 'draft' }));
  assert.ok(checks.errors.some((e) => e.code === 'not_scheduled'));
});

test('preflight rejects a missing video file', () => {
  const checks = publish.preflight(
    draft({ status: 'scheduled', approved_by: 'Owner', media: [media({ url_or_path: path.join(tmp, 'gone.mp4') })] }),
  );
  assert.ok(checks.errors.some((e) => e.code === 'missing_file'));
});

test('preflight rejects a video longer than 180 s', () => {
  const checks = publish.preflight(
    draft({ status: 'scheduled', approved_by: 'Owner', media: [media({ duration_seconds: 181 })] }),
  );
  assert.ok(checks.errors.some((e) => e.code === 'too_long'));
});

test('preflight rejects an unknown duration', () => {
  const checks = publish.preflight(
    draft({ status: 'scheduled', approved_by: 'Owner', media: [media({ duration_seconds: null })] }),
  );
  assert.ok(checks.errors.some((e) => e.code === 'duration_unknown'));
});

test('preflight rejects a landscape aspect ratio', () => {
  const checks = publish.preflight(
    draft({ status: 'scheduled', approved_by: 'Owner', media: [media({ aspect_ratio: '16:9' })] }),
  );
  assert.ok(checks.errors.some((e) => e.code === 'aspect'));
});

test('preflight rejects a description without the disclaimer', () => {
  const post = draft({ status: 'scheduled', approved_by: 'Owner' });
  post.description = 'A Short about breathing.';
  const checks = publish.preflight(post);
  assert.ok(checks.errors.some((e) => e.code === 'no_disclaimer'));
});

test('preflight rejects an unapproved post', () => {
  const checks = publish.preflight(draft({ status: 'scheduled', approved_by: null }));
  assert.ok(checks.errors.some((e) => e.code === 'not_approved'));
});

test('dry run never calls the network', () => {
  const { log, fetchImpl } = calls();
  const post = draft({ status: 'scheduled', approved_by: 'Owner' });
  const plan = publish.dryRun(post, { config: config(), fetchImpl });
  assert.strictEqual(plan.dryRun, true);
  assert.strictEqual(log.length, 0);
  assert.strictEqual(plan.fields.platform, 'youtube');
});

test('kill switch off refuses before any request', async () => {
  const { log, fetchImpl } = calls();
  const post = draft({ status: 'scheduled', approved_by: 'Owner' });
  const result = await publish.publishPost(post, {
    config: config({ enabled: false }),
    fetchImpl,
  });
  assert.strictEqual(result.ok, false);
  assert.strictEqual(result.stage, 'config');
  assert.strictEqual(log.length, 0);
});

test('missing credentials refuse before any request', async () => {
  const { log, fetchImpl } = calls();
  const post = draft({ status: 'scheduled', approved_by: 'Owner' });
  const result = await publish.publishPost(post, { config: config({ apiKey: '' }), fetchImpl });
  assert.strictEqual(result.stage, 'config');
  assert.strictEqual(log.length, 0);
});

test('preflight failure refuses before any request', async () => {
  const { log, fetchImpl } = calls();
  const result = await publish.publishPost(draft({ status: 'draft' }), { config: config(), fetchImpl });
  assert.strictEqual(result.stage, 'preflight');
  assert.strictEqual(log.length, 0);
});

const asyncTests = [];
const queued = (name, fn) => asyncTests.push([name, fn]);

queued('successful publish records post_id and published_url', async () => {
  const { store, id } = scheduledStore();
  const { log, fetchImpl } = calls();
  const post = store.getPost(id);
  const result = await publish.publishPost(post, { config: config(), fetchImpl, store, actor: 'test' });
  assert.ok(result.ok, JSON.stringify(result));
  assert.strictEqual(log.length, 1);
  assert.strictEqual(log[0].url, 'https://api.test/api/upload');
  assert.strictEqual(log[0].options.headers.Authorization, 'Apikey test-key');
  assert.ok(log[0].options.body instanceof FormData);
  assert.strictEqual(log[0].options.body.get('platform[]'), 'youtube');
  assert.strictEqual(log[0].options.body.get('containsSyntheticMedia'), 'true');

  const after = store.getPost(id);
  assert.strictEqual(after.status, 'published');
  assert.strictEqual(after.post_id, publish.requestIdFor(post.idempotency_key));
  assert.strictEqual(after.published_url, 'https://youtu.be/abc123');
  const audit = store.auditFor(id);
  assert.ok(audit.some((row) => row.action === 'published'));
  store.close();
});

queued('a refused upload marks the post failed and stays auditable', async () => {
  const { store, id } = scheduledStore();
  const fetchImpl = async () => ({
    ok: false,
    status: 401,
    json: async () => ({ success: false, error: 'bad key' }),
  });
  const result = await publish.publishPost(store.getPost(id), {
    config: config(),
    fetchImpl,
    store,
    actor: 'test',
  });
  assert.strictEqual(result.ok, false);
  const after = store.getPost(id);
  assert.strictEqual(after.status, 'failed');
  const audit = store.auditFor(id);
  assert.ok(audit.some((row) => row.action === 'publish-failed'));
  store.close();
});

queued('a second publish of the same post is refused', async () => {
  const { store, id } = scheduledStore();
  const { log, fetchImpl } = calls();
  await publish.publishPost(store.getPost(id), { config: config(), fetchImpl, store, actor: 'test' });
  const again = await publish.publishPost(store.getPost(id), {
    config: config(),
    fetchImpl,
    store,
    actor: 'test',
  });
  assert.strictEqual(again.stage, 'idempotency');
  assert.strictEqual(log.length, 1);
  store.close();
});

test('recordPublish refuses a post that was never scheduled', () => {
  const store = createStore(':memory:');
  const post = draft({ status: 'draft' });
  store.createPost(post, { actor: 'test' });
  assert.throws(() => store.recordPublish(post.id, { ok: true }, { actor: 'test' }), /only scheduled posts publish/);
  store.close();
});

test('MPT command uses our approved script verbatim', () => {
  const post = draft({ status: 'scheduled', approved_by: 'Owner' });
  const { cmd, args } = mpt.buildCommand(post);
  assert.strictEqual(cmd, 'mpt');
  const scriptIndex = args.indexOf('--video-script');
  assert.ok(scriptIndex > -1);
  assert.strictEqual(args[scriptIndex + 1], post.body);
  assert.ok(args.includes('9:16'));
  assert.ok(args.some((value) => value.startsWith('--video-terms')));
  assert.ok(!args.some((value) => /upload|publish/i.test(value)));
});

test('MPT command refuses an empty script', () => {
  assert.throws(() => mpt.buildCommand(draft({ body: '   ' })), /no script to render/);
});

test('MPT render environment strips publishing credentials', () => {
  const env = mpt.renderEnv({ PATH: 'x', UPLOAD_POST_API_KEY: 'secret', upload_post_enabled: 'true' });
  assert.strictEqual(env.PATH, 'x');
  assert.ok(!Object.keys(env).some((key) => /upload_post/i.test(key)));
});

test('MPT plan reports word count and no auto-publish', () => {
  const post = draft({ status: 'scheduled', approved_by: 'Owner' });
  const plan = mpt.plan(post);
  assert.strictEqual(plan.autoPublish, false);
  assert.strictEqual(plan.script_words, post.body.trim().split(/\s+/).length);
});

test('MPT runner prefers MPT_PYTHON and finds cli.py inside MPT_DIR', () => {
  const runner = mpt.resolveRunner({
    MPT_PYTHON: 'C:/py/python.exe',
    MPT_DIR: 'C:/mpt/MoneyPrinterTurbo',
  });
  assert.strictEqual(runner.ok, true);
  assert.strictEqual(runner.source, 'MPT_PYTHON');
  assert.strictEqual(runner.cmd, 'C:/py/python.exe');
  assert.strictEqual(runner.prefixArgs.length, 1);
  assert.ok(/cli\.py$/.test(runner.prefixArgs[0]));
  assert.strictEqual(runner.cwd, 'C:/mpt/MoneyPrinterTurbo');
});

test('MPT runner honours an explicit MPT_CLI over MPT_DIR', () => {
  const runner = mpt.resolveRunner({
    MPT_PYTHON: 'C:/py/python.exe',
    MPT_DIR: 'C:/mpt',
    MPT_CLI: 'C:/elsewhere/cli.py',
  });
  assert.deepStrictEqual(runner.prefixArgs, ['C:/elsewhere/cli.py']);
});

test('MPT runner drops the `cli` subcommand when running cli.py directly', () => {
  const post = draft({ status: 'scheduled', approved_by: 'Owner' });
  const { args } = mpt.buildCommand(post);
  const script = mpt.resolveRunner({ MPT_PYTHON: 'C:/py/python.exe', MPT_DIR: 'C:/mpt' });
  const command = mpt.resolveRunner({ MPT_BIN: 'C:/bin/mpt.exe' });

  assert.strictEqual(args[0], 'cli');
  assert.deepStrictEqual(mpt.runnerArgs(script, args)[0], 'C:/mpt/cli.py'.replace(/\//g, path.sep));
  assert.ok(!mpt.runnerArgs(script, args).includes('cli'));
  assert.strictEqual(mpt.runnerArgs(command, args)[0], 'cli');
});

test('MPT render refuses to spawn a .cmd wrapper (EINVAL on Windows)', () => {
  const post = draft({ status: 'scheduled', approved_by: 'Owner' });
  assert.throws(
    () => mpt.render(post, {}, { env: { MPT_BIN: 'C:/bin/mpt.cmd' }, stdio: 'ignore' }),
    /cannot spawn \.cmd/,
  );
});

(async () => {
  for (const [name, fn] of asyncTests) await testAsync(name, fn);

  fs.rmSync(tmp, { recursive: true, force: true });

  console.log(`\n${passed}/${passed + failed} tests passed`);
  if (failed > 0) process.exitCode = 1;
})();
