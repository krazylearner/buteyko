// Phase 4: post-object store with a status machine and an audit log.
//
// Uses Node's built-in `node:sqlite` (Node >= 22.5) so there are no npm dependencies
// and no network calls. The SQLite binding is still flagged experimental on Node 22;
// its one-off ExperimentalWarning is silenced so CLI output stays readable. Set
// BUTEYKO_KEEP_WARNINGS=1 if you want to see it.
//
// SCOPE: this stores and guards drafts. It does NOT publish, call a model, or touch
// any platform API. Phase 5 reads `status = 'approved'` records from here.
//
// Layout:
//   posts      one row per post object, JSON columns for arrays/objects
//   audit_log  every create/edit/check/status change, with actor + timestamp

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
  status TEXT NOT NULL CHECK (status IN ('draft','in_review','approved','scheduled','published','failed')),
  approved_by TEXT,
  post_id TEXT,
  published_url TEXT,
  metrics TEXT NOT NULL DEFAULT '{}',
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
    approved_by: row.approved_by,
    post_id: row.post_id,
    published_url: row.published_url,
    metrics: fromJson(row.metrics, {}),
  };
}

function createStore(dbPath = process.env.BUTEYKO_DB || DEFAULT_DB) {
  if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  // Required lazily so the warning filter above is installed first.
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (dbPath !== ':memory:') db.exec('PRAGMA journal_mode = WAL;');
  db.exec(SCHEMA);

  // Older scaffold DBs predate these columns; add them in place rather than dropping data.
  const columns = new Set(db.prepare('PRAGMA table_info(posts)').all().map((row) => row.name));
  for (const [name, type] of [
    ['title', 'TEXT'],
    ['description', 'TEXT'],
  ]) {
    if (!columns.has(name)) db.exec(`ALTER TABLE posts ADD COLUMN ${name} ${type}`);
  }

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
           scheduled_at, status, approved_by, post_id, published_url, metrics, checks,
           created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
        post.approved_by,
        post.post_id,
        post.published_url,
        toJson(post.metrics),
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

  // Edits are allowed only before approval. Any edit clears the stored check result,
  // so the post must be re-checked before it can be approved.
  function updatePost(id, patch, { actor = 'human' } = {}) {
    const current = getPost(id);
    if (!current) throw new StoreError(`no post with id "${id}"`);
    if (!['draft', 'in_review'].includes(current.status)) {
      throw new StoreError(
        `cannot edit a post in status "${current.status}"; send it back for review first`,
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

  function transition(id, to, { actor, note = null, scheduledAt } = {}) {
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

    if (to === 'approved') {
      const checks = getChecks(id);
      if (!checks || checks.ok !== true) {
        throw new StoreError(
          'refusing to approve: no passing compliance check on record; run `node tools/pipeline.js check <id>` first',
        );
      }
      if (!Array.isArray(current.source_refs) || current.source_refs.length === 0) {
        throw new StoreError('refusing to approve: the draft has no source_refs');
      }
    }

    let approvedBy = current.approved_by;
    if (to === 'approved') approvedBy = actorName;
    if (to === 'in_review' || to === 'draft') approvedBy = null;

    let scheduledAtValue = current.scheduled_at;
    if (to === 'scheduled') {
      const at = scheduledAt !== undefined ? scheduledAt : current.scheduled_at;
      if (!at || Number.isNaN(Date.parse(at))) {
        throw new StoreError('scheduling requires a valid --at date-time, e.g. 2026-12-10T09:00');
      }
      scheduledAtValue = new Date(at).toISOString();
    } else if (scheduledAt !== undefined) {
      scheduledAtValue = scheduledAt ? new Date(scheduledAt).toISOString() : null;
    }

    const ts = nowIso();
    db.exec('BEGIN');
    try {
      db.prepare(
        'UPDATE posts SET status = ?, approved_by = ?, scheduled_at = ?, updated_at = ? WHERE id = ?',
      ).run(to, approvedBy, scheduledAtValue, ts, id);
      audit(id, 'transition', current.status, to, actorName, note, ts);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    return getPost(id);
  }

  // Phase 5: record the outcome of one real publish attempt. Only a scheduled post
  // can be published or marked failed, so the human gate and compliance check stay
  // upstream of this call.
  function recordPublish(id, { ok, postId = null, url = null, note = null } = {}, { actor = 'publisher' } = {}) {
    const current = getPost(id);
    if (!current) throw new StoreError(`no post with id "${id}"`);
    if (current.status !== 'scheduled') {
      throw new StoreError(
        `cannot record a publish for "${id}" in status "${current.status}"; only scheduled posts publish`,
      );
    }
    const actorName = String(actor || '').trim();
    if (!actorName) throw new StoreError('an actor is required to record a publish');

    const ts = nowIso();
    const to = ok ? 'published' : 'failed';
    db.exec('BEGIN');
    try {
      db.prepare(
        'UPDATE posts SET status = ?, post_id = ?, published_url = ?, updated_at = ? WHERE id = ?',
      ).run(to, postId, url, ts, id);
      audit(id, ok ? 'published' : 'publish-failed', current.status, to, actorName, note, ts);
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
    createPost,
    getPost,
    getChecks,
    listPosts,
    updatePost,
    recordChecks,
    transition,
    recordPublish,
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
  POST_FIELDS,
};
