# Phase 4 store — local draft database

This folder holds the **local** post store and test fixture for the Phase 4 pipeline
scaffold. The database file is not committed.

```
data/store/
  posts.db                              created on first use (gitignored)
  fixtures/youtube-short-example.json   real agent draft used by the self-test
  README.md                             this file
```

`data/store/fixtures/youtube-short-example.json` is the `format-011` answer from
`data/eval/answers-baseline.jsonl` (the content-writer agent's own draft object). It is a
test fixture, not an approved or published post.

## What works

- **SQLite store** via Node's built-in `node:sqlite` — no npm dependencies, no network.
  Both `posts` and `audit_log` live in one file (`data/store/posts.db`).
- **Status machine:** `draft → in_review → approved → scheduled → published / failed`,
  with only documented moves allowed.
- **Approval guard:** a post cannot become `approved` unless a passing compliance check
  is on record and it has `source_refs`. Every status change requires an actor
  (`--by "Name"`), and every change is written to `audit_log`.
- **Idempotency:** `idempotency_key` is unique; re-ingesting the same draft returns the
  existing post instead of creating a duplicate.
- **Edits reset checks:** `update` is allowed only before approval and clears the stored
  check result, so a changed draft must be re-checked before approval.
- **Citation provenance checks:** every `source_refs[].chunk_id` must exist in
  `data/rag/chunks.jsonl` and its `url_or_path` must equal that chunk's `source_ref`
  exactly. Inline `data/raw/...#page=N` references in the body must be declared in
  `source_refs`. This catches invented or mismatched citations — it does not catch a
  correctly cited claim used in the wrong sentence.
- **Platform limits (verified, dated):** `data/platforms/youtube.json` records the numbers and
  source URLs checked on 2026-12-07. The checker enforces title ≤ 100 characters, description
  ≤ 5,000, no `<`/`>` in either, hashtags ≤ 60, and video ≤ 180 s with a square/vertical aspect.
  Hashtag policy is **platform max only** (owner decision 2026-12-07). A stale or missing limit
  file is reported, never guessed.
- **Brief helper:** `brief` writes a brief file with a BM25 retrieval preview and the
  next command to run.

## What is deliberately not here

- **No publishing** and no platform API calls. Phase 5 reads `status = 'approved'` rows.
- **No model calls.** Drafting stays with the `content-writer` agent.
- **No media generation/upload.**
- **No scheduling worker.** `scheduled_at` is recorded; nothing fires.
- **No media-file checks.** Text limits and the documented Short duration/aspect are enforced from
  `data/platforms/youtube.json`; file size, codec and resolution need a real video and belong to
  Phase 5 upload preflight.
- **No quality score.** Compliance checks cover structure, citations, disclosure, platform limits
  and a short forbidden-phrase list. Factual/medical correctness, tone and claim accuracy are
  not judged — a human still reviews before approval.

`node:sqlite` is experimental on Node 22; the CLI silences its one-off warning. Set
`BUTEYKO_KEEP_WARNINGS=1` to see it. The pipeline needs **Node >= 22.13** (`node:sqlite`
without the old `--experimental-sqlite` flag); `package.json` now declares that.

## Commands

```
node tools/pipeline.js brief --topic "..." [--angle "..."] [--no-retrieve]
node tools/pipeline.js ingest <draft.json | ->
node tools/pipeline.js list [--status STATUS]
node tools/pipeline.js show <id> [--json]
node tools/pipeline.js update <id> --file <patch.json>
node tools/pipeline.js check <id>
node tools/pipeline.js submit <id> --by "Name"
node tools/pipeline.js approve <id> --by "Name"
node tools/pipeline.js send-back <id> --by "Name"
node tools/pipeline.js schedule <id> --at "2026-12-10T09:00" --by "Name"
node tools/pipeline.js unschedule <id> --by "Name"
node tools/pipeline.js stats
node tools/pipeline.js audit <id>
```

Set `BUTEYKO_DB` to use a different database file.

## Tests

```
node tools/test-pipeline.js
```

Runs against an in-memory DB and the real chunk corpus: 31 checks covering the status
machine, approval guard, idempotency, edit-resets-check, audit log, in-place schema
migration, the compliance rules and the verified YouTube limits. It never touches `posts.db`.
