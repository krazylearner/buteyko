// Phase 4: content-pipeline CLI (scaffold).
//
//   brief     write a brief file (topic, audience, sources, retrieval preview)
//   ingest    validate one agent-produced JSON draft and store it as status=draft
//   list      list stored posts
//   show      show one post, its compliance result and audit trail
//   update    edit a draft/in-review post (clears its check result)
//   check     re-run deterministic compliance checks and record them
//   submit    draft -> in_review
//   approve   in_review -> approved (requires a passing check and --by)
//   send-back in_review/approved -> draft/in_review (reopen for edits)
//   schedule  approved -> scheduled (requires --at)
//   unschedule scheduled -> approved
//   stats     counts by status
//   audit     full audit trail for one post
//
// NOT here: drafting (the `content-writer` agent does that), media generation,
// publishing, scheduling workers. Nothing in this file contacts a platform or model.
//
// Usage: node tools/pipeline.js <command> [options]   (see --help)

const fs = require('fs');
const path = require('path');
const { createStore } = require('./store');
const { checkPost } = require('./compliance');
const { extractJson, slugify } = require('./post-schema');
const { search, loadChunks } = require('./retrieve');
const { loadPlatformConfig } = require('./platforms');

const ROOT = path.join(__dirname, '..');
const BRIEFS_DIR = path.join(ROOT, 'data', 'briefs');
const argv = process.argv.slice(2);

function usage() {
  console.log(`Phase 4 pipeline scaffold — drafts only, nothing is published.

  brief    --topic "..." [--angle "..."] [--notes "..."] [--no-retrieve] [--force]
  ingest   <draft.json | -> [--actor NAME]
  list     [--status STATUS] [--platform PLATFORM]
  show     <id> [--json]
  update   <id> --file <patch.json> [--actor NAME]
  check    <id> [--actor NAME]
  submit   <id> --by NAME
  approve  <id> --by NAME [--note "..."]
  send-back <id> --by NAME [--note "..."]
  schedule <id> --at "2026-12-10T09:00" --by NAME [--note "..."]
  unschedule <id> --by NAME
  stats
  audit    <id>

Status flow: draft -> in_review -> approved -> scheduled -> published/failed
Exit codes: 0 ok, 1 error. Set BUTEYKO_DB to override data/store/posts.db.`);
}

function flag(name) {
  const index = argv.indexOf(`--${name}`);
  if (index === -1) return undefined;
  const next = argv[index + 1];
  if (next === undefined || next.startsWith('--')) return true;
  return next;
}

function has(name) {
  return argv.includes(`--${name}`);
}

function positional() {
  return argv.slice(1).filter((value, index, all) => {
    if (value.startsWith('--')) return false;
    const previous = all[index - 1];
    return !(previous && previous.startsWith('--'));
  });
}

function actorOrThrow(name = 'actor') {
  const value = flag(name);
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`--${name} "Your Name" is required for a status change`);
  }
  return value.trim();
}

function printChecks(checks) {
  if (!checks) {
    console.log('COMPLIANCE   no check recorded');
    return;
  }
  console.log(`COMPLIANCE   ${checks.ok ? 'pass' : 'FAIL'}  (${checks.checked_at})`);
  for (const error of checks.errors || []) console.log(`  ERROR [${error.code}] ${error.message}`);
  for (const warning of checks.warnings || []) console.log(`  warn  [${warning.code}] ${warning.message}`);
}

function commandIngest() {
  const target = positional()[0] || flag('file');
  if (!target) throw new Error('usage: pipeline ingest <draft.json | ->');
  const raw = target === '-' ? fs.readFileSync(0, 'utf8') : fs.readFileSync(path.resolve(String(target)), 'utf8');

  let post;
  try {
    post = JSON.parse(raw);
  } catch {
    post = extractJson(raw);
  }
  if (!post || typeof post !== 'object' || Array.isArray(post)) {
    throw new Error('could not find a JSON post object in the input');
  }

  const checks = checkPost(post, { requireDraft: true });
  printChecks(checks);

  if (!checks.ok) {
    console.log('\nNot stored. Fix the errors above, then ingest again.');
    process.exitCode = 1;
    return;
  }

  const store = createStore();
  const { post: saved, created } = store.createPost(post, { actor: flag('actor') || 'human' });
  if (!created) {
    console.log(`\nAlready stored (idempotent replay): ${saved.id} is ${saved.status}.`);
    store.close();
    return;
  }
  store.recordChecks(saved.id, checks, { actor: 'compliance' });
  store.close();
  console.log(`\nStored ${saved.id} as ${saved.status}. Next: node tools/pipeline.js submit ${saved.id} --by "Your Name"`);
}

