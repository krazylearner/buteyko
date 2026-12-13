// Phase 5 self-test: the Postiz handoff (payload, guards, idempotency, store record).
//
// No network: the HTTP layer is injected. No real upload ever happens here.
//
// Usage: node tools/test-postiz.js

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createStore } = require('./store');
const { checkPost } = require('./compliance');

const ROOT = path.join(__dirname, '..');
const FIXTURE = path.join(ROOT, 'data', 'store', 'fixtures', 'youtube-short-example.json');
const fixture = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));

const postiz = require('./postiz');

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

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'buteyko-postiz-'));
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

function post(overrides = {}) {
  const copy = clone(fixture);
  copy.media = [media()];
  return Object.assign(copy, overrides);
}

function config(overrides = {}) {
  return {
    apiBase: 'https://postiz.test/api/public/v1',
    apiKey: 'test-key',
    integrationId: 'int-youtube',
    enabled: true,
    ...overrides,
  };
}

// A post that has been checked and submitted, ready for the handoff.
function readyPost(overrides = {}) {
  const store = createStore(':memory:');
  const draft = post(overrides);
  store.createPost(draft, { actor: 'test' });
  store.recordChecks(draft.id, checkPost(draft), { actor: 'test' });
  if (draft.status === 'draft') store.transition(draft.id, 'in_review', { actor: 'test' });
  return { store, id: draft.id };
}

function fakeFetch({ upload = {}, create = {} } = {}) {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url, options });
    const isUpload = url.endsWith('/upload');
    const spec = isUpload ? upload : create;
    if (spec.throw) throw new Error(spec.throw);
    return {
      ok: spec.ok !== false,
      status: spec.status || (spec.ok === false ? 400 : 200),
      json: async () => {
        if (spec.body !== undefined) return spec.body;
        return isUpload
          ? { id: 'media-1', path: 'https://uploads.postiz.test/short.mp4', status: 'ready' }
          : [{ postId: 'post-1', integration: 'int-youtube' }];
      },
    };
  };
  return { calls, fetchImpl };
}

test('payload is a Postiz draft with YouTube settings', () => {
  const payload = postiz.buildPostPayload(post(), {
    integrationId: 'int-youtube',
    media: { id: 'media-1', path: 'https://uploads.postiz.test/short.mp4' },
    privacy: 'unlisted',
    date: '2026-12-20T09:00:00.000Z',
  });

  assert.strictEqual(payload.type, 'draft');
  assert.strictEqual(payload.date, '2026-12-20T09:00:00.000Z');
  assert.strictEqual(payload.shortLink, false);
  assert.deepStrictEqual(payload.tags, []);
  assert.strictEqual(payload.posts.length, 1);

  const item = payload.posts[0];
  assert.strictEqual(item.integration.id, 'int-youtube');
  assert.strictEqual(item.value[0].content, post().description);
  assert.deepStrictEqual(item.value[0].image, [{
    id: 'media-1',
    path: 'https://uploads.postiz.test/short.mp4',
    alt: media().alt_text,
  }]);
  assert.strictEqual(item.settings.__type, 'youtube');
  assert.strictEqual(item.settings.title, fixture.title);
  assert.strictEqual(item.settings.type, 'unlisted');
  assert.strictEqual(item.settings.selfDeclaredMadeForKids, 'no');
  assert.strictEqual(item.settings.made_with_ai, true);
  assert.deepStrictEqual(item.settings.tags, [
    { value: 'breathwork', label: 'breathwork' },
    { value: 'buteyko', label: 'buteyko' },
    { value: 'reducedbreathing', label: 'reducedbreathing' },
  ]);
});

test('draft date falls back to scheduled_at, then now', () => {
  const withDate = postiz.buildPostPayload(post({ scheduled_at: '2026-12-24T08:30:00.000Z' }), {
    integrationId: 'i',
    media: null,
    date: undefined,
  });
  assert.strictEqual(withDate.date, '2026-12-24T08:30:00.000Z');
});

test('hashtags are normalised and deduplicated', () => {
  assert.deepStrictEqual(
    postiz.normalizeTags(['#breathwork', '#Buteyko', '#breathwork', '', 'noop']),
    [
      { value: 'breathwork', label: 'breathwork' },
      { value: 'Buteyko', label: 'Buteyko' },
      { value: 'noop', label: 'noop' },
    ],
  );
});

test('config strips trailing slashes and reads the kill switch', () => {
  const config = postiz.readConfig({
    POSTIZ_API_URL: 'https://postiz.test/api/public/v1/',
    POSTIZ_API_KEY: 'k',
    POSTIZ_INTEGRATION_ID: 'i',
    BUTEYKO_PUSH_ENABLED: '1',
  });
  assert.strictEqual(config.apiBase, 'https://postiz.test/api/public/v1');
  assert.strictEqual(config.enabled, true);
  assert.deepStrictEqual(postiz.missingConfig(config), []);
});

