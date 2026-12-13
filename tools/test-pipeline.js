// Phase 4 scaffold self-test.
//
// Exercises the post store, status machine, audit log and compliance checks against
// an in-memory database and the real chunk corpus. No network, no model calls, and it
// never touches data/store/posts.db.
//
// Usage: node tools/test-pipeline.js

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const { createStore } = require('./store');
const { checkPost } = require('./compliance');

const ROOT = path.join(__dirname, '..');
const FIXTURE = path.join(ROOT, 'data', 'store', 'fixtures', 'youtube-short-example.json');
const fixture = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));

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

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function tampered(mutate) {
  const copy = clone(fixture);
  mutate(copy);
  return checkPost(copy);
}

function hasError(checks, code) {
  return checks.errors.some((error) => error.code === code);
}

test('example draft passes all compliance checks', () => {
  const checks = checkPost(fixture);
  assert.ok(checks.ok, JSON.stringify(checks.errors, null, 2));
  assert.strictEqual(checks.info.source_ref_count, 3);
});

test('unknown chunk_id is rejected', () => {
  const checks = tampered((post) => {
    post.source_refs[0].chunk_id = 'MADE-UP-p1-c1';
  });
  assert.ok(hasError(checks, 'unknown_chunk'), JSON.stringify(checks.errors));
});

