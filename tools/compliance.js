// Phase 4: deterministic compliance checks for a post object.
//
// SCOPE / HONESTY: these are structure, citation-provenance, platform-limit and string
// checks. They do NOT judge factual or medical correctness, tone quality, or whether a
// citation is used correctly in the sentence around it. A passing check means "no obvious
// rule breach", not "safe to publish" — a human still approves.
//
// Citation checks are real: every source_refs[].chunk_id must exist in
// data/rag/chunks.jsonl and its source_ref must match exactly, so an invented citation
// or a mismatched page is caught. Body references to data/raw/...#page=N must be
// declared in source_refs.
//
// Platform limits come from dated files in data/platforms/ (verified_at + source URLs).
// A missing or stale limit file is reported rather than guessed.
//
// No network calls, no model calls, no npm dependencies.

const {
  DISCLAIMER,
  POST_FIELDS,
  MEDIA_TYPES,
  SUPPORTED_PLATFORMS,
  STATUSES,
} = require('./post-schema');
const { loadPlatformConfig } = require('./platforms');

const FORBIDDEN = [
  {
    code: 'stop_medication',
    pattern: /\bstop (taking|using) (your )?(inhaler|medication|meds)\b/i,
    message: 'reads as advice to stop prescribed medication; direct the viewer to a clinician instead',
  },
  {
    code: 'proven_claim',
    pattern: /\bproven\b/i,
    message: 'uses "proven"; state what the source supports instead',
  },
  {
    code: 'fear_framing',
    pattern: /\b(deadly|terrifying|scary|dangerous)\b/i,
    message: 'fear framing contradicts the calm brand voice',
  },
];