test('preflight passes for an in-review post with a passing check', () => {
  const draft = post({ status: 'in_review' });
  const checks = postiz.preflight(draft, checkPost(draft));
  assert.ok(checks.ok, JSON.stringify(checks.errors));
});

test('preflight refuses a draft', () => {
  const draft = post({ status: 'draft' });
  const checks = postiz.preflight(draft, checkPost(draft));
  assert.ok(checks.errors.some((e) => e.code === 'not_in_review'));
});

test('preflight refuses a missing or failing check', () => {
  const draft = post({ status: 'in_review' });
  assert.ok(postiz.preflight(draft, null).errors.some((e) => e.code === 'no_check'));
  assert.ok(
    postiz.preflight(draft, { ok: false }).errors.some((e) => e.code === 'check_failed'),
  );
});

test('preflight refuses a description without the disclaimer', () => {
  const draft = post({ status: 'in_review', description: 'A Short about breathing.' });
  const checks = postiz.preflight(draft, { ok: true });
  assert.ok(checks.errors.some((e) => e.code === 'no_disclaimer'));
});

test('preflight refuses a missing video file', () => {
  const draft = post({
    status: 'in_review',
    media: [media({ url_or_path: path.join(tmp, 'gone.mp4') })],
  });
  assert.ok(postiz.preflight(draft, { ok: true }).errors.some((e) => e.code === 'missing_file'));
});

test('preflight refuses an already pushed post', () => {
  const draft = post({ status: 'in_review', postiz_post_id: 'post-1' });
  assert.ok(postiz.preflight(draft, { ok: true }).errors.some((e) => e.code === 'already_pushed'));
});

test('dry run never calls the network', () => {
  const { calls, fetchImpl } = fakeFetch();
  const draft = post({ status: 'in_review' });
  const plan = postiz.dryRun(draft, {
    checks: checkPost(draft),
    config: config(),
    fetchImpl,
  });
  assert.strictEqual(plan.dryRun, true);
  assert.strictEqual(plan.ok, true);
  assert.strictEqual(calls.length, 0);
  assert.strictEqual(plan.payload.type, 'draft');
  assert.strictEqual(plan.payload.posts[0].integration.id, 'int-youtube');
  assert.strictEqual(plan.config.hasApiKey, true);
});

test('dry run reports missing configuration without sending anything', () => {
  const { calls, fetchImpl } = fakeFetch();
  const draft = post({ status: 'in_review' });
  const plan = postiz.dryRun(draft, {
    checks: checkPost(draft),
    config: config({ apiBase: '', apiKey: '', integrationId: '' }),
    fetchImpl,
  });
  assert.strictEqual(plan.ok, false);
  assert.strictEqual(calls.length, 0);
  assert.deepStrictEqual(plan.config.missing, [
    'POSTIZ_API_URL', 'POSTIZ_API_KEY', 'POSTIZ_INTEGRATION_ID',
  ]);
});

const asyncTests = [];
const queued = (name, fn) => asyncTests.push([name, fn]);

queued('kill switch off refuses before any request', async () => {
  const { calls, fetchImpl } = fakeFetch();
  const result = await postiz.pushPost(post({ status: 'in_review' }), {
    config: config({ enabled: false }),
    checks: { ok: true },
    fetchImpl,
  });
  assert.strictEqual(result.ok, false);
  assert.strictEqual(result.stage, 'config');
  assert.strictEqual(calls.length, 0);
});

queued('missing credentials refuse before any request', async () => {
  const { calls, fetchImpl } = fakeFetch();
  const result = await postiz.pushPost(post({ status: 'in_review' }), {
    config: config({ apiKey: '' }),
    checks: { ok: true },
    fetchImpl,
  });
  assert.strictEqual(result.stage, 'config');
  assert.strictEqual(calls.length, 0);
});

queued('a failing preflight refuses before any request', async () => {
  const { calls, fetchImpl } = fakeFetch();
  const result = await postiz.pushPost(post({ status: 'draft' }), {
    config: config(),
    checks: { ok: true },
    fetchImpl,
  });
  assert.strictEqual(result.stage, 'preflight');
  assert.strictEqual(calls.length, 0);
});

queued('successful push uploads, creates a draft and records the Postiz id', async () => {
  const { store, id } = readyPost();
  const { calls, fetchImpl } = fakeFetch();
  const result = await postiz.pushPost(store.getPost(id), {
    config: config(),
    checks: store.getChecks(id),
    store,
    actor: 'test',
    fetchImpl,
  });

  assert.ok(result.ok, JSON.stringify(result));
  assert.strictEqual(calls.length, 2);
  assert.ok(calls[0].url.endsWith('/upload'));
  assert.strictEqual(calls[0].options.headers.Authorization, 'test-key');
  assert.ok(calls[0].options.body instanceof FormData);
  assert.ok(calls[1].url.endsWith('/posts'));
  assert.strictEqual(calls[1].options.headers.Authorization, 'test-key');
  const payload = JSON.parse(calls[1].options.body);
  assert.strictEqual(payload.type, 'draft');
  assert.strictEqual(payload.posts[0].value[0].image[0].id, 'media-1');

  const after = store.getPost(id);
  assert.strictEqual(after.status, 'in_review');
  assert.strictEqual(after.postiz_post_id, 'post-1');
  assert.ok(store.auditFor(id).some((row) => row.action === 'pushed'));
  store.close();
});

