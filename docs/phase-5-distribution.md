# Phase 5 — Distribution

**Goal:** Publish approved post objects reliably. **Start with one platform end-to-end**, then add others. Choose **scheduler product** vs. **open-source scheduler** vs. **n8n** vs. **own adapter on official APIs**. Media, retries, **idempotency**, rate limits, record results, analytics.

---

## Objective

A distribution layer that takes `status=approved` posts and publishes to target platforms safely, exactly-once, within policy, recording `post_id` + metrics. 

## Why

Publishing is where irreversible, externally-visible actions happen. Reliability (no double-post, retries, idempotency, rate limits), policy compliance, and **human approval upstream** matter more than cleverness. There is **no single universal "post everywhere" API.**

## Inputs

- Approved post objects (Phase 4); platform accounts + OAuth/app approval; media; scheduler choice.

## Steps

### A. Choose distribution approach
1. **Option A — Scheduler product** (least code): **Buffer / Hootsuite / Later** + API; push approved drafts; it schedules. Keep your own approval upstream.
2. **Option B — Open-source scheduler** (self-host): **n8n**; or an open-source social scheduler (e.g., **Postiz** — **verify current repo/name**); connect official APIs; keep approval upstream.
3. **Option C — Own adapters** (most control): one module per platform on **official APIs**; a queue/worker. 
4. **Option D — Hybrid:** own pipeline → push to scheduler. 
5. **MCP:** if a social/scheduler **MCP server** exists, wire via OpenCode `mcp.servers`. 

**Recommendation:** start with **one platform via official API** end-to-end; then choose A/B for multi-platform scale.

### B. Platform reality check (verify each platform's *current* docs; policies change; my knowledge has a cutoff)

| Platform | API (verify) | Key requirements / notes |
|---|---|---|
| **X / Twitter** | X API v2 (`tweets`), OAuth 2.0 | **Paid tier** for posting; rate limits; **spam/bot** + **AI** policy |
| **LinkedIn** | Share on LinkedIn / Community Management | OAuth; **app review**; member vs. org pages |
| **Facebook Pages** | Meta **Graph API** | Page token; **app review** for `pages_manage_posts` |
| **Instagram** | Meta Graph / Instagram API (FB Login) | **Business/Creator**; **container → publish**; media **public URL**; app review; **AI disclosure**; Reels rules |
| **Threads** | Threads API (Meta) | Container → publish; token flow |
| **TikTok** | **Content Posting API** | **App review**; **unaudited → private-only**; video rules; **AI disclosure**; rate limits |
| **YouTube** | YouTube Data API v3 | OAuth; **quota**; upload; **AI label**; category/language; community rules |
| **Bluesky** | **AT Protocol** (`app.bsky`) | **App passwords**; open; rate limits |
| **Mastodon** | Mastodon API | Per-instance tokens; federation |
| **Reddit** | Reddit API | **Approval** for commercial; subreddit **self-promo**; **bot** policy |
| **Pinterest** | Pinterest API | Business; app review; board/pin rules |
| **Telegram** | **Bot API** | Channels; easy; no review |
| **Discord** | **Webhooks** / Bot | Server rules |
| **Slack** | Web API / webhooks | Workspace scope |

### C. Publishing mechanics
6. **Media first:** upload media (binary or public URL); many platforms require a reachable URL; Instagram/Threads two-step **create container → publish**; carousels; alt text; captions; video processing wait.
7. **Idempotency / exactly-once:** `idempotency_key`; store created `post_id`; check existing before retry; **don't double-post**; safe retries with backoff; queue + worker.
8. **Rate limits:** per-platform + per-account; backoff; jitter; respect `Retry-After`; spread posts; no flooding.
9. **Errors:** partial per-platform success; mark `failed` with reason; retry vs. give up; **never** retry a non-idempotent create blindly; keep audit log.
10. **Auth/secrets:** OAuth; token refresh; **store secrets in env/secret manager; never commit**; least privilege; app approval; `{env:...}`.
11. **Record:** `post_id`, `published_url`, `published_at`, platform response; store `status`.
12. **Human gate retained:** only publish `status=approved`; per-platform approval; easy **pause/kill switch** + **dry-run** mode.

