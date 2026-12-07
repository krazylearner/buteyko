# Phase 4 — Content pipeline

**Goal:** A repeatable pipeline: **brief → retrieve → draft per platform → compliance check → human approval → store** a structured **post object**. Include media. CLI first; UI later. No auto-publishing yet.

---

## Objective

Turn your trained/RAG agent into a **content engine** producing review-ready, platform-correct, honest drafts with provenance, ready for Phase 5 distribution.

## Why

Quality + safety come from structure: consistent templates, source citations, compliance checks, and a **human gate** before anything is sent. A structured post object makes publishing reliable and auditable.

## Inputs

- Phase 2 agent (+ optional Phase 3 model) + RAG.
- Platform templates + brand rules + AI-disclosure policy.
- Phase 0 brief + cadence + platforms.

## Steps

### A. Brief
1. Per piece: **topic, angle, audience, platform, goal, length, tone, keywords, CTA, owned source material, anything forbidden, target `scheduled_at`.**

### B. Retrieve
2. Pull relevant RAG chunks (with citations); **facts from your sources**; instruct "if not in sources, say so / don't invent." Keep `source_refs[]`.

### C. Draft per platform
3. Generate **platform-specific** drafts using templates + correct limits:
   - **X/Twitter:** single post or **thread** (split correctly; char limit; links/mentions; hashtags policy).
   - **LinkedIn:** long-form; hook; spacing; professional tone; tags.
   - **Instagram:** caption + image idea + **alt text** + hashtags; Reels script; carousel slides.
   - **Facebook:** page post; link handling.
   - **TikTok / Reels / YouTube Shorts:** hook; on-screen text; voiceover script; duration; captions.
   - **YouTube:** title; description; tags; chapters; thumbnail idea; script.
   - **Threads / Bluesky / Mastodon:** length + format.
   - **Reddit:** subreddit fit; no spam; flair; self-promo rules.
   - **Pinterest:** pin title/description + image.
   - **Telegram/Discord/Slack:** formatting rules.
4. Produce **variants** (hook options, lengths, tones) for human choice where useful. Keep **honest**: no fabricated stats/quotes; attribute; no deceptive framing.

