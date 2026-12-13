// Phase 4: post-object store with a status machine and an audit log.
//
// Uses Node's built-in `node:sqlite` (Node >= 22.5) so there are no npm dependencies
// and no network calls. The SQLite binding is still flagged experimental on Node 22;
// its one-off ExperimentalWarning is silenced so CLI output stays readable. Set
// BUTEYKO_KEEP_WARNINGS=1 if you want to see it.
//
// SCOPE: this stores and guards drafts up to `in_review`. It does NOT approve,
// schedule, publish, call a model, or touch any platform API. Approval and
// scheduling happen inside Postiz; tools/postiz.js hands an `in_review` post over.
//
// Layout:
//   posts      one row per post object, JSON columns for arrays/objects
//   audit_log  every create/edit/check/status change, with actor + timestamp
//
// Schema version 2 (2026-12-13) drops the local approval/scheduling/publishing
// columns (`approved_by`, `post_id`, `published_url`, `metrics`) and adds
// `postiz_post_id`. Older databases are rebuilt in place; legacy statuses map to
// `in_review` because nothing was ever published.

if (!process.env.BUTEYKO_KEEP_WARNINGS) process.removeAllListeners('warning');

const fs = require('fs');
const path = require('path');
const {
  STATUSES,
  TRANSITIONS,
  POST_FIELDS,
  EDITABLE_FIELDS,
  normalizePost,
} = require('./post-schema');

const ROOT = path.join(__dirname, '..');
const DEFAULT_DB = path.join(ROOT, 'data', 'store', 'posts.db');
const SCHEMA_VERSION = 2;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY,
  idempotency_key TEXT NOT NULL UNIQUE,
  platform TEXT NOT NULL,
  account_id TEXT,
  title TEXT,
  description TEXT,
  body TEXT NOT NULL,
  thread_parts TEXT NOT NULL DEFAULT '[]',
  media TEXT NOT NULL DEFAULT '[]',
  hashtags TEXT NOT NULL DEFAULT '[]',
  cta TEXT,
  link TEXT,
  source_refs TEXT NOT NULL DEFAULT '[]',
  ai_disclosure INTEGER NOT NULL DEFAULT 1,
  disclosure_text TEXT,
  scheduled_at TEXT,
  status TEXT NOT NULL CHECK (status IN ('draft','in_review')),
  postiz_post_id TEXT,
  checks TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_posts_status ON posts(status);
CREATE INDEX IF NOT EXISTS idx_posts_platform ON posts(platform);