### D. Analytics feedback
13. Pull engagement per post (impressions, likes, replies, shares, clicks, follows, conversions) → store → inform templates + feed learnings back into **RAG/fine-tune dataset** (Phase 6). **Honest metrics; no causation claims from noise.**

## Deliverables

- Distribution layer (scheduler config **or** adapters), per-platform modules, media upload, queue, retry/idempotency, rate-limit handling, audit log, **kill switch + dry-run**, secrets handling, analytics pull + storage. **One platform proven end-to-end first.**

## Acceptance criteria

- Approved post publishes exactly once; retry doesn't double-post; `post_id` recorded.
- Media handled per platform; alt text; public URL where needed.
- Rate limits + app review + auth respected; secrets not committed.
- Only `approved` publishes; **dry-run** + kill switch work.
- **No** platform ToS / AI-disclosure violations in your process.

## OpenCode notes

- Call publishing from your app or via **MCP**; keep **model generation** (OpenCode) separate from **side effects** (publishing); human approval outside the model. Re-verify docs. See [`appendix-opencode.md`](appendix-opencode.md), [`appendix-platforms.md`](appendix-platforms.md).

## Compliance notes

- **Platform ToS + automated-posting rules + app review + rate limits + no spam**; **AI disclosure / synthetic media**; **no fabrication**; **rights/licensing** on media + content; **privacy**; keep audit. See [`appendix-compliance.md`](appendix-compliance.md).

## Next

Phase 6 — Automate + learn ([`phase-6-automate-learn.md`](phase-6-automate-learn.md)).

---

## Media + publishing toolchain (owner decision, 2026-12-12)

**Decision:** use **MoneyPrinterTurbo** (MIT) to render Shorts, and **Upload-Post** for
publishing. This supersedes the 2026-12-07 "paid AI media only, local assembly dropped"
decision — the paid Console image/video models still fail with `Invalid credential` /
`Missing API key`, so no AI-generated visuals were ever produced.

### Verified (2026-12-12, from the upstream repository)

| Fact | Source |
|---|---|
| MIT licence | `LICENSE` |
| `--video-script` skips LLM script generation; `--video-aspect` accepts 9:16 / 16:9 / 1:1 | `cli.py` |
| Voice ids such as `en-US-AriaNeural` | `docs/voice-list.txt` |
| Min config: 4 cores / 4 GB RAM; GPU not required | `README.md` |
| MPT does **not** call YouTube directly — cross-posting goes through Upload-Post | `app/services/upload_post.py` |
| `POST {base}/api/upload` (multipart), `GET {base}/api/uploadposts/status?request_id=`, `Authorization: Apikey <key>` | `app/services/upload_post.py` |

### Trade-offs recorded, not hidden

1. **Account custody.** Upload-Post holds the connected YouTube account; we do not own
   the OAuth client. This is Option A (scheduler product) from *Steps → A*, chosen
   knowingly. Secrets stay in env vars; nothing is committed.
2. **Not official APIs.** `AGENTS.md` §6 prefers official APIs; a third-party publisher is
   the accepted exception here. Re-verify Upload-Post's current terms and data handling
   before the first real upload.
3. **Stock footage, not generated visuals.** Output is Pexels/Pixabay (or local) clips.
   That suits breathwork B-roll and avoids the AI-video credential problem.
4. **Edge TTS** is free and needs no key, but it is a Microsoft endpoint rather than a
   contracted service. Check this before a brand-bearing voice goes out.
5. **MPT's own auto-upload stays off.** Renders are exported and published only through
   `tools/publish.js`, so `approved → scheduled → published` and the compliance check
   stay in front of every post.

### Implemented on this branch (scaffold only)

- `tools/publish.js` — preflight + Upload-Post client; dry run by default; requires
  `BUTEYKO_PUBLISH_ENABLED=1`, `--confirm`, and a scheduled post. `store.recordPublish()`
  writes `post_id` / `published_url` and audits the result.
- `tools/mpt.js` — builds and optionally runs the MPT render command from the approved
  `body`; strips `UPLOAD_POST*` from the render environment.
- `tools/test-publish.js` — 22 tests, no network (injected HTTP).

**Not done, and not claimed:** MPT is not installed here (Python is 2.7 only; the desktop
build or Python 3.11 + `uv` is required), no Pexels key, no Upload-Post account, and no
real upload has ever run. The response shape of `results` is therefore still unverified.