function commandBrief() {
  const topic = flag('topic') || positional()[0];
  if (typeof topic !== 'string' || !topic.trim()) {
    throw new Error('usage: pipeline brief --topic "..."');
  }
  const date = new Date().toISOString().slice(0, 10);
  const slug = slugify(topic);
  const file = path.join(BRIEFS_DIR, `${date}-${slug}.md`);
  if (fs.existsSync(file) && !has('force')) {
    throw new Error(`${path.relative(ROOT, file)} already exists; pass --force to overwrite`);
  }

  const angle = flag('angle');
  const notes = flag('notes');
  const platformConfig = loadPlatformConfig('youtube');
  const limits = platformConfig ? platformConfig.limits : null;
  const limitLine = (label, value) =>
    limits ? `- **${label}:** ${value} (verified ${platformConfig.verified_at})` : `- **${label}:** ${value}`;
  const max = (key) => (limits ? limits[key] : 'TODO');

  let context = '';
  if (!has('no-retrieve')) {
    const hits = search(loadChunks(), topic, 5);
    if (!hits.length) {
      context = 'No lexical matches. Say "not in my sources" rather than inventing a claim.\n';
    } else {
      context = hits
        .map((hit, index) => {
          const chunk = hit.chunk;
          const snippet = chunk.text.replace(/\s+/g, ' ').slice(0, 300);
          return `${index + 1}. chunk_id=${chunk.id}\n   source_ref=${chunk.source_ref}\n   title=${chunk.title}\n   ${snippet}…`;
        })
        .join('\n\n');
    }
  }

  const content = `# Brief — ${topic}

- **Platform:** YouTube Shorts (one idea, 30–60 s).
- **Topic:** ${topic}
- **Angle:** ${typeof angle === 'string' ? angle : 'TODO — choose one clear idea'}
- **Audience:** English-speaking beginners; stress/anxiety-friendly framing.
- **Voice:** calm, gentle, reassuring; educational; personal/coaching.
- **Goal:** one useful, sourced idea; a gentle CTA.
- **Keywords:** (add if useful)
- **CTA:** TODO — e.g. "Try one quiet breath with me."
- **Forbidden:** fabricated facts/quotes/stats/testimonials; advice to stop or replace medication; fear/shame/hype.
${limitLine('Title (max chars)', max('title_chars_max'))}
${limitLine('Description (max chars)', max('description_chars_max'))}
${limitLine('Hashtags (max, platform only)', max('hashtags_max'))}
${limitLine('Video (max seconds, square/vertical)', max('shorts_duration_seconds_max'))}
- **Script (body):** spoken 30–60 s; not a YouTube character-limited field.
- **Required lines:** "${'For education only — not medical advice.'}" in the body and description; AI disclosure in disclosure_text.
- **Scheduled at:** null (the human sets this at approval time).
- **Owner notes:** ${typeof notes === 'string' ? notes : '—'}

## Retrieved context (BM25 lexical baseline — not semantic)

${context || 'Skipped (--no-retrieve).'}

## Next step

\`\`\`
opencode run --agent content-writer "Draft one YouTube Short for the brief in ${path.relative(ROOT, file)}. Follow the draft-youtube-short skill and return only the JSON post object."
node tools/pipeline.js ingest <saved-draft.json>
\`\`\`
`;

  fs.mkdirSync(BRIEFS_DIR, { recursive: true });
  fs.writeFileSync(file, content, 'utf8');
  console.log(`Wrote ${path.relative(ROOT, file)}`);
  console.log('Next: run the content-writer agent, save its JSON, then `node tools/pipeline.js ingest <file>`.');
}

function commandList() {
  const store = createStore();
  const posts = store.listPosts({
    status: typeof flag('status') === 'string' ? flag('status') : undefined,
    platform: typeof flag('platform') === 'string' ? flag('platform') : undefined,
  });
  store.close();
  if (!posts.length) {
    console.log('No posts stored.');
    return;
  }
  console.log('| id | status | platform | updated | body |');
  console.log('|---|---|---|---|---|');
  for (const post of posts) {
    const body = post.body.replace(/\s+/g, ' ').slice(0, 60);
    console.log(`| ${post.id} | ${post.status} | ${post.platform} | ${post.updated_at || ''} | ${body}${post.body.length > 60 ? '…' : ''} |`);
  }
}

