// Phase 5: hand an in-review YouTube Short to a self-hosted Postiz instance.
//
// Postiz owns approval, scheduling, publishing, retries, rate limits, platform
// adapters, analytics and the calendar. This file does one thing: upload the
// rendered MP4 to Postiz and create a Postiz DRAFT. A human then approves and
// schedules it inside Postiz.
//
// Verified against https://docs.postiz.com/public-api on 2026-12-13:
//   self-hosted base     https://{domain}/api/public/v1
//   POST /upload         multipart `file` -> { id, path, status }
//   POST /posts          { type:"draft", date, shortLink, tags, posts:[...] }
//                        -> [{ postId, integration }]
//   GET  /integrations   -> [{ id, name, identifier, disabled, profile, ... }]
//   Authorization: <api key>   (verbatim; no "Bearer"/"Apikey" prefix)
//
// NOT verified against a live instance: the response shape for `type: "draft"`
// (the OpenAPI schema marks `posts` required only when type is not draft) and how
// Postiz treats a video attached to a draft. Treat the first real push as a trial.
//
// Safety: dry run by default, kill switch BUTEYKO_PUSH_ENABLED=1, and a push is
// refused unless the post is `in_review`, has a passing recorded compliance check,
// and has a real video file. Nothing here approves or schedules anything.

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DISCLAIMER = 'For education only — not medical advice.';
const SHORTS_MAX_SECONDS = 180;

function mediaFile(post, { rootDir = ROOT } = {}) {
  const media = Array.isArray(post.media) ? post.media : [];
  const video = media.find((item) => item && item.type === 'video');
  if (!video || !video.url_or_path) return null;
  const file = path.isAbsolute(video.url_or_path)
    ? video.url_or_path
    : path.join(rootDir, video.url_or_path);
  return { media: video, file };
}

// Everything that can be known before touching the network.
function preflight(post, checks, { rootDir = ROOT } = {}) {
  const errors = [];
  const warnings = [];
  const add = (code, message) => errors.push({ code, message });

  if (!post || typeof post !== 'object') {
    return { ok: false, errors: [{ code: 'no_post', message: 'no post object' }], warnings };
  }

  if (post.platform !== 'youtube') {
    add('platform', `platform is "${post.platform}"; this handoff is YouTube only`);
  }
  if (post.status !== 'in_review') {
    add('not_in_review', `status is "${post.status}"; only an in_review post can be handed to Postiz`);
  }
  if (post.postiz_post_id) {
    add('already_pushed', `already created in Postiz as ${post.postiz_post_id}`);
  }
  if (!checks) {
    add('no_check', 'no compliance check on record; run `node tools/pipeline.js check <id>` first');
  } else if (checks.ok !== true) {
    add('check_failed', 'the recorded compliance check failed; fix it and re-check before pushing');
  }
  if (typeof post.description !== 'string' || !post.description.includes(DISCLAIMER)) {
    add('no_disclaimer', `description must contain "${DISCLAIMER}"`);
  }

  const found = mediaFile(post, { rootDir });
  if (!found) {
    add('no_media', 'media has no video with a url_or_path; render the file first');
  } else {
    if (!fs.existsSync(found.file)) add('missing_file', `video file not found: ${found.file}`);
    else if (fs.statSync(found.file).size === 0) add('empty_file', `video file is empty: ${found.file}`);

    const duration = found.media.duration_seconds;
    if (Number.isFinite(duration) && duration > SHORTS_MAX_SECONDS) {
      add('too_long', `duration ${duration}s exceeds the 180 s Shorts limit`);
    }
    if (duration === null || duration === undefined) {
      warnings.push({
        code: 'duration_unknown',
        message: 'duration is unknown; the compliance check should have warned about this',
      });
    }
  }

  return { ok: errors.length === 0, errors, warnings };
}

function readConfig(env = process.env) {
  return {
    apiBase: String(env.POSTIZ_API_URL || '').replace(/\/+$/, ''),
    apiKey: env.POSTIZ_API_KEY || '',
    integrationId: env.POSTIZ_INTEGRATION_ID || '',
    // Kill switch: absent, push() refuses regardless of --confirm.
    enabled: env.BUTEYKO_PUSH_ENABLED === '1',
  };
}

function missingConfig(config) {
  const missing = [];
  if (!config.apiBase) missing.push('POSTIZ_API_URL');
  if (!config.apiKey) missing.push('POSTIZ_API_KEY');
  if (!config.integrationId) missing.push('POSTIZ_INTEGRATION_ID');
  return missing;
}

