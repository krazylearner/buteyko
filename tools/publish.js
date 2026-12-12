// Phase 5 scaffold: publish one scheduled YouTube Short through Upload-Post.
//
// Why Upload-Post: MoneyPrinterTurbo (MIT) does not talk to YouTube itself — its
// cross-posting calls Upload-Post, a third-party publishing API. Verified against
// MPT's app/services/upload_post.py on 2026-12-12:
//
//   POST {base}/api/upload                          multipart/form-data
//   GET  {base}/api/uploadposts/status?request_id=  status of a queued upload
//   Authorization: Apikey <key>
//
// NOT verified: any live account, any real upload, and the exact shape of
// `results` in the response. Treat every publish as untested until it is run once
// against a real account and the response is recorded.
//
// Custody note: this posts as an account connected inside Upload-Post, not through
// an OAuth app we own. That is a deliberate owner decision; see
// docs/phase-5-distribution.md.
//
// Nothing here is called by tools/pipeline.js. Generation and publishing stay
// separate, and a post must be human-approved and scheduled first.

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DEFAULT_API_BASE = 'https://api.upload-post.com';
const DISCLAIMER = 'For education only — not medical advice.';
const SHORTS_MAX_SECONDS = 180;

function requestIdFor(idempotencyKey) {
  return crypto
    .createHash('sha256')
    .update(String(idempotencyKey || ''))
    .digest('hex')
    .slice(0, 32);
}

function mediaFile(post, { rootDir = ROOT } = {}) {
  const media = Array.isArray(post.media) ? post.media : [];
  const video = media.find((item) => item && item.type === 'video');
  if (!video || !video.url_or_path) return null;
  const file = path.isAbsolute(video.url_or_path)
    ? video.url_or_path
    : path.join(rootDir, video.url_or_path);
  return { media: video, file };
}

// Everything that can be known before touching the network. Deliberately strict:
// a missing duration means we cannot prove the clip is a Short.
function preflight(post, { rootDir = ROOT } = {}) {
  const errors = [];
  const warnings = [];
  const add = (code, message) => errors.push({ code, message });

  if (!post || typeof post !== 'object') {
    return { ok: false, errors: [{ code: 'no_post', message: 'no post object' }], warnings };
  }

  if (post.platform !== 'youtube') add('platform', `platform is "${post.platform}"; this adapter is YouTube only`);
  if (post.status !== 'scheduled') add('not_scheduled', `status is "${post.status}"; only a scheduled post may publish`);
  if (!post.approved_by) add('not_approved', 'approved_by is empty; a human must approve before publishing');
  if (typeof post.title !== 'string' || !post.title.trim()) add('no_title', 'title is required');
  else if ([...post.title].length > 100) add('title_too_long', `title is ${[...post.title].length} characters; max 100`);
  if (typeof post.description !== 'string' || !post.description.includes(DISCLAIMER)) {
    add('no_disclaimer', `description must contain "${DISCLAIMER}"`);
  }
  if (/[<>]/.test(`${post.title || ''}${post.description || ''}`)) {
    add('disallowed_char', 'title or description contains "<" or ">"');
  }

  const found = mediaFile(post, { rootDir });
  if (!found) {
    add('no_media', 'media has no video with a url_or_path; render the file first');
  } else {
    if (!fs.existsSync(found.file)) add('missing_file', `video file not found: ${found.file}`);
    else if (fs.statSync(found.file).size === 0) add('empty_file', `video file is empty: ${found.file}`);

    const duration = found.media.duration_seconds;
    if (!Number.isFinite(duration)) {
      add('duration_unknown', 'media.duration_seconds must be a real number before publishing');
    } else if (duration > SHORTS_MAX_SECONDS) {
      add('too_long', `duration ${duration}s exceeds the 180 s Shorts limit`);
    }

    const ratio = found.media.aspect_ratio;
    if (!['9:16', '1:1'].includes(ratio)) {
      add('aspect', `aspect_ratio is "${ratio}"; Shorts must be square (1:1) or vertical (9:16)`);
    }
  }

  return { ok: errors.length === 0, errors, warnings };
}