test('source_ref that does not match the chunk page is rejected', () => {
  const checks = tampered((post) => {
    post.source_refs[0].url_or_path = post.source_refs[0].url_or_path.replace(/#page=\d+/, '#page=99');
  });
  assert.ok(hasError(checks, 'ref_mismatch'), JSON.stringify(checks.errors));
});

test('missing disclaimer in body is rejected', () => {
  const checks = tampered((post) => {
    post.body = post.body.replace('For education only — not medical advice.', '');
  });
  assert.ok(hasError(checks, 'missing_disclaimer'), JSON.stringify(checks.errors));
});

test('inline body reference missing from source_refs is rejected', () => {
  const checks = tampered((post) => {
    post.body += '\nSee data/raw/Nose-clearing-exercises.pdf#page=2';
  });
  assert.ok(hasError(checks, 'undeclared_ref'), JSON.stringify(checks.errors));
});

test('missing media alt text is rejected', () => {
  const checks = tampered((post) => {
    post.media[0].alt_text = '';
  });
  assert.ok(hasError(checks, 'missing_alt_text'), JSON.stringify(checks.errors));
});

test('unknown top-level keys are rejected', () => {
  const checks = tampered((post) => {
    post.extra_field = 'not in schema';
  });
  assert.ok(hasError(checks, 'unknown_keys'), JSON.stringify(checks.errors));
});

test('removed local approval/publish fields are rejected', () => {
  const checks = tampered((post) => {
    post.approved_by = 'someone';
  });
  assert.ok(hasError(checks, 'unknown_keys'), JSON.stringify(checks.errors));
});

test('API-key-looking text is rejected', () => {
  const checks = tampered((post) => {
    post.body += `\nkey sk-${'a'.repeat(24)}`;
  });
  assert.ok(hasError(checks, 'openai_key'), JSON.stringify(checks.errors));
});

test('medication-stop advice is rejected', () => {
  const checks = tampered((post) => {
    post.body += '\nStop taking your inhaler.';
  });
  assert.ok(hasError(checks, 'stop_medication'), JSON.stringify(checks.errors));
});

test('ingest mode rejects a non-draft or a pushed post', () => {
  const ingestChecks = checkPost(clone(fixture), { requireDraft: true });
  assert.ok(ingestChecks.ok, JSON.stringify(ingestChecks.errors));

  const bad = clone(fixture);
  bad.status = 'in_review';
  const notDraft = checkPost(bad, { requireDraft: true });
  assert.ok(hasError(notDraft, 'not_a_draft'));

  const pushed = clone(fixture);
  pushed.postiz_post_id = 'post-1';
  assert.ok(hasError(checkPost(pushed, { requireDraft: true }), 'already_pushed'));
});

test('missing title or description is rejected for YouTube', () => {
  const noTitle = tampered((post) => {
    post.title = null;
  });
  assert.ok(hasError(noTitle, 'missing_title'), JSON.stringify(noTitle.errors));

  const noDescription = tampered((post) => {
    post.description = null;
  });
  assert.ok(hasError(noDescription, 'missing_description'), JSON.stringify(noDescription.errors));
});

test('title over the verified 100-character limit is rejected', () => {
  const tooLong = tampered((post) => {
    post.title = 'a'.repeat(101);
  });
  assert.ok(hasError(tooLong, 'title_too_long'), JSON.stringify(tooLong.errors));

  const atLimit = tampered((post) => {
    post.title = 'a'.repeat(100);
  });
  assert.ok(!hasError(atLimit, 'title_too_long'));
});

test('description over the verified 5,000-character limit is rejected', () => {
  const checks = tampered((post) => {
    post.description = 'a'.repeat(5001);
  });
  assert.ok(hasError(checks, 'description_too_long'), JSON.stringify(checks.errors));
});

test('more than 60 hashtags is rejected', () => {
  const checks = tampered((post) => {
    post.hashtags = Array.from({ length: 61 }, (_, index) => `#tag${index}`);
    post.description += '\n' + post.hashtags.join(' ');
  });
  assert.ok(hasError(checks, 'too_many_hashtags'), JSON.stringify(checks.errors));
});

test('malformed hashtags are rejected', () => {
  const checks = tampered((post) => {
    post.hashtags = ['breathwork', '#two words'];
  });
  assert.ok(hasError(checks, 'hashtag_format'), JSON.stringify(checks.errors));
  assert.ok(hasError(checks, 'hashtag_space'), JSON.stringify(checks.errors));
});

test('a video over 180 seconds is rejected', () => {
  const tooLong = tampered((post) => {
    post.media[0].duration_seconds = 181;
  });
  assert.ok(hasError(tooLong, 'video_too_long'), JSON.stringify(tooLong.errors));

  const atLimit = tampered((post) => {
    post.media[0].duration_seconds = 180;
  });
  assert.ok(!hasError(atLimit, 'video_too_long'));
});

test('a horizontal video is rejected as a Short', () => {
  const checks = tampered((post) => {
    post.media[0].aspect_ratio = '16:9';
  });
  assert.ok(hasError(checks, 'not_vertical'), JSON.stringify(checks.errors));
});

test('disallowed title characters are rejected', () => {
  const checks = tampered((post) => {
    post.title = 'A < B';
  });
  assert.ok(hasError(checks, 'invalid_title_character'), JSON.stringify(checks.errors));
});

test('the verified platform-limit date is reported', () => {
  const checks = checkPost(fixture);
  assert.strictEqual(checks.info.platform_limits.verified_at, '2026-12-07');
  assert.strictEqual(checks.info.platform_limits.limits.hashtags_max, 60);
});

test('the spoken script is not treated as a YouTube character limit', () => {
  const checks = tampered((post) => {
    post.body = `${post.body} ${'x'.repeat(3000)}`;
  });
  assert.ok(checks.ok, JSON.stringify(checks.errors));
});

test('store creates a draft and replays idempotently', () => {
  const store = createStore(':memory:');
  const first = store.createPost(fixture, { actor: 'test' });
  assert.strictEqual(first.created, true);
  assert.strictEqual(first.post.status, 'draft');
  assert.strictEqual(first.post.postiz_post_id, null);

  const replay = store.createPost(fixture, { actor: 'test' });
  assert.strictEqual(replay.created, false);
  assert.strictEqual(replay.post.id, fixture.id);
  assert.strictEqual(store.listPosts().length, 1);
  assert.strictEqual(store.getChecks(fixture.id), null);
  store.close();
});

test('a reused id with a new idempotency key is rejected', () => {
  const store = createStore(':memory:');
  store.createPost(fixture, { actor: 'test' });
  const copy = clone(fixture);
  copy.idempotency_key = 'youtube:other-topic:2026-12-07:v1';
  assert.throws(() => store.createPost(copy, { actor: 'test' }), /different idempotency_key/);
  store.close();
});

test('submit and send-back move only between draft and in_review', () => {
  const store = createStore(':memory:');
  store.createPost(fixture, { actor: 'test' });
  const submitted = store.transition(fixture.id, 'in_review', { actor: 'owner' });
  assert.strictEqual(submitted.status, 'in_review');
  const reopened = store.transition(fixture.id, 'draft', { actor: 'owner' });
  assert.strictEqual(reopened.status, 'draft');
  store.close();
});

test('legacy local statuses are gone', () => {
  const store = createStore(':memory:');
  store.createPost(fixture, { actor: 'test' });
  for (const legacy of ['approved', 'scheduled', 'published', 'failed']) {
    assert.throws(
      () => store.transition(fixture.id, legacy, { actor: 'owner' }),
      /unknown status/,
    );
  }
  assert.throws(
    () => store.transition(fixture.id, 'in_review', { actor: '   ' }),
    /actor/,
  );
  store.close();
});

test('push is blocked until a passing check is recorded', () => {
  const store = createStore(':memory:');
  store.createPost(fixture, { actor: 'test' });
  store.transition(fixture.id, 'in_review', { actor: 'owner' });

  assert.throws(
    () => store.recordPush(fixture.id, { postizPostId: 'post-1' }, { actor: 'owner' }),
    /compliance check/,
  );

  store.recordChecks(fixture.id, checkPost(fixture), { actor: 'compliance' });
  const pushed = store.recordPush(
    fixture.id,
    { postizPostId: 'post-1' },
    { actor: 'owner' },
  );
  assert.strictEqual(pushed.status, 'in_review');
  assert.strictEqual(pushed.postiz_post_id, 'post-1');
  store.close();
});

test('a failing check blocks the push, and a pushed post cannot be pushed twice', () => {
  const store = createStore(':memory:');
  store.createPost(fixture, { actor: 'test' });
  store.transition(fixture.id, 'in_review', { actor: 'owner' });
  store.recordChecks(fixture.id, checkPost(tampered((post) => {
    post.media[0].alt_text = '';
  })), { actor: 'compliance' });

  assert.throws(
    () => store.recordPush(fixture.id, { postizPostId: 'post-1' }, { actor: 'owner' }),
    /compliance check/,
  );

  store.recordChecks(fixture.id, checkPost(fixture), { actor: 'compliance' });
  store.recordPush(fixture.id, { postizPostId: 'post-1' }, { actor: 'owner' });
  assert.throws(
    () => store.recordPush(fixture.id, { postizPostId: 'post-2' }, { actor: 'owner' }),
    /already pushed/,
  );
  store.close();
});

test('editing clears the check result and requires a re-check before the push', () => {
  const store = createStore(':memory:');
  store.createPost(fixture, { actor: 'test' });
  store.recordChecks(fixture.id, checkPost(fixture), { actor: 'compliance' });
  store.transition(fixture.id, 'in_review', { actor: 'owner' });

  store.updatePost(
    fixture.id,
    { body: fixture.body.replace('Try one quiet breath with me.', 'Try one calm breath with me.') },
    { actor: 'owner' },
  );
  assert.strictEqual(store.getChecks(fixture.id), null);
  assert.throws(
    () => store.recordPush(fixture.id, { postizPostId: 'post-1' }, { actor: 'owner' }),
    /compliance check/,
  );
  store.close();
});

test('editing after the Postiz handoff is refused', () => {
  const store = createStore(':memory:');
  store.createPost(fixture, { actor: 'test' });
  store.transition(fixture.id, 'in_review', { actor: 'owner' });
  store.recordChecks(fixture.id, checkPost(fixture), { actor: 'compliance' });
  store.recordPush(fixture.id, { postizPostId: 'post-1' }, { actor: 'owner' });

  assert.throws(
    () => store.updatePost(fixture.id, { body: 'changed' }, { actor: 'owner' }),
    /edit it in Postiz/,
  );
  store.close();
});

test('status is not editable through updatePost', () => {
  const store = createStore(':memory:');
  store.createPost(fixture, { actor: 'test' });
  assert.throws(
    () => store.updatePost(fixture.id, { status: 'in_review' }, { actor: 'owner' }),
    /not editable/,
  );
  store.close();
});

test('every change is audited with an actor', () => {
  const store = createStore(':memory:');
  store.createPost(fixture, { actor: 'tester' });
  store.transition(fixture.id, 'in_review', { actor: 'owner' });
  store.recordChecks(fixture.id, checkPost(fixture), { actor: 'compliance' });
  store.recordPush(fixture.id, { postizPostId: 'post-1' }, { actor: 'owner' });

  const rows = store.auditFor(fixture.id);
  assert.strictEqual(rows[0].action, 'created');
  assert.ok(rows.length >= 4, `expected >= 4 audit rows, got ${rows.length}`);
  assert.ok(rows.every((row) => typeof row.actor === 'string' && row.actor.length > 0));
  assert.ok(rows.some((row) => row.action === 'pushed'));
  store.close();
});

test('a database with legacy approval/publish columns is migrated in place', () => {
  const suffix = `${process.pid}-${Date.now()}`;
  const file = path.join(os.tmpdir(), `buteyko-migration-${suffix}.db`);
  const cleanup = () => {
    for (const name of [file, `${file}-wal`, `${file}-shm`]) {
      if (fs.existsSync(name)) fs.unlinkSync(name);
    }
  };
  cleanup();

  // The pre-Postiz scaffold schema, with title/description present.
  const old = new DatabaseSync(file);
  old.exec(`
    CREATE TABLE posts (
      id TEXT PRIMARY KEY, idempotency_key TEXT NOT NULL UNIQUE, platform TEXT NOT NULL,
      account_id TEXT, title TEXT, description TEXT, body TEXT NOT NULL,
      thread_parts TEXT NOT NULL DEFAULT '[]', media TEXT NOT NULL DEFAULT '[]',
      hashtags TEXT NOT NULL DEFAULT '[]', cta TEXT, link TEXT,
      source_refs TEXT NOT NULL DEFAULT '[]', ai_disclosure INTEGER NOT NULL DEFAULT 1,
      disclosure_text TEXT, scheduled_at TEXT, status TEXT NOT NULL,
      approved_by TEXT, post_id TEXT, published_url TEXT,
      metrics TEXT NOT NULL DEFAULT '{}', checks TEXT,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    CREATE TABLE audit_log (
      seq INTEGER PRIMARY KEY AUTOINCREMENT, post_id TEXT NOT NULL, action TEXT NOT NULL,
      from_status TEXT, to_status TEXT, actor TEXT NOT NULL, note TEXT, created_at TEXT NOT NULL
    );
    INSERT INTO posts (id, idempotency_key, platform, body, status, approved_by, created_at, updated_at)
      VALUES ('short-legacy', 'youtube:legacy:2026-12-07:v1', 'youtube', 'body', 'approved', 'owner',
              '2026-12-07T00:00:00Z', '2026-12-07T00:00:00Z');
  `);
  old.close();

  const store = createStore(file);
  const columns = new Set(
    store.db.prepare('PRAGMA table_info(posts)').all().map((row) => row.name),
  );
  for (const legacy of ['approved_by', 'post_id', 'published_url', 'metrics']) {
    assert.ok(!columns.has(legacy), `legacy column ${legacy} should be gone`);
  }
  assert.ok(columns.has('postiz_post_id'));
  assert.strictEqual(store.db.prepare('PRAGMA user_version').get().user_version, 2);

  const migrated = store.getPost('short-legacy');
  assert.strictEqual(migrated.status, 'in_review');
  assert.strictEqual(migrated.postiz_post_id, null);
  store.close();
  cleanup();
});

test('a database created before title/description existed is migrated in place', () => {
  const suffix = `${process.pid}-${Date.now()}`;
  const file = path.join(os.tmpdir(), `buteyko-migration-old-${suffix}.db`);
  const cleanup = () => {
    for (const name of [file, `${file}-wal`, `${file}-shm`]) {
      if (fs.existsSync(name)) fs.unlinkSync(name);
    }
  };
  cleanup();

  const old = new DatabaseSync(file);
  old.exec(`
    CREATE TABLE posts (
      id TEXT PRIMARY KEY, idempotency_key TEXT NOT NULL UNIQUE, platform TEXT NOT NULL,
      account_id TEXT, body TEXT NOT NULL, thread_parts TEXT NOT NULL DEFAULT '[]',
      media TEXT NOT NULL DEFAULT '[]', hashtags TEXT NOT NULL DEFAULT '[]',
      cta TEXT, link TEXT, source_refs TEXT NOT NULL DEFAULT '[]',
      ai_disclosure INTEGER NOT NULL DEFAULT 1, disclosure_text TEXT, scheduled_at TEXT,
      status TEXT NOT NULL, approved_by TEXT, post_id TEXT, published_url TEXT,
      metrics TEXT NOT NULL DEFAULT '{}', checks TEXT,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    CREATE TABLE audit_log (
      seq INTEGER PRIMARY KEY AUTOINCREMENT, post_id TEXT NOT NULL, action TEXT NOT NULL,
      from_status TEXT, to_status TEXT, actor TEXT NOT NULL, note TEXT, created_at TEXT NOT NULL
    );
  `);
  old.close();

  const store = createStore(file);
  const migrated = {
    ...fixture,
    id: `short-20261207-migrated-${suffix}`,
    idempotency_key: `youtube:migration:2026-12-07:${suffix}`,
  };
  store.createPost(migrated, { actor: 'test' });

  const roundTrip = store.getPost(migrated.id);
  assert.strictEqual(roundTrip.title, fixture.title);
  assert.strictEqual(roundTrip.description, fixture.description);
  store.close();
  cleanup();
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exitCode = 1;