function commandShow() {
  const id = positional()[0];
  if (!id) throw new Error('usage: pipeline show <id>');
  const store = createStore();
  const post = store.getPost(id);
  if (!post) throw new Error(`no post with id "${id}"`);
  const checks = store.getChecks(id);
  const audit = store.auditFor(id);
  store.close();

  if (has('json')) {
    console.log(JSON.stringify(post, null, 2));
    return;
  }

  console.log(`id              ${post.id}`);
  console.log(`status          ${post.status}`);
  console.log(`platform        ${post.platform}`);
  console.log(`idempotency_key ${post.idempotency_key}`);
  console.log(`approved_by     ${post.approved_by || '—'}`);
  console.log(`scheduled_at    ${post.scheduled_at || '—'}`);
  console.log(`title           ${post.title ? `${[...post.title].length} chars — ${post.title}` : '—'}`);
  console.log(`description     ${post.description ? `${[...post.description].length} chars` : '—'}`);
  console.log(`sources         ${post.source_refs.map((ref) => ref.chunk_id).join(', ') || '—'}`);
  console.log(`media           ${post.media.length}`);
  console.log(`hashtags        ${post.hashtags.length}`);
  console.log(`body            ${post.body.length} chars`);
  printChecks(checks);
  console.log('\nAudit:');
  for (const row of audit) {
    const move = row.from_status ? `${row.from_status} → ${row.to_status}` : row.to_status || '';
    console.log(`  #${row.seq} ${row.created_at} ${row.action} ${move} by ${row.actor}${row.note ? ` (${row.note})` : ''}`);
  }
}

function commandUpdate() {
  const id = positional()[0];
  const file = flag('file');
  if (!id || typeof file !== 'string') throw new Error('usage: pipeline update <id> --file <patch.json>');
  const patch = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'));
  const store = createStore();
  const post = store.updatePost(id, patch, { actor: flag('actor') || 'human' });
  store.close();
  console.log(`Updated ${post.id}. Compliance result cleared — run \`node tools/pipeline.js check ${post.id}\` before approval.`);
}

function commandCheck() {
  const id = positional()[0];
  if (!id) throw new Error('usage: pipeline check <id>');
  const store = createStore();
  const post = store.getPost(id);
  if (!post) throw new Error(`no post with id "${id}"`);
  const checks = checkPost(post);
  store.recordChecks(id, checks, { actor: flag('actor') || 'compliance' });
  store.close();
  printChecks(checks);
  if (!checks.ok) process.exitCode = 1;
}

function commandTransition() {
  const id = positional()[0];
  if (!id) throw new Error(`usage: pipeline ${argv[0]} <id> ...`);

  const store = createStore();
  const current = store.getPost(id);
  if (!current) throw new Error(`no post with id "${id}"`);

  let to;
  const extras = {};
  if (argv[0] === 'submit') to = 'in_review';
  else if (argv[0] === 'approve') to = 'approved';
  else if (argv[0] === 'send-back') to = current.status === 'approved' ? 'in_review' : 'draft';
  else if (argv[0] === 'schedule') to = 'scheduled';
  else if (argv[0] === 'unschedule') to = 'approved';

  if (to === 'scheduled') {
    const at = flag('at');
    if (typeof at !== 'string') throw new Error('schedule requires --at "YYYY-MM-DDTHH:mm"');
    extras.scheduledAt = at;
  }
  if (to === 'approved' && argv[0] === 'unschedule') extras.scheduledAt = null;

  const note = typeof flag('note') === 'string' ? flag('note') : null;
  const post = store.transition(id, to, { actor: actorOrThrow('by'), note, ...extras });
  store.close();
  console.log(`${post.id}: ${current.status} → ${post.status} (by ${post.approved_by || flag('by')})`);
  if (to === 'scheduled') console.log(`scheduled_at ${post.scheduled_at}`);
  if (to === 'approved') console.log('Approved. Nothing publishes from here yet — Phase 5 adapter is not built.');
}

function commandStats() {
  const store = createStore();
  const stats = store.stats();
  store.close();
  console.log(`posts: ${stats.total}`);
  for (const [status, count] of Object.entries(stats.byStatus)) {
    console.log(`  ${status.padEnd(10)} ${count}`);
  }
}

function commandAudit() {
  const id = positional()[0];
  if (!id) throw new Error('usage: pipeline audit <id>');
  const store = createStore();
  const rows = store.auditFor(id);
  store.close();
  if (!rows.length) throw new Error(`no audit records for "${id}"`);
  console.log('| seq | time | action | from | to | actor | note |');
  console.log('|---|---|---|---|---|---|---|');
  for (const row of rows) {
    console.log(`| ${row.seq} | ${row.created_at} | ${row.action} | ${row.from_status || ''} | ${row.to_status || ''} | ${row.actor} | ${row.note || ''} |`);
  }
}

function main() {
  const command = argv[0];
  if (!command || command === '--help' || command === '-h' || command === 'help') {
    usage();
    return;
  }
  const commands = {
    brief: commandBrief,
    ingest: commandIngest,
    list: commandList,
    show: commandShow,
    update: commandUpdate,
    check: commandCheck,
    submit: commandTransition,
    approve: commandTransition,
    'send-back': commandTransition,
    schedule: commandTransition,
    unschedule: commandTransition,
    stats: commandStats,
    audit: commandAudit,
  };
  const handler = commands[command];
  if (!handler) {
    usage();
    throw new Error(`unknown command "${command}"`);
  }
  handler();
}

try {
  main();
} catch (error) {
  console.error(`Error: ${error.message}`);
  process.exitCode = 1;
}