CREATE TABLE IF NOT EXISTS audit_log (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id TEXT NOT NULL REFERENCES posts(id),
  action TEXT NOT NULL,
  from_status TEXT,
  to_status TEXT,
  actor TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_post ON audit_log(post_id, seq);
`;

const POST_COLUMNS = [
  'id', 'idempotency_key', 'platform', 'account_id', 'title', 'description', 'body',
  'thread_parts', 'media', 'hashtags', 'cta', 'link', 'source_refs', 'ai_disclosure',
  'disclosure_text', 'scheduled_at', 'status', 'postiz_post_id', 'checks',
  'created_at', 'updated_at',
];

class StoreError extends Error {
  constructor(message) {
    super(message);
    this.name = 'StoreError';
  }
}

function nowIso() {
  return new Date().toISOString();
}

function toJson(value) {
  return JSON.stringify(value === undefined ? null : value);
}

function fromJson(value, fallback) {
  if (value === null || value === undefined) return fallback;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function rowToPost(row) {
  if (!row) return null;
  return {
    id: row.id,
    idempotency_key: row.idempotency_key,
    platform: row.platform,
    account_id: row.account_id,
    title: row.title,
    description: row.description,
    body: row.body,
    thread_parts: fromJson(row.thread_parts, []),
    media: fromJson(row.media, []),
    hashtags: fromJson(row.hashtags, []),
    cta: row.cta,
    link: row.link,
    source_refs: fromJson(row.source_refs, []),
    ai_disclosure: Boolean(row.ai_disclosure),
    disclosure_text: row.disclosure_text,
    scheduled_at: row.scheduled_at,
    status: row.status,
    postiz_post_id: row.postiz_post_id,
  };
}

// Rebuild an older `posts` table into the current shape. SQLite cannot drop a column
// or relax a CHECK in place, so this creates a new table, copies what still exists,
// and remaps legacy statuses. `audit_log` is left alone: its rows are historical.
function migrate(db) {
  const versionRow = db.prepare('PRAGMA user_version').get();
  if (Number(versionRow.user_version) >= SCHEMA_VERSION) return;

  let columns = new Set(db.prepare('PRAGMA table_info(posts)').all().map((row) => row.name));
  for (const [name, type] of [
    ['title', 'TEXT'],
    ['description', 'TEXT'],
  ]) {
    if (!columns.has(name)) {
      db.exec(`ALTER TABLE posts ADD COLUMN ${name} ${type}`);
    }
  }
  columns = new Set(db.prepare('PRAGMA table_info(posts)').all().map((row) => row.name));

  const hasLegacyColumns = ['approved_by', 'post_id', 'published_url', 'metrics']
    .some((name) => columns.has(name));
  const hasLegacyStatus = Number(
    db.prepare("SELECT COUNT(*) AS n FROM posts WHERE status NOT IN ('draft','in_review')").get().n,
  ) > 0;

  if (!hasLegacyColumns && !hasLegacyStatus) {
    db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
    return;
  }

  const column = (name, fallback = 'NULL') => (columns.has(name) ? name : fallback);

  db.exec('PRAGMA foreign_keys = OFF');
  db.exec('BEGIN');
  try {
    db.exec(`
      CREATE TABLE posts_migrated (
        id TEXT PRIMARY KEY,
        idempotency_key TEXT NOT NULL UNIQUE,
        platform TEXT NOT NULL,
        account_id TEXT,
        title TEXT,
        description TEXT,
        body TEXT NOT NULL,
        thread_parts TEXT NOT NULL DEFAULT '[]',
        media TEXT NOT NULL DEFAULT '[]',
        hashtags TEXT NOT NULL DEFAULT '[]',
        cta TEXT,
        link TEXT,
        source_refs TEXT NOT NULL DEFAULT '[]',
        ai_disclosure INTEGER NOT NULL DEFAULT 1,
        disclosure_text TEXT,
        scheduled_at TEXT,
        status TEXT NOT NULL CHECK (status IN ('draft','in_review')),
        postiz_post_id TEXT,
        checks TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);
    db.exec(`
      INSERT INTO posts_migrated (${POST_COLUMNS.join(', ')})
      SELECT
        ${column('id')},
        ${column('idempotency_key')},
        ${column('platform')},
        ${column('account_id')},
        ${column('title')},
        ${column('description')},
        ${column('body')},
        ${column('thread_parts', "'[]'")},
        ${column('media', "'[]'")},
        ${column('hashtags', "'[]'")},
        ${column('cta')},
        ${column('link')},
        ${column('source_refs', "'[]'")},
        ${column('ai_disclosure', '1')},
        ${column('disclosure_text')},
        ${column('scheduled_at')},
        CASE WHEN status IN ('draft','in_review') THEN status ELSE 'in_review' END,
        ${column('postiz_post_id')},
        ${column('checks')},
        ${column('created_at', "datetime('now')")},
        ${column('updated_at', "datetime('now')")}
      FROM posts;
    `);
    db.exec('DROP TABLE posts');
    db.exec('ALTER TABLE posts_migrated RENAME TO posts');
    db.exec('CREATE INDEX IF NOT EXISTS idx_posts_status ON posts(status)');
    db.exec('CREATE INDEX IF NOT EXISTS idx_posts_platform ON posts(platform)');
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  } finally {
    db.exec('PRAGMA foreign_keys = ON');
  }

  db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
}