function readConfig(env = process.env) {
  return {
    apiBase: env.UPLOAD_POST_API_BASE || DEFAULT_API_BASE,
    apiKey: env.UPLOAD_POST_API_KEY || '',
    username: env.UPLOAD_POST_USERNAME || '',
    // Kill switch: absent, publish() refuses regardless of --confirm.
    enabled: env.BUTEYKO_PUBLISH_ENABLED === '1',
  };
}

function buildForm(post, { file, requestId, username, privacy }) {
  const form = new FormData();
  form.append('user', username);
  form.append('request_id', requestId);
  form.append('title', String(post.title).slice(0, 2200));
  form.append('privacy_level', 'PUBLIC_TO_EVERYONE');
  form.append('platform[]', 'youtube');
  form.append('privacyStatus', privacy);
  form.append('selfDeclaredMadeForKids', 'false');
  form.append('youtube_title', String(post.title).slice(0, 100));
  form.append('youtube_description', post.description);
  form.append('containsSyntheticMedia', 'true');
  for (const tag of post.hashtags || []) {
    form.append('tags[]', String(tag).replace(/^#/, ''));
  }
  form.append('video', new Blob([fs.readFileSync(file)]), path.basename(file));
  return form;
}

function firstUrl(value) {
  if (!value || typeof value !== 'object') return null;
  for (const [key, item] of Object.entries(value)) {
    if (typeof item === 'string' && /^https?:\/\//.test(item) && /url|link/i.test(key)) return item;
    const nested = firstUrl(item);
    if (nested) return nested;
  }
  return null;
}

async function waitForStatus(requestId, { config, fetchImpl, sleep, attempts = 60, intervalMs = 5000 }) {
  for (let i = 0; i < attempts; i += 1) {
    const res = await fetchImpl(
      `${config.apiBase}/api/uploadposts/status?request_id=${encodeURIComponent(requestId)}`,
      { method: 'GET', headers: { Authorization: `Apikey ${config.apiKey}` } },
    );
    const body = await res.json().catch(() => ({}));
    const status = body.status;
    if (status === 'completed') return { ok: true, status, body };
    if (status === 'failed') return { ok: false, status, body, error: body.message || 'upload failed' };
    await sleep(intervalMs);
  }
  return { ok: false, status: 'timeout', error: `status not confirmed after ${attempts} checks` };
}

// Live publish. Only reachable with the kill switch on and --confirm; caller keeps
// the dry-run default.
async function publishPost(post, options = {}) {
  const {
    config = readConfig(),
    store,
    actor = 'publisher',
    privacy = 'unlisted',
    fetchImpl = globalThis.fetch,
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    rootDir = ROOT,
  } = options;

  if (post.post_id || post.published_url) {
    return { ok: false, dryRun: false, stage: 'idempotency', error: `already published as ${post.post_id || post.published_url}` };
  }

  const checks = preflight(post, { rootDir });
  if (!checks.ok) return { ok: false, dryRun: false, stage: 'preflight', checks };
  if (!config.enabled) {
    return { ok: false, dryRun: false, stage: 'config', error: 'publish is disabled: set BUTEYKO_PUBLISH_ENABLED=1 to allow it' };
  }
  if (!config.apiKey || !config.username) {
    return { ok: false, dryRun: false, stage: 'config', error: 'UPLOAD_POST_API_KEY and UPLOAD_POST_USERNAME must be set' };
  }

  const { file } = mediaFile(post, { rootDir });
  const requestId = requestIdFor(post.idempotency_key);
  let res;
  try {
    res = await fetchImpl(`${config.apiBase}/api/upload`, {
      method: 'POST',
      headers: { Authorization: `Apikey ${config.apiKey}` },
      body: buildForm(post, { file, requestId, username: config.username, privacy }),
    });
  } catch (error) {
    // A thrown request may or may not have reached the service: record it, do not retry.
    if (store) store.recordPublish(post.id, { ok: false, note: `upload threw: ${error.message}` }, { actor });
    return { ok: false, dryRun: false, stage: 'upload', requestId, error: `${error.message} (outcome unconfirmed)` };
  }

  if (res.status >= 300 && res.status < 400) {
    return { ok: false, dryRun: false, stage: 'upload', requestId, error: 'unexpected redirect from Upload-Post' };
  }
  const body = await res.json().catch(() => null);
  if (!res.ok || !body || body.success !== true) {
    const message = (body && (body.error || body.message)) || `HTTP ${res.status}`;
    if (store) store.recordPublish(post.id, { ok: false, note: `upload rejected: ${message}` }, { actor });
    return { ok: false, dryRun: false, stage: 'upload', requestId, error: message, raw: body };
  }

  const result = body.results ? { ok: true, status: 'completed', body } : await waitForStatus(requestId, { config, fetchImpl, sleep });
  const url = firstUrl(result.body);
  if (result.ok) {
    if (store) store.recordPublish(post.id, { ok: true, postId: requestId, url, note: 'published via Upload-Post' }, { actor });
  } else if (store) {
    store.recordPublish(post.id, { ok: false, note: `publish failed: ${result.error || result.status}` }, { actor });
  }
  return { ok: result.ok, dryRun: false, requestId, url, status: result.status, error: result.error, raw: result.body };
}

function dryRun(post, { config = readConfig(), privacy = 'unlisted', rootDir = ROOT } = {}) {
  const checks = preflight(post, { rootDir });
  const { file } = mediaFile(post, { rootDir }) || {};
  return {
    ok: checks.ok,
    dryRun: true,
    checks,
    requestId: requestIdFor(post.idempotency_key),
    config: {
      apiBase: config.apiBase,
      hasApiKey: Boolean(config.apiKey),
      hasUsername: Boolean(config.username),
      killSwitchOn: config.enabled,
    },
    wouldPOST: `${config.apiBase}/api/upload`,
    fields: {
      user: config.username || '(unset)',
      platform: 'youtube',
      privacyStatus: privacy,
      youtube_title: post.title,
      video: file || '(no file)',
      containsSyntheticMedia: 'true',
    },
  };
}

async function main(argv) {
  const { createStore } = require('./store');
  const flag = (name) => {
    const index = argv.indexOf(`--${name}`);
    if (index === -1) return undefined;
    const next = argv[index + 1];
    return next === undefined || next.startsWith('--') ? true : next;
  };
  const positional = argv.filter((value, index) => {
    if (value.startsWith('--')) return false;
    const previous = argv[index - 1];
    return !(previous && previous.startsWith('--'));
  });

  const command = positional[0];
  const id = positional[1];
  const store = createStore();
  const config = readConfig();

  try {
    if (command === 'preflight') {
      const post = store.getPost(id);
      if (!post) throw new Error(`no post with id "${id}"`);
      const checks = preflight(post);
      console.log(`PREFLIGHT    ${checks.ok ? 'pass' : 'FAIL'}  ${post.id} (${post.status})`);
      for (const error of checks.errors) console.log(`  ERROR [${error.code}] ${error.message}`);
      for (const warning of checks.warnings) console.log(`  warn  [${warning.code}] ${warning.message}`);
      if (!checks.ok) process.exitCode = 1;
      return;
    }

    if (command === 'publish') {
      const post = store.getPost(id);
      if (!post) throw new Error(`no post with id "${id}"`);

      if (!flag('confirm')) {
        const plan = dryRun(post, { config, privacy: flag('privacy') || 'unlisted' });
        console.log('DRY RUN — no request sent. Add --confirm to publish.');
        console.log(JSON.stringify(plan, null, 2));
        if (!plan.ok) process.exitCode = 1;
        return;
      }

      const result = await publishPost(post, {
        config,
        store,
        privacy: flag('privacy') || 'unlisted',
        actor: typeof flag('actor') === 'string' ? flag('actor') : 'publisher',
      });
      console.log(JSON.stringify(result, null, 2));
      if (!result.ok) process.exitCode = 1;
      return;
    }

    console.log(`Phase 5 publish scaffold — nothing runs without --confirm and BUTEYKO_PUBLISH_ENABLED=1.

  preflight <id>                  check the post is publishable (no network)
  publish   <id> [--confirm]      dry run by default; --confirm sends the upload
                 [--privacy public|unlisted|private] [--actor NAME]

Statuses: a post must be approved and scheduled before it can publish.`);
    process.exitCode = command ? 1 : 0;
  } finally {
    store.close();
  }
}

if (require.main === module) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = {
  ROOT,
  DEFAULT_API_BASE,
  SHORTS_MAX_SECONDS,
  requestIdFor,
  mediaFile,
  preflight,
  readConfig,
  publishPost,
  dryRun,
};
