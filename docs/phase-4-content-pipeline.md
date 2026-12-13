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
7. **Human review before publishing.** Show draft + sources + disclosure + target. The local status is `draft → in_review`; approval, scheduling and publishing happen in **Postiz**. The local store never approves or schedules. Editable until the Postiz handoff.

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
  "status": "draft|in_review",
  "postiz_post_id": null
}
```

## Deliverables

- Pipeline (CLI/app), per-platform templates, compliance check, approval queue, post-object store, media generation hooks, audit log.

## Built so far (2026-12-07) — scaffold

| Target | File | State |
|---|---|---|
| Post-object store | `tools/store.js` | SQLite (`node:sqlite`, no deps); `posts` + `audit_log`; unique `idempotency_key` |
| Status machine | `tools/store.js` | `draft ↔ in_review`; illegal jumps refused; approval/scheduling are Postiz's |
| Handoff guard | `tools/store.js` | `recordPush` requires `in_review`, a passing check, `source_refs`, and no earlier `postiz_post_id`; edits clear the check |
| Compliance check | `tools/compliance.js` | Schema, disclosure, alt text, forbidden phrases, secrets; **citations verified against `chunks.jsonl`** |
| Platform limits | `data/platforms/youtube.json` + `tools/compliance.js` | **Verified 2026-12-07:** title ≤ 100 chars, description ≤ 5,000, no `<`/`>`, hashtags ≤ 60, video ≤ 180 s and square/vertical. Hashtag policy = platform max only (owner, 2026-12-07) |
| Brief | `tools/pipeline.js brief` | Writes `data/briefs/YYYY-MM-DD-slug.md` + BM25 preview + next command |
| Ingest | `tools/pipeline.js ingest` | Validates one agent JSON draft, stores it as `draft`, records the check |
| Review queue | `tools/pipeline.js list/show/submit/send-back` | CLI only; every change needs `--by` and is audited |
| Postiz handoff | `tools/postiz.js` | Uploads the MP4 and creates a Postiz **draft**; dry run + kill switch; `postiz_post_id` recorded |
| Tests | `tools/test-pipeline.js`, `tools/test-postiz.js`, `tools/test-mpt.js` | 33 + 23 + 8 in-memory checks; never touch `posts.db` or the network |
| Platform templates | — | Still YouTube Shorts only |
| Media generation | — | **Decided 2026-12-07: paid AI media.** Blocked on a Console credential; nothing generated yet. See below |
| Hero draft | `data/briefs/2026-12-07-air-hunger-short.draft.json` | Ingested as `short-20261207-air-hunger`; passes checks with one expected warning (`duration_unknown`) |
| Publishing | `tools/postiz.js` | Creates a Postiz draft only; **Postiz** approves, schedules and publishes |

Honest limits: compliance is structural, not a quality or medical score; media **file** limits
(size, codec, resolution) cannot be checked until a real video exists; the store is local SQLite
(no concurrency/backup story yet); `node:sqlite` is experimental on Node 22. Platform numbers come
from a dated config and should be re-verified before publishing. See `data/store/README.md`.

## Media generation decision (2026-12-07)

**Owner decision: use paid AI models for media; do not build the local assembly pipeline.**

What was tried first, and what it returned:

| Attempt | Model | Result |
|---|---|---|
| Still frame | `opencode/grok-imagine-image-2.0` | **Failed** — `Invalid credential` |
| 5 s clip, 480p, 9:16 | `opencode/grok-imagine-video-1.5` | **Failed** — `Missing API key` |

Cause, from `opencode auth list`: only **OpenCode Go** is connected. Go covers chat, decision
and embedding models; **image and video models are Console pay-as-you-go** and need a Console
account with credit. This is the same open item as "OpenCode plan verification" in `AGENTS.md`.

Image prices read from the Console docs (2026-12-07): Grok Imagine Image 2.0 **$0.04/image**;
Nano Banana 2.1 **~$0.034 / $0.050 / $0.113** per 1K / 2K / 4K; GPT Image 2.5 Sunburst
**$1.00/image**. **Video pricing is not published on the Console docs page**, so the per-clip
cost is unknown until it is checked in the console; do not quote a number for it.

Config facts that matter before spending:

- Image models are **not** selectable in `/models`. `generate_image` is experimental and needs
  `experimental.image_generate.model` in `opencode.json`; `opencode/<model-id>` does not select them.
- No video-generation config key is verified in the docs; confirm against the live tool rather
  than guessing one.

Local assembly was prototyped before the decision and then dropped by the owner: Node-generated
PPM frames → ffmpeg produced a 4.000 s, 24 fps, 360×640 H.264 file (22 KB) on 2026-12-07.
ffmpeg 9.0.2 and ffprobe are installed (freetype, libass, x264, flite), and Windows SAPI has
David and Zira. **Nothing from that prototype was committed to the repo**, and no
`tools/media.js` exists. Recorded here so the option is not re-proposed as new.

## Acceptance criteria

- Given a brief, produces valid per-platform drafts with sources + disclosure + correct limits.
  → **Mostly met:** `brief` + the `content-writer` agent produce drafts, and the checker enforces
  sources, disclosure, schema, title/description/hashtag limits and Short duration/aspect from the
  dated config. Media file size/codec/resolution remain Phase 5 preflight.
- Nothing publishes without approval. → **Split:** the local store stops at `in_review` and
  cannot approve, schedule or publish; `tools/postiz.js` only creates a Postiz draft.
  Approval and scheduling happen in Postiz.
- Schema validated; honest; no fabrication in spot checks; media has alt text; no secrets.
  → **Structure/citations:** yes (unknown chunk IDs and mismatched refs are rejected).
  **Factuality/tone:** not checked; human review still required (in Postiz).

## OpenCode notes

- Implement as a custom agent + skills + tools; call via CLI/SDK/server; per-agent model; MCP for retrieval/publishing; human-approval outside model. Re-verify current docs. See [`appendix-opencode.md`](appendix-opencode.md).

## Compliance notes

- Honesty; AI disclosure; synthetic-media rules; no fabrication; source citations; no spam; platform limits; rights/licensing; PII; human review. See [`appendix-compliance.md`](appendix-compliance.md).

## Next

**Immediate:** connect an OpenCode **Console** account with credit (not Go), then set
`experimental.image_generate.model`, generate one Lite test clip, and preflight it with
`ffprobe`. The hero draft is already ingested: `short-20261207-air-hunger`.

Phase 5 — Distribution ([`phase-5-distribution.md`](phase-5-distribution.md)) — needs a real
video file plus the YouTube account/API verification.
