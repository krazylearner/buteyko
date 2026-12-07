// Phase 4: shared post-object schema constants and small helpers.
//
// One source of truth for the field list, status flow and disclosure lines used by
// tools/store.js, tools/compliance.js and tools/pipeline.js. Mirrors
// docs/phase-4-content-pipeline.md and
// .opencode/skills/draft-youtube-short/references/output-schema.md.
//
// Changing the post shape means changing this file AND the two docs above.

const DISCLAIMER = 'For education only — not medical advice.';
const AI_DISCLOSURE =
  'Made with AI assistance and reviewed by a human. For education only — not medical advice.';

const STATUSES = ['draft', 'in_review', 'approved', 'scheduled', 'published', 'failed'];

// Only these moves are legal. Publishing itself is Phase 5; `published` is here so a
// distribution adapter can record the real result and this store can audit it.
const TRANSITIONS = {
  draft: ['in_review'],
  in_review: ['draft', 'approved'],
  approved: ['in_review', 'scheduled'],
  scheduled: ['approved', 'published', 'failed'],
  published: [],
  failed: ['approved', 'scheduled'],
};

// The fixed post-object shape. Unknown keys are rejected rather than silently kept.
const POST_FIELDS = [
  'id',
  'idempotency_key',
  'platform',
  'account_id',
  'title',
  'description',
  'body',
  'thread_parts',
  'media',
  'hashtags',
  'cta',
  'link',
  'source_refs',
  'ai_disclosure',
  'disclosure_text',
  'scheduled_at',
  'status',
  'approved_by',
  'post_id',
  'published_url',
  'metrics',
];

// Fields a human may change through `pipeline update`. Status is changed only by
// `transition()` so the audit log stays complete.
const EDITABLE_FIELDS = new Set([
  'account_id',
  'title',
  'description',
  'body',
  'thread_parts',
  'media',
  'hashtags',
  'cta',
  'link',
  'source_refs',
  'ai_disclosure',
  'disclosure_text',
  'scheduled_at',
]);

const MEDIA_TYPES = ['image', 'video'];

// Phase 5 starts with YouTube Shorts. Add platforms only when their adapter and
// template exist; do not imply support that is not built.
const SUPPORTED_PLATFORMS = ['youtube'];

const DEFAULTS = {
  account_id: null,
  title: null,
  description: null,
  thread_parts: [],
  media: [],
  hashtags: [],
  cta: null,
  link: null,
  source_refs: [],
  ai_disclosure: true,
  disclosure_text: null,
  scheduled_at: null,
  status: 'draft',
  approved_by: null,
  post_id: null,
  published_url: null,
  metrics: {},
};

// Fill optional fields with schema defaults; required fields are left alone so the
// compliance checker can report them missing.
function normalizePost(input) {
  const post = { ...input };
  for (const [key, value] of Object.entries(DEFAULTS)) {
    if (post[key] === undefined) post[key] = Array.isArray(value) ? [] : value && typeof value === 'object' ? {} : value;
  }
  return post;
}

function extractJson(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}

function slugify(text) {
  return String(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'untitled';
}

module.exports = {
  DISCLAIMER,
  AI_DISCLOSURE,
  STATUSES,
  TRANSITIONS,
  POST_FIELDS,
  EDITABLE_FIELDS,
  MEDIA_TYPES,
  SUPPORTED_PLATFORMS,
  normalizePost,
  extractJson,
  slugify,
};
