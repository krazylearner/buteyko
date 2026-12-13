# Appendix — Social platform distribution

> **No single universal "post everywhere" API.** Most platforms require a **business/creator account**, app creation, **app review/approval**, **OAuth**, honor **rate limits**, have **bot/spam** policies, **content** policies, **media** rules, and increasingly **AI-content disclosure**. **Policies/pricing/APIs change; verify each platform's current docs.** My knowledge has a cutoff. This is not legal advice.

## Distribution approaches

- **Scheduler product (least code):** **Buffer / Hootsuite / Later** + API; push approved drafts. Keep approval upstream.
- **Open-source scheduler (self-host):** **n8n**; open-source social scheduler (e.g., **Postiz** — **verify current repo/name**).
- **Automation:** **n8n / Zapier / Make**.
- **Own adapters (most control):** one module per platform on **official APIs** + queue.
- **MCP:** social/scheduler **MCP** server via OpenCode.
- **Hybrid:** own pipeline → scheduler.

**Recommendation:** start **one platform via official API** end-to-end; then scale.

## Per-platform table (verify current docs)

| Platform | API (verify) | Account | Key notes |
|---|---|---|---|
| **X / Twitter** | X API v2 (`tweets`), OAuth 2.0 | X account | **Paid tier** for posting; rate limits; **spam/bot** + **AI** policy; char limit |
| **LinkedIn** | Share on LinkedIn / Community Management | member/org page | OAuth; **app review**; org needs admin; no spam |
| **Facebook Pages** | Meta **Graph API** | Page | Page token; **app review** `pages_manage_posts`; link handling |
| **Instagram** | Meta Graph / Instagram API (FB Login) | **Business/Creator** linked to Page | **container → publish**; media **public URL**; **app review**; **AI disclosure**; Reels; rate limits |
| **Threads** | Threads API (Meta) | Threads + IG | container → publish; token; rate limits |
| **TikTok** | **Content Posting API** | TikTok account | **app review**; **unaudited → private-only**; video; **AI disclosure**; rate limits |
| **YouTube** | YouTube Data API v3 | Google/YouTube | OAuth; **quota**; upload; **AI label**; category/lang; community rules |
| **Bluesky** | **AT Protocol** (`app.bsky`) | Bluesky | **app passwords**; open; rate limits |
| **Mastodon** | Mastodon API | instance account | per-instance token; federation |
| **Reddit** | Reddit API | Reddit | **approval** for commercial/data; subreddit **self-promo**; **bot** policy |
| **Pinterest** | Pinterest API | Business | app review; board/pin rules |
| **Telegram** | **Bot API** | bot + channel | easy; no review; channel rules |
| **Discord** | **Webhooks** / Bot | server | server rules; webhook URLs are secrets |
| **Slack** | Web API / webhooks | workspace | admin scope; channel rules |

## YouTube limits (verified 2026-12-07)

Recorded with source URLs in [`data/platforms/youtube.json`](../data/platforms/youtube.json); the
checker enforces them and warns when the file is older than 180 days.

| Item | Verified limit | Source |
|---|---|---|
| Title | 100 characters, no `<` or `>` | `support.google.com/youtube/answer/57404`, Data API `videos` |
| Description | 5,000 characters, no `<` or `>` | same |
| Hashtags | 60; above that **all** hashtags are ignored. Only the first 3 appear by the title | `support.google.com/youtube/answer/6390658` |
| Shorts | up to 180 s, square or vertical (uploads on/after 2024-10-15) | `support.google.com/youtube/answer/15424877` |

Not covered here: account/app-approval status, OAuth scopes, quota limits, and media-file rules
(size, codec, resolution) — all still to verify before Phase 5. Hashtag policy is **platform max
only** (owner, 2026-12-07): no brand-side cap.

## Publishing mechanics

> **Project note (2026-12-13):** these mechanics are **implemented by self-hosted Postiz**, not
> by this repo. Kept here as platform reference; `docs/phase-5-distribution.md` records the split.

- **Media first** (binary or **public URL**); Instagram/Threads **two-step create container → publish**; carousels; **alt text**; captions; video **processing wait**; thumbnails; synthetic-media labeling.
- **Idempotency / exactly-once:** `idempotency_key`; store `post_id`; check before retry; safe retries + backoff; queue + worker; **no double-post**.
- **Rate limits:** per platform/account; backoff; jitter; `Retry-After`; spread; no flooding; per-platform cooldowns.
- **Errors:** partial per-platform; `failed` + reason; retry-safe; audit log; **don't blindly retry creates**.
- **Auth/secrets:** OAuth; **token refresh**; **env/secret manager; never commit**; least privilege; **app review**.
- **Record:** `post_id`, `published_url`, `published_at`, platform response, `status`.
- **Human gate + safety:** only `approved`; **dry-run**; **kill switch**; per-platform disable; **retraction/delete where allowed**; know reversibility.

## Analytics feedback

- Pull per-post metrics (impressions, likes, replies, shares, clicks, follows, conversions) → store → improve templates + feed back into **RAG/fine-tune**; **honest metrics; no causation from noise**. 

## AI disclosure + compliance reminders

- Label **AI-generated** content + **synthetic media** per platform + law; no fabricated facts/quotes/testimonials; no spam/engagement manipulation; respect ToS + app review + rate limits; rights/licensing on media + content; privacy; verify jurisdiction. See [`appendix-compliance.md`](appendix-compliance.md). 