queued('a second push of the same post is refused', async () => {
  const { store, id } = readyPost();
  const { calls, fetchImpl } = fakeFetch();
  await postiz.pushPost(store.getPost(id), {
    config: config(), checks: store.getChecks(id), store, actor: 'test', fetchImpl,
  });
  const again = await postiz.pushPost(store.getPost(id), {
    config: config(), checks: store.getChecks(id), store, actor: 'test', fetchImpl,
  });
  assert.strictEqual(again.stage, 'idempotency');
  assert.strictEqual(calls.length, 2);
  store.close();
});

queued('an upload failure stops before create and records nothing', async () => {
  const { store, id } = readyPost();
  const { calls, fetchImpl } = fakeFetch({
    upload: { ok: false, status: 401, body: { message: 'bad key' } },
  });
  const result = await postiz.pushPost(store.getPost(id), {
    config: config(), checks: store.getChecks(id), store, actor: 'test', fetchImpl,
  });
  assert.strictEqual(result.ok, false);
  assert.strictEqual(result.stage, 'upload');
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(store.getPost(id).postiz_post_id, null);
  store.close();
});

queued('a rejected create reports it and records nothing', async () => {
  const { store, id } = readyPost();
  const { fetchImpl } = fakeFetch({
    upload: {},
    create: { ok: false, status: 400, body: { message: 'invalid settings' } },
  });
  const result = await postiz.pushPost(store.getPost(id), {
    config: config(), checks: store.getChecks(id), store, actor: 'test', fetchImpl,
  });
  assert.strictEqual(result.ok, false);
  assert.strictEqual(result.stage, 'create');
  assert.strictEqual(result.outcome, 'unconfirmed');
  assert.strictEqual(store.getPost(id).postiz_post_id, null);
  store.close();
});

queued('a thrown create is reported as unconfirmed and records nothing', async () => {
  const { store, id } = readyPost();
  const { fetchImpl } = fakeFetch({ upload: {}, create: { throw: 'socket hang up' } });
  const result = await postiz.pushPost(store.getPost(id), {
    config: config(), checks: store.getChecks(id), store, actor: 'test', fetchImpl,
  });
  assert.strictEqual(result.ok, false);
  assert.strictEqual(result.stage, 'create');
  assert.match(result.error, /socket hang up/);
  assert.strictEqual(store.getPost(id).postiz_post_id, null);
  store.close();
});

queued('probe lists integrations without printing the key', async () => {
  const seen = [];
  const fetchImpl = async (url, options) => {
    seen.push({ url, options });
    return {
      ok: true,
      status: 200,
      json: async () => ([
        { id: 'int-1', name: 'Channel', identifier: 'youtube', disabled: false, profile: 'me' },
      ]),
    };
  };
  const integrations = await postiz.probe({ config: config(), fetchImpl });
  assert.ok(seen[0].url.endsWith('/integrations'));
  assert.strictEqual(seen[0].options.headers.Authorization, 'test-key');
  assert.deepStrictEqual(integrations, [
    { id: 'int-1', name: 'Channel', identifier: 'youtube', disabled: false, profile: 'me' },
  ]);
  assert.ok(!JSON.stringify(integrations).includes('test-key'));
});

test('store.recordPush refuses a post without a passing check', () => {
  const store = createStore(':memory:');
  store.createPost(post(), { actor: 'test' });
  store.transition(fixture.id, 'in_review', { actor: 'test' });
  assert.throws(
    () => store.recordPush(fixture.id, { postizPostId: 'post-1' }, { actor: 'test' }),
    /compliance check/,
  );
  store.close();
});

test('store.recordPush refuses a draft before it is in review', () => {
  const store = createStore(':memory:');
  store.createPost(post(), { actor: 'test' });
  store.recordChecks(fixture.id, checkPost(post()), { actor: 'test' });
  assert.throws(
    () => store.recordPush(fixture.id, { postizPostId: 'post-1' }, { actor: 'test' }),
    /only an in-review post/,
  );
  store.close();
});

(async () => {
  for (const [name, fn] of asyncTests) await testAsync(name, fn);

  fs.rmSync(tmp, { recursive: true, force: true });

  console.log(`\n${passed}/${passed + failed} tests passed`);
  if (failed > 0) process.exitCode = 1;
})();
