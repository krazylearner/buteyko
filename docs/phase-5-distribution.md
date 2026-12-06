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
