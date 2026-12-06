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
  "body": "caption text",
  "thread_parts": [],
  "media": [{ "type": "image|video", "url_or_path": "...", "alt_text": "...", "caption": "..." }],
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

## Acceptance criteria

- Given a brief, produces valid per-platform drafts with sources + disclosure + correct limits.
- Nothing publishes without `approved`.
- Schema validated; honest; no fabrication in spot checks; media has alt text; no secrets.

## OpenCode notes

- Implement as a custom agent + skills + tools; call via CLI/SDK/server; per-agent model; MCP for retrieval/publishing; human-approval outside model. Re-verify current docs. See [`appendix-opencode.md`](appendix-opencode.md).

## Compliance notes

- Honesty; AI disclosure; synthetic-media rules; no fabrication; source citations; no spam; platform limits; rights/licensing; PII; human review. See [`appendix-compliance.md`](appendix-compliance.md).

## Next

Phase 5 — Distribution ([`phase-5-distribution.md`](phase-5-distribution.md)).