const SECRETS = [
  { code: 'openai_key', pattern: /\bsk-[A-Za-z0-9_-]{16,}/ },
  { code: 'github_token', pattern: /\bgh[pousr]_[A-Za-z0-9]{20,}/ },
  { code: 'slack_token', pattern: /\bxox[baprs]-[A-Za-z0-9-]{10,}/ },
  { code: 'google_api_key', pattern: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { code: 'private_key', pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
];

const IDEMPOTENCY_PATTERN = /^[a-z0-9-]+:[a-z0-9-]+:\d{4}-\d{2}-\d{2}:v\d+$/;
const BODY_REF_PATTERN = /data\/raw\/.+?#page=\d+/g;
const STALE_LIMITS_DAYS = 180;

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

// YouTube counts characters; use Unicode code points so an emoji is one character.
function charLength(value) {
  return [...value].length;
}

function daysSince(dateString) {
  const time = Date.parse(dateString);
  if (Number.isNaN(time)) return null;
  return Math.floor((Date.now() - time) / 86_400_000);
}

function parseAspectRatio(value) {
  const match = String(value).trim().match(/^(\d+)\s*:\s*(\d+)$/);
  if (!match) return null;
  return { width: Number(match[1]), height: Number(match[2]) };
}

function checkPost(post, opts = {}) {
  const errors = [];
  const warnings = [];
  const notes = [];
  const info = {};

  const addError = (code, message) => errors.push({ code, message });
  const addWarning = (code, message) => warnings.push({ code, message });

  if (!post || typeof post !== 'object' || Array.isArray(post)) {
    addError('invalid_object', 'Post must be a JSON object.');
    return result();
  }

  const unknown = Object.keys(post).filter((key) => !POST_FIELDS.includes(key));
  if (unknown.length) {
    addError(
      'unknown_keys',
      `Unknown key(s): ${unknown.join(', ')}. The post schema is fixed; see ` +
        '.opencode/skills/draft-youtube-short/references/output-schema.md',
    );
  }

  if (!isNonEmptyString(post.id)) addError('missing_id', 'post.id is required.');
  else if (post.platform === 'youtube' && !/^short-\d{8}-[a-z0-9-]+$/.test(post.id)) {
    addWarning('id_format', 'id does not look like short-YYYYMMDD-slug.');
  }

  if (!isNonEmptyString(post.idempotency_key)) {
    addError('missing_idempotency_key', 'post.idempotency_key is required.');
  } else if (!IDEMPOTENCY_PATTERN.test(post.idempotency_key)) {
    addWarning(
      'idempotency_format',
      'idempotency_key does not look like platform:topic:YYYY-MM-DD:variant.',
    );
  }

  let platformConfig = null;
  if (!isNonEmptyString(post.platform)) {
    addError('missing_platform', 'post.platform is required.');
  } else if (!SUPPORTED_PLATFORMS.includes(post.platform)) {
    addError(
      'unsupported_platform',
      `platform "${post.platform}" has no adapter/template yet (supported: ${SUPPORTED_PLATFORMS.join(', ')}).`,
    );
  } else {
    platformConfig = opts.platformConfig || loadPlatformConfig(post.platform);
    if (!platformConfig) {
      addError(
        'missing_platform_limits',
        `no verified limits file for "${post.platform}"; add data/platforms/${post.platform}.json ` +
          'with source URLs and verified_at instead of guessing',
      );
    } else {
      info.platform_limits = {
        verified_at: platformConfig.verified_at,
        limits: platformConfig.limits,
        hashtag_policy: platformConfig.hashtag_policy || null,
        sources: platformConfig.sources || [],
      };
      const age = daysSince(platformConfig.verified_at);
      if (age !== null && age > STALE_LIMITS_DAYS) {
        addWarning(
          'stale_limits',
          `platform limits were verified ${age} days ago (${platformConfig.verified_at}); re-check the official docs`,
        );
      }
    }
  }

  // --- title / description (platform upload fields) ---
  if (post.title !== null && post.title !== undefined && typeof post.title !== 'string') {
    addError('invalid_title', 'post.title must be a string or null.');
  }
  if (post.description !== null && post.description !== undefined && typeof post.description !== 'string') {
    addError('invalid_description', 'post.description must be a string or null.');
  }

  if (post.platform === 'youtube') {
    if (!isNonEmptyString(post.title)) {
      addError('missing_title', 'post.title is required for a YouTube upload.');
    }
    if (!isNonEmptyString(post.description)) {
      addError(
        'missing_description',
        'post.description is required for a YouTube upload; it carries the visible text and hashtags.',
      );
    } else if (!post.description.includes(DISCLAIMER)) {
      addWarning(
        'description_missing_disclaimer',
        'description does not contain the exact education disclaimer.',
      );
    }
  }

  if (platformConfig && platformConfig.limits) {
    const limits = platformConfig.limits;
    for (const [field, maxKey, code] of [
      ['title', 'title_chars_max', 'title_too_long'],
      ['description', 'description_chars_max', 'description_too_long'],
    ]) {
      const value = post[field];
      if (!isNonEmptyString(value)) continue;
      const length = charLength(value);
      info[`${field}_chars`] = length;
      if (length > limits[maxKey]) {
        addError(
          code,
          `${field} is ${length} characters; the verified ${post.platform} limit is ${limits[maxKey]}.`,
        );
      }
      for (const character of limits.disallowed_characters || []) {
        if (value.includes(character)) {
          addError(
            `invalid_${field}_character`,
            `${field} contains "${character}", which is not allowed.`,
          );
        }
      }
    }
  }

  // --- body: the spoken script ---
  if (!isNonEmptyString(post.body)) {
    addError('missing_body', 'post.body is required and must be non-empty.');
  } else {
    if (!post.body.includes(DISCLAIMER)) {
      addError(
        'missing_disclaimer',
        `body must contain the exact line "${DISCLAIMER}"`,
      );
    }
    if (/\bnot in my sources\b/i.test(post.body)) {
      addWarning(
        'unresolved_gap',
        'body contains "not in my sources" — the draft still has an unresolved fact.',
      );
    }
    if (post.body.trim().length < 80) {
      addWarning('body_short', 'body is under 80 characters; check it is a complete draft.');
    }
    info.body_chars = charLength(post.body);

    const declaredRefs = new Set(
      Array.isArray(post.source_refs)
        ? post.source_refs.map((ref) => ref && ref.url_or_path).filter(Boolean)
        : [],
    );
    const inlineRefs = post.body.match(BODY_REF_PATTERN) || [];
    for (const ref of new Set(inlineRefs)) {
      if (!declaredRefs.has(ref)) {
        addError(
          'undeclared_ref',
          `body cites "${ref}" but it is not in source_refs`,
        );
      }
    }
  }

  if (!Array.isArray(post.thread_parts)) {
    addError('invalid_thread_parts', 'post.thread_parts must be an array.');
  } else if (post.thread_parts.some((part) => typeof part !== 'string')) {
    addError('invalid_thread_parts', 'every thread_parts entry must be a string.');
  }

  // --- media ---
  if (!Array.isArray(post.media)) {
    addError('invalid_media', 'post.media must be an array.');
  } else {
    const durationLimit = platformConfig && platformConfig.limits
      ? platformConfig.limits.shorts_duration_seconds_max
      : null;

    info.media_count = post.media.length;
    if (post.media.length === 0) {
      addWarning('no_media', 'no media: a Short needs a video before it can be published.');
    }

    post.media.forEach((item, index) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        addError('invalid_media', `media[${index}] must be an object.`);
        return;
      }
      if (!MEDIA_TYPES.includes(item.type)) {
        addError('invalid_media_type', `media[${index}].type must be one of ${MEDIA_TYPES.join(', ')}.`);
      }
      if (!isNonEmptyString(item.alt_text)) {
        addError('missing_alt_text', `media[${index}].alt_text is required.`);
      }
      if (item.type === 'video' && !isNonEmptyString(item.caption)) {
        addWarning('missing_caption', `media[${index}].caption is empty; captions are expected for a Short.`);
      }
      if (item.url_or_path !== null && item.url_or_path !== undefined && typeof item.url_or_path !== 'string') {
        addError('invalid_media_path', `media[${index}].url_or_path must be a string or null.`);
      }

      if (item.type === 'video' && durationLimit !== null) {
        if (item.duration_seconds === null || item.duration_seconds === undefined) {
          addWarning(
            'duration_unknown',
            `media[${index}].duration_seconds is not set; a Short must be ${durationLimit} s or less.`,
          );
        } else if (
          typeof item.duration_seconds !== 'number' ||
          !Number.isFinite(item.duration_seconds) ||
          item.duration_seconds < 0
        ) {
          addError('invalid_duration', `media[${index}].duration_seconds must be a non-negative number.`);
        } else if (item.duration_seconds > durationLimit) {
          addError(
            'video_too_long',
            `media[${index}] is ${item.duration_seconds} s; the verified Shorts limit is ${durationLimit} s.`,
          );
        } else {
          info.video_duration_seconds = item.duration_seconds;
        }
      }

      if (item.type === 'video' && item.aspect_ratio !== null && item.aspect_ratio !== undefined) {
        const aspect = parseAspectRatio(item.aspect_ratio);
        if (!aspect) {
          addWarning(
            'aspect_unknown',
            `media[${index}].aspect_ratio "${item.aspect_ratio}" is not W:H; cannot check square/vertical.`,
          );
        } else if (aspect.height < aspect.width) {
          addError(
            'not_vertical',
            `media[${index}].aspect_ratio ${item.aspect_ratio} is horizontal; Shorts must be square or vertical.`,
          );
        }
      }
    });
  }

  // --- hashtags ---
  if (!Array.isArray(post.hashtags)) {
    addError('invalid_hashtags', 'post.hashtags must be an array.');
  } else {
    info.hashtag_count = post.hashtags.length;
    post.hashtags.forEach((tag, index) => {
      if (typeof tag !== 'string') {
        addError('invalid_hashtags', `hashtags[${index}] must be a string.`);
        return;
      }
      if (!tag.startsWith('#')) {
        addError('hashtag_format', `hashtags[${index}] "${tag}" does not start with #.`);
      }
      if (/\s/.test(tag)) {
        addError('hashtag_space', `hashtags[${index}] "${tag}" contains a space; YouTube hashtags cannot.`);
      }
    });

    if (platformConfig && platformConfig.limits && post.hashtags.length > platformConfig.limits.hashtags_max) {
      addError(
        'too_many_hashtags',
        `${post.hashtags.length} hashtags; the verified ${post.platform} limit is ${platformConfig.limits.hashtags_max} (more are ignored).`,
      );
    }

    const visibleText = [post.title, post.description]
      .filter((value) => typeof value === 'string')
      .join('\n');
    const missing = post.hashtags.filter(
      (tag) => typeof tag === 'string' && tag.startsWith('#') && !visibleText.includes(tag),
    );
    if (visibleText && missing.length) {
      addWarning(
        'hashtag_not_in_text',
        `hashtag(s) not found in title/description, so YouTube will not see them: ${missing.join(', ')}`,
      );
    }
  }

  if (post.cta !== null && post.cta !== undefined && typeof post.cta !== 'string') {
    addError('invalid_cta', 'post.cta must be a string or null.');
  } else if (!isNonEmptyString(post.cta)) {
    addWarning('missing_cta', 'no cta; a gentle call to action is expected for a Short.');
  }

  if (post.link !== null && post.link !== undefined && typeof post.link !== 'string') {
    addError('invalid_link', 'post.link must be a string or null.');
  }

  // --- citations ---
  if (!Array.isArray(post.source_refs)) {
    addError('invalid_source_refs', 'post.source_refs must be an array.');
  } else {
    info.source_ref_count = post.source_refs.length;
    if (post.source_refs.length === 0) {
      addError('no_source_refs', 'post.source_refs is empty; a health Short must cite its sources.');
    }

    const chunks = opts.chunks || require('./retrieve').loadChunks();
    const byChunkId = new Map(chunks.map((chunk) => [chunk.id, chunk]));
    const seen = new Set();

    post.source_refs.forEach((ref, index) => {
      if (!ref || typeof ref !== 'object' || Array.isArray(ref)) {
        addError('invalid_source_refs', `source_refs[${index}] must be an object.`);
        return;
      }
      for (const field of ['title', 'url_or_path', 'chunk_id']) {
        if (!isNonEmptyString(ref[field])) {
          addError('invalid_source_refs', `source_refs[${index}].${field} is required.`);
        }
      }
      if (isNonEmptyString(ref.chunk_id)) {
        if (seen.has(ref.chunk_id)) {
          addWarning('duplicate_chunk', `source_refs repeats chunk_id "${ref.chunk_id}".`);
        }
        seen.add(ref.chunk_id);

        const chunk = byChunkId.get(ref.chunk_id);
        if (!chunk) {
          addError(
            'unknown_chunk',
            `source_refs[${index}].chunk_id "${ref.chunk_id}" is not in data/rag/chunks.jsonl; the citation cannot be verified.`,
          );
        } else if (ref.url_or_path !== chunk.source_ref) {
          addError(
            'ref_mismatch',
            `source_refs[${index}] points at "${ref.url_or_path}" but chunk "${ref.chunk_id}" is "${chunk.source_ref}".`,
          );
        }
      }
    });
  }

  if (post.ai_disclosure !== true) {
    addError('missing_ai_disclosure', 'post.ai_disclosure must be true.');
  }

  if (!isNonEmptyString(post.disclosure_text)) {
    addError('missing_disclosure_text', 'post.disclosure_text is required.');
  } else {
    if (!post.disclosure_text.includes('Made with AI assistance and reviewed by a human.')) {
      addError('missing_ai_disclosure_line', 'disclosure_text must include the AI-assistance line.');
    }
    if (!post.disclosure_text.includes(DISCLAIMER)) {
      addError('missing_disclosure_text_disclaimer', 'disclosure_text must include the education disclaimer.');
    }
  }

  if (post.scheduled_at !== null && post.scheduled_at !== undefined) {
    if (typeof post.scheduled_at !== 'string' || Number.isNaN(Date.parse(post.scheduled_at))) {
      addError('invalid_scheduled_at', 'post.scheduled_at must be an ISO date-time or null.');
    }
  }

  if (!STATUSES.includes(post.status)) {
    addError('invalid_status', `post.status must be one of ${STATUSES.join(', ')}.`);
  }

  if (post.metrics === null || typeof post.metrics !== 'object' || Array.isArray(post.metrics)) {
    addError('invalid_metrics', 'post.metrics must be an object.');
  }

  // --- text rules across every human-visible field ---
  const text = [
    post.title,
    post.description,
    post.body,
    ...(Array.isArray(post.thread_parts) ? post.thread_parts.filter((part) => typeof part === 'string') : []),
    ...(Array.isArray(post.hashtags) ? post.hashtags.filter((tag) => typeof tag === 'string') : []),
    post.cta,
    ...(Array.isArray(post.media)
      ? post.media.flatMap((item) =>
          item && typeof item === 'object' ? [item.alt_text, item.caption, item.url_or_path] : [],
        )
      : []),
  ]
    .filter((value) => typeof value === 'string')
    .join('\n');

  for (const rule of FORBIDDEN) {
    if (rule.pattern.test(text)) addError(rule.code, rule.message);
  }
  for (const rule of SECRETS) {
    if (rule.pattern.test(text)) addError(rule.code, `looks like a secret/API key (${rule.code}); remove it.`);
  }

  if (opts.requireDraft) {
    if (post.status !== 'draft') {
      addError('not_a_draft', `ingest only accepts status "draft"; got "${post.status}".`);
    }
    if (post.approved_by !== null && post.approved_by !== undefined) {
      addError('already_approved', 'ingest only accepts an unapproved draft (approved_by must be null).');
    }
    if (post.post_id !== null && post.post_id !== undefined) {
      addError('already_posted', 'ingest only accepts a draft with post_id null.');
    }
    if (post.published_url !== null && post.published_url !== undefined) {
      addError('already_published', 'ingest only accepts a draft with published_url null.');
    }
  }

  info.platform = post.platform;
  info.status = post.status;
  info.thread_parts = Array.isArray(post.thread_parts) ? post.thread_parts.length : null;

  notes.push('Factual/medical correctness and tone are NOT checked here; a human still approves.');
  if (platformConfig) {
    notes.push(`Platform limits verified ${platformConfig.verified_at}; re-verify before publishing.`);
    if (platformConfig.hashtag_policy) {
      notes.push(
        `Hashtag policy: ${platformConfig.hashtag_policy.rule}; no brand-side cap.`,
      );
    }
  } else {
    notes.push('No verified platform-limit file; limits were not checked.');
  }
  notes.push('Media file size/codec/resolution cannot be checked until a real file exists (Phase 5 preflight).');
  notes.push('Acceptance of the disclaimer text does not make a claim accurate.');

  return result();

  function result() {
    return {
      ok: errors.length === 0,
      errors,
      warnings,
      notes,
      info,
      checked_at: new Date().toISOString(),
      checks_version: 2,
    };
  }
}

module.exports = { checkPost, FORBIDDEN, SECRETS };