function createStore(dbPath = process.env.BUTEYKO_DB || DEFAULT_DB) {
  if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  // Required lazily so the warning filter above is installed first.
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (dbPath !== ':memory:') db.exec('PRAGMA journal_mode = WAL;');
  db.exec(SCHEMA);
  migrate(db);

  function audit(postId, action, fromStatus, toStatus, actor, note, at) {
    db.prepare(
      `INSERT INTO audit_log (post_id, action, from_status, to_status, actor, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(postId, action, fromStatus, toStatus, actor, note, at);
  }

  function getPost(id) {
    const row = db.prepare('SELECT * FROM posts WHERE id = ?').get(id);
    return rowToPost(row);
  }

  function getChecks(id) {
    const row = db.prepare('SELECT checks FROM posts WHERE id = ?').get(id);
    if (!row) return null;
    return fromJson(row.checks, null);
  }

  function listPosts({ status, platform, limit = 50 } = {}) {
    const where = [];
    const params = [];
    if (status) {
      where.push('status = ?');
      params.push(status);
    }
    if (platform) {
      where.push('platform = ?');
      params.push(platform);
    }
    const sql = `SELECT * FROM posts ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
                 ORDER BY updated_at DESC LIMIT ?`;
    params.push(limit);
    return db.prepare(sql).all(...params).map(rowToPost);
  }

  // Idempotent: replaying the same idempotency_key returns the existing post.
  function createPost(input, { actor = 'human' } = {}) {
    const post = normalizePost(input);

    for (const field of ['id', 'idempotency_key', 'platform', 'body']) {
      if (typeof post[field] !== 'string' || !post[field].trim()) {
        throw new StoreError(`post.${field} is required`);
      }
    }
    if (post.status !== 'draft') {
      throw new StoreError(`ingest only accepts fresh drafts; got status "${post.status}"`);
    }

    const existing = db
      .prepare('SELECT * FROM posts WHERE idempotency_key = ?')
      .get(post.idempotency_key);
    if (existing) return { post: rowToPost(existing), created: false };

    const idTaken = db.prepare('SELECT idempotency_key FROM posts WHERE id = ?').get(post.id);
    if (idTaken) {
      throw new StoreError(
        `post id "${post.id}" already exists with a different idempotency_key`,
      );
    }

    const ts = nowIso();
    db.exec('BEGIN');
    try {
      db.prepare(
        `INSERT INTO posts (
           id, idempotency_key, platform, account_id, title, description, body, thread_parts,
           media, hashtags, cta, link, source_refs, ai_disclosure, disclosure_text,
           scheduled_at, status, postiz_post_id, checks, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        post.id,
        post.idempotency_key,
        post.platform,
        post.account_id,
        post.title,
        post.description,
        post.body,
        toJson(post.thread_parts),
        toJson(post.media),
        toJson(post.hashtags),
        post.cta,
        post.link,
        toJson(post.source_refs),
        post.ai_disclosure ? 1 : 0,
        post.disclosure_text,
        post.scheduled_at,
        post.status,
        post.postiz_post_id,
        null,
        ts,
        ts,
      );
      audit(post.id, 'created', null, post.status, actor, null, ts);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }

    return { post: getPost(post.id), created: true };
  }

  // Edits are allowed while a post is still local. Any edit clears the stored check
  // result and drops the Postiz marker, so a changed draft must be re-checked and
  // re-pushed.
  function updatePost(id, patch, { actor = 'human' } = {}) {
    const current = getPost(id);
    if (!current) throw new StoreError(`no post with id "${id}"`);
    if (current.postiz_post_id) {
      throw new StoreError(
        `"${id}" is already a Postiz draft (${current.postiz_post_id}); edit it in Postiz instead`,
      );
    }
    const unknown = Object.keys(patch).filter((key) => !EDITABLE_FIELDS.has(key));
    if (unknown.length) {
      throw new StoreError(`not editable: ${unknown.join(', ')}`);
    }

    const merged = normalizePost({ ...current, ...patch });
    merged.status = current.status;
    const ts = nowIso();

    db.exec('BEGIN');
    try {
      db.prepare(
        `UPDATE posts SET account_id = ?, title = ?, description = ?, body = ?, thread_parts = ?,
           media = ?, hashtags = ?, cta = ?, link = ?, source_refs = ?, ai_disclosure = ?,
           disclosure_text = ?, scheduled_at = ?, checks = NULL, updated_at = ?
         WHERE id = ?`,
      ).run(
        merged.account_id,
        merged.title,
        merged.description,
        merged.body,
        toJson(merged.thread_parts),
        toJson(merged.media),
        toJson(merged.hashtags),
        merged.cta,
        merged.link,
        toJson(merged.source_refs),
        merged.ai_disclosure ? 1 : 0,
        merged.disclosure_text,
        merged.scheduled_at,
        ts,
        id,
      );
      audit(id, 'edited', current.status, current.status, actor, Object.keys(patch).join(', '), ts);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    return getPost(id);
  }

  function recordChecks(id, checks, { actor = 'checker' } = {}) {
    const current = getPost(id);
    if (!current) throw new StoreError(`no post with id "${id}"`);
    const ts = nowIso();
    db.exec('BEGIN');
    try {
      db.prepare('UPDATE posts SET checks = ?, updated_at = ? WHERE id = ?').run(
        toJson(checks),
        ts,
        id,
      );
      const note = checks.ok
        ? `passed (${checks.warnings ? checks.warnings.length : 0} warning(s))`
        : `failed (${checks.errors ? checks.errors.length : 0} error(s))`;
      audit(id, 'checked', current.status, current.status, actor, note, ts);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    return checks;
  }

  // draft <-> in_review only. Approval and scheduling happen in Postiz.
  function transition(id, to, { actor, note = null } = {}) {
    const current = getPost(id);
    if (!current) throw new StoreError(`no post with id "${id}"`);
    if (!STATUSES.includes(to)) throw new StoreError(`unknown status "${to}"`);

    const allowed = TRANSITIONS[current.status] || [];
    if (!allowed.includes(to)) {
      throw new StoreError(
        `cannot move "${id}" from "${current.status}" to "${to}" (allowed: ${allowed.join(', ') || 'none'})`,
      );
    }

    const actorName = String(actor || '').trim();
    if (!actorName) throw new StoreError('an actor is required for every status change');

    const ts = nowIso();
    db.exec('BEGIN');
    try {
      db.prepare('UPDATE posts SET status = ?, updated_at = ? WHERE id = ?').run(to, ts, id);
      audit(id, 'transition', current.status, to, actorName, note, ts);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    return getPost(id);
  }

  // Phase 5: record that Postiz accepted this post as a draft. Only an in-review post
  // with a passing check and sources may be handed off, and only once. The status
  // stays `in_review`; Postiz owns everything after this point.
  function recordPush(id, { postizPostId, note = null } = {}, { actor = 'publisher' } = {}) {
    const current = getPost(id);
    if (!current) throw new StoreError(`no post with id "${id}"`);
    if (current.status !== 'in_review') {
      throw new StoreError(
        `cannot hand off "${id}" in status "${current.status}"; only an in-review post can be pushed`,
      );
    }
    if (current.postiz_post_id) {
      throw new StoreError(`"${id}" was already pushed to Postiz as ${current.postiz_post_id}`);
    }
    if (!postizPostId) throw new StoreError('a Postiz post id is required to record a push');

    const checks = getChecks(id);
    if (!checks || checks.ok !== true) {
      throw new StoreError(
        'refusing to push: no passing compliance check on record; run `node tools/pipeline.js check <id>` first',
      );
    }
    if (!Array.isArray(current.source_refs) || current.source_refs.length === 0) {
      throw new StoreError('refusing to push: the draft has no source_refs');
    }

    const actorName = String(actor || '').trim();
    if (!actorName) throw new StoreError('an actor is required to record a push');

    const ts = nowIso();
    db.exec('BEGIN');
    try {
      db.prepare('UPDATE posts SET postiz_post_id = ?, updated_at = ? WHERE id = ?').run(
        postizPostId,
        ts,
        id,
      );
      audit(
        id,
        'pushed',
        current.status,
        current.status,
        actorName,
        note || `created in Postiz as ${postizPostId}`,
        ts,
      );
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    return getPost(id);
  }

  function auditFor(id) {
    return db
      .prepare('SELECT * FROM audit_log WHERE post_id = ? ORDER BY seq ASC')
      .all(id);
  }

  function stats() {
    const rows = db
      .prepare('SELECT status, COUNT(*) AS n FROM posts GROUP BY status')
      .all();
    const byStatus = {};
    for (const status of STATUSES) byStatus[status] = 0;
    for (const row of rows) byStatus[row.status] = Number(row.n);
    return { total: rows.reduce((n, row) => n + Number(row.n), 0), byStatus };
  }

  return {
    dbPath,
    db,
    schemaVersion: SCHEMA_VERSION,
    createPost,
    getPost,
    getChecks,
    listPosts,
    updatePost,
    recordChecks,
    transition,
    recordPush,
    auditFor,
    stats,
    close: () => db.close(),
  };
}

module.exports = {
  createStore,
  StoreError,
  DEFAULT_DB,
  ROOT,
  SCHEMA_VERSION,
  POST_FIELDS,
};