### D. Media
5. Optional media: **image** (local Stable Diffusion/Flux or image API), **video** (assemble with **FFmpeg**; AI video API), **TTS voiceover**, **captions**, **alt text**, **thumbnails**. Brand-consistent. Respect **rights** (no likeness/music you can't use) + **AI synthetic-media disclosure**. Provide fallbacks if a platform needs a **publicly reachable media URL**.

### E. Compliance check
6. Automated + human checks: no fabrication; sources; claims safe; **AI disclosure**; no spam; no banned topics; character limits; **schema validity**; no PII/secrets. Flag, don't silently fix facts.

### F. Approval queue
7. **Human approval before publishing.** Show draft + sources + disclosure + target + time. `status`: `draft → in_review → approved → scheduled → published / failed`. `approved_by`. Editable. Nothing publishes without approval (Phase 5 respects `status=approved`).

### G. Store
8. Persist **post object** in DB; audit log; dedupe; idempotency key. 

## Structured post object (example shape)

> Implemented for YouTube Shorts in `.opencode/skills/draft-youtube-short/references/output-schema.md`. That skill emits this shape with a readable `id` (e.g. `short-20261204-slug`) instead of a UUID; Phase 4 may switch to UUIDs when a store exists.

```json
{
  "id": "uuid",
  "idempotency_key": "platform:topic:date:variant",
  "platform": "instagram",
  "account_id": "...",
  "title": "upload title (YouTube); null elsewhere",
  "description": "upload description (YouTube); null elsewhere",
  "body": "caption text",
  "thread_parts": [],
  "media": [{ "type": "image|video", "url_or_path": "...", "duration_seconds": null, "aspect_ratio": "9:16", "alt_text": "...", "caption": "..." }],
  "hashtags": [],
  "cta": "...",
  "link": "...",
  "source_refs": [{ "title": "...", "url_or_path": "...", "chunk_id": "..." }],
  "ai_disclosure": true,
  "disclosure_text": "...",
  "scheduled_at": "ISO-8601",
  "status": "draft|in_review|approved|scheduled|published|failed",
  "approved_by": "...",
  "post_id": null,
  "published_url": null,
  "metrics": {}
}
```

## Deliverables

- Pipeline (CLI/app), per-platform templates, compliance check, approval queue, post-object store, media generation hooks, audit log.

## Built so far (2026-12-07) — scaffold

| Target | File | State |
|---|---|---|
| Post-object store | `tools/store.js` | SQLite (`node:sqlite`, no deps); `posts` + `audit_log`; unique `idempotency_key` |
| Status machine | `tools/store.js` | `draft → in_review → approved → scheduled → published/failed`; illegal jumps refused |
| Approval gate | `tools/store.js` | `approved` requires a passing check **and** non-empty `source_refs`; edits clear the check |
| Compliance check | `tools/compliance.js` | Schema, disclosure, alt text, forbidden phrases, secrets; **citations verified against `chunks.jsonl`** |
| Platform limits | `data/platforms/youtube.json` + `tools/compliance.js` | **Verified 2026-12-07:** title ≤ 100 chars, description ≤ 5,000, no `<`/`>`, hashtags ≤ 60, video ≤ 180 s and square/vertical. Hashtag policy = platform max only (owner, 2026-12-07) |
| Brief | `tools/pipeline.js brief` | Writes `data/briefs/YYYY-MM-DD-slug.md` + BM25 preview + next command |
| Ingest | `tools/pipeline.js ingest` | Validates one agent JSON draft, stores it as `draft`, records the check |
| Review queue | `tools/pipeline.js list/show/submit/approve/send-back` | CLI only; every change needs `--by` and is audited |
| Scheduling record | `tools/pipeline.js schedule/unschedule` | Stores `scheduled_at`; **no worker fires it** |
| Tests | `tools/test-pipeline.js` | 20 in-memory checks; never touches `posts.db` |
| Platform templates | — | Still YouTube Shorts only |
| Media generation | — | Not started |
| Publishing | — | **Not implemented**; Phase 5 reads `status='approved'` |

Honest limits: compliance is structural, not a quality or medical score; media **file** limits
(size, codec, resolution) cannot be checked until a real video exists; the store is local SQLite
(no concurrency/backup story yet); `node:sqlite` is experimental on Node 22. Platform numbers come
from a dated config and should be re-verified before publishing. See `data/store/README.md`.

## Acceptance criteria

- Given a brief, produces valid per-platform drafts with sources + disclosure + correct limits.
  → **Mostly met:** `brief` + the `content-writer` agent produce drafts, and the checker enforces
  sources, disclosure, schema, title/description/hashtag limits and Short duration/aspect from the
  dated config. Media file size/codec/resolution remain Phase 5 preflight.
- Nothing publishes without `approved`. → **Holds in the store** (approval needs a passing check;
  no publishing code exists). Enforcement at the distribution layer is Phase 5.
- Schema validated; honest; no fabrication in spot checks; media has alt text; no secrets.
  → **Structure/citations:** yes (unknown chunk IDs and mismatched refs are rejected).
  **Factuality/tone:** not checked; human review still required.

## OpenCode notes

- Implement as a custom agent + skills + tools; call via CLI/SDK/server; per-agent model; MCP for retrieval/publishing; human-approval outside model. Re-verify current docs. See [`appendix-opencode.md`](appendix-opencode.md).

## Compliance notes

- Honesty; AI disclosure; synthetic-media rules; no fabrication; source citations; no spam; platform limits; rights/licensing; PII; human review. See [`appendix-compliance.md`](appendix-compliance.md).

## Next

Phase 5 — Distribution ([`phase-5-distribution.md`](phase-5-distribution.md)).