// Hashtags become Postiz/YouTube tags: plain values, no leading '#'.
function normalizeTags(hashtags) {
  const seen = new Set();
  const tags = [];
  for (const tag of Array.isArray(hashtags) ? hashtags : []) {
    const value = String(tag).replace(/^#/, '').trim();
    if (!value || seen.has(value.toLowerCase())) continue;
    seen.add(value.toLowerCase());
    tags.push({ value, label: value });
  }
  return tags;
}

function buildPostPayload(post, { integrationId, media, privacy = 'unlisted', date } = {}) {
  const video = (Array.isArray(post.media) ? post.media : []).find(
    (item) => item && item.type === 'video',
  );
  const image = media
    ? [{
        id: media.id,
        path: media.path,
        ...(video && video.alt_text ? { alt: video.alt_text } : {}),
      }]
    : [];

  return {
    type: 'draft',
    date: date || post.scheduled_at || new Date().toISOString(),
    shortLink: false,
    tags: [],
    posts: [{
      integration: { id: integrationId },
      value: [{ content: post.description || '', image }],
      settings: {
        __type: 'youtube',
        title: post.title,
        type: privacy,
        selfDeclaredMadeForKids: 'no',
        tags: normalizeTags(post.hashtags),
        // The voice is Edge TTS (synthetic). Owner rule: disclose synthetic media.
        made_with_ai: true,
      },
    }],
  };
}

class PostizError extends Error {
  constructor(message, { stage = 'request', status = null, body = null } = {}) {
    super(message);
    this.name = 'PostizError';
    this.stage = stage;
    this.status = status;
    this.body = body;
  }
}

async function parseResponse(res) {
  return res.json().catch(() => null);
}

async function uploadMedia(file, { config, fetchImpl }) {
  const form = new FormData();
  form.append('file', new Blob([fs.readFileSync(file)]), path.basename(file));

  const res = await fetchImpl(`${config.apiBase}/upload`, {
    method: 'POST',
    headers: { Authorization: config.apiKey },
    body: form,
  });
  const body = await parseResponse(res);
  if (!res.ok) {
    throw new PostizError(
      `upload rejected: HTTP ${res.status}${body && body.message ? ` — ${body.message}` : ''}`,
      { stage: 'upload', status: res.status, body },
    );
  }
  if (!body || !body.id || !body.path) {
    throw new PostizError('upload response has no id/path; the shape is unverified', {
      stage: 'upload',
      status: res.status,
      body,
    });
  }
  if (body.status && body.status !== 'ready') {
    throw new PostizError(
      `upload is "${body.status}", not ready; wait for Postiz to finish processing`,
      { stage: 'upload', status: res.status, body },
    );
  }
  return body;
}

async function createDraft(payload, { config, fetchImpl }) {
  const res = await fetchImpl(`${config.apiBase}/posts`, {
    method: 'POST',
    headers: { Authorization: config.apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const body = await parseResponse(res);
  if (!res.ok) {
    const detail = body && (body.message || body.error);
    throw new PostizError(
      `Postiz rejected the draft: HTTP ${res.status}${detail ? ` — ${detail}` : ''}`,
      { stage: 'create', status: res.status, body },
    );
  }
  const created = Array.isArray(body) ? body[0] : body;
  const postId = created && (created.postId || created.id);
  if (!postId) {
    throw new PostizError('Postiz accepted the request but returned no post id', {
      stage: 'create',
      status: res.status,
      body,
    });
  }
  return { postId, raw: body };
}

async function probe({ config, fetchImpl = globalThis.fetch } = {}) {
  if (!config.apiBase || !config.apiKey) {
    throw new PostizError('POSTIZ_API_URL and POSTIZ_API_KEY must be set', { stage: 'config' });
  }
  const res = await fetchImpl(`${config.apiBase}/integrations`, {
    method: 'GET',
    headers: { Authorization: config.apiKey },
  });
  const body = await parseResponse(res);
  if (!res.ok) {
    throw new PostizError(
      `probe failed: HTTP ${res.status}${body && body.message ? ` — ${body.message}` : ''}`,
      { stage: 'probe', status: res.status, body },
    );
  }
  if (!Array.isArray(body)) {
    throw new PostizError('integrations response is not an array; check POSTIZ_API_URL', {
      stage: 'probe',
      status: res.status,
      body,
    });
  }
  return body.map((item) => ({
    id: item.id,
    name: item.name,
    identifier: item.identifier,
    disabled: Boolean(item.disabled),
    profile: item.profile || null,
  }));
}

function dryRun(post, { checks, config = readConfig(), privacy = 'unlisted', rootDir = ROOT } = {}) {
  const result = preflight(post, checks, { rootDir });
  const { file } = mediaFile(post, { rootDir }) || {};
  const missing = missingConfig(config);
  return {
    ok: result.ok && missing.length === 0,
    dryRun: true,
    checks: result,
    config: {
      apiBase: config.apiBase || '(unset)',
      hasApiKey: Boolean(config.apiKey),
      integrationId: config.integrationId || '(unset)',
      killSwitchOn: config.enabled,
      missing,
    },
    endpoints: {
      upload: config.apiBase ? `${config.apiBase}/upload` : '(unset)/upload',
      create: config.apiBase ? `${config.apiBase}/posts` : '(unset)/posts',
    },
    payload: buildPostPayload(post, {
      integrationId: config.integrationId || '(unset)',
      media: file ? { id: '(upload)', path: `(would upload ${file})` } : null,
      privacy,
    }),
  };
}

// Live handoff. Only reachable with the kill switch on and --confirm.
async function pushPost(post, options = {}) {
  const {
    config = readConfig(),
    store,
    checks,
    actor = 'publisher',
    privacy = 'unlisted',
    fetchImpl = globalThis.fetch,
    rootDir = ROOT,
    date,
  } = options;

  if (post.postiz_post_id) {
    return {
      ok: false,
      stage: 'idempotency',
      error: `already a Postiz draft: ${post.postiz_post_id}`,
    };
  }

  const result = preflight(post, checks, { rootDir });
  if (!result.ok) return { ok: false, stage: 'preflight', checks: result };

  if (!config.enabled) {
    return {
      ok: false,
      stage: 'config',
      error: 'push is disabled: set BUTEYKO_PUSH_ENABLED=1 to allow it',
    };
  }
  const missing = missingConfig(config);
  if (missing.length) {
    return { ok: false, stage: 'config', error: `${missing.join(', ')} must be set` };
  }

  const { file } = mediaFile(post, { rootDir });

  let media;
  try {
    media = await uploadMedia(file, { config, fetchImpl });
  } catch (error) {
    return { ok: false, stage: 'upload', error: error.message, raw: error.body || null };
  }

  const payload = buildPostPayload(post, {
    integrationId: config.integrationId,
    media,
    privacy,
    date,
  });

  let created;
  try {
    created = await createDraft(payload, { config, fetchImpl });
  } catch (error) {
    // The draft may or may not exist now; the media upload does, but that is harmless.
    return {
      ok: false,
      stage: 'create',
      error: error.message,
      raw: error.body || null,
      media,
      outcome: 'unconfirmed',
    };
  }

  if (store) {
    try {
      store.recordPush(
        post.id,
        { postizPostId: created.postId, note: 'created in Postiz as a draft' },
        { actor },
      );
    } catch (error) {
      return {
        ok: false,
        stage: 'store',
        postizPostId: created.postId,
        media,
        error: `created in Postiz but the local store was not updated: ${error.message}. Reconcile before retrying.`,
      };
    }
  }

  return {
    ok: true,
    stage: 'done',
    postizPostId: created.postId,
    media,
    privacy,
    raw: created.raw,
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
  const config = readConfig();

  if (command === 'probe') {
    const integrations = await probe({ config });
    console.log(`POSTIZ   ${config.apiBase || '(unset)'}`);
    for (const item of integrations) {
      console.log(`  ${item.id}  ${item.identifier}${item.disabled ? ' (disabled)' : ''}  ${item.name || ''}`);
    }
    return;
  }

  if (command !== 'plan' && command !== 'push') {
    console.log(`Phase 5 Postiz handoff — creates a DRAFT in Postiz; nothing is approved or scheduled here.

  probe                          list connected Postiz integrations (no secrets printed)
  plan  <id>                     show the exact upload + draft request (no network)
  push  <id> [--confirm]         dry run by default; --confirm uploads the MP4 and creates the draft
                 [--privacy public|unlisted|private] [--actor NAME]

Requires POSTIZ_API_URL, POSTIZ_API_KEY, POSTIZ_INTEGRATION_ID and BUTEYKO_PUSH_ENABLED=1.
A post must be in_review with a passing compliance check. Approval + scheduling stay in Postiz.`);
    process.exitCode = command ? 1 : 0;
    return;
  }

  if (!id) throw new Error(`usage: node tools/postiz.js ${command} <post-id>`);

  const store = createStore();
  try {
    const post = store.getPost(id);
    if (!post) throw new Error(`no post with id "${id}"`);
    const checks = store.getChecks(id);
    const privacy = ['public', 'unlisted', 'private'].includes(flag('privacy'))
      ? flag('privacy')
      : 'unlisted';

    if (command === 'plan' || !flag('confirm')) {
      const plan = dryRun(post, { checks, config, privacy });
      console.log('DRY RUN — no request sent. Add --confirm to push.');
      console.log(JSON.stringify(plan, null, 2));
      if (!plan.ok) process.exitCode = 1;
      return;
    }

    const result = await pushPost(post, {
      config,
      store,
      checks,
      privacy,
      actor: typeof flag('actor') === 'string' ? flag('actor') : 'publisher',
    });
    console.log(JSON.stringify(result, null, 2));
    if (!result.ok) process.exitCode = 1;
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
  DISCLAIMER,
  SHORTS_MAX_SECONDS,
  mediaFile,
  preflight,
  readConfig,
  missingConfig,
  normalizeTags,
  buildPostPayload,
  uploadMedia,
  createDraft,
  probe,
  dryRun,
  pushPost,
  PostizError,
};
