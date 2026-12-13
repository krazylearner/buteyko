# Phase 5 — Distribution

**Goal:** Publish approved post objects reliably. **Start with one platform end-to-end**, then add others. The distribution layer is **self-hosted Postiz** (owner decision, 2026-12-13): it owns approval, scheduling, publishing, retries, rate limits, analytics and the platform adapters. This repo keeps only the draft/compliance pipeline, the renderer, and a thin handoff that creates a Postiz **draft**.

---

## Distribution decision (2026-12-13): self-hosted Postiz

**Decision:** use **[Postiz](https://github.com/gitroomhq/postiz-app)** (AGPL-3.0, self-hosted) for approval, scheduling and publishing. It replaces the **Upload-Post** scaffold built on 2026-12-12.

### Why

| Reason | Detail |
|---|---|
| Removes third-party custody | Postiz runs on **our server**; the YouTube OAuth tokens live in our Postiz database, not a vendor's. |
| One system for scheduling + publishing | Calendar, approval, retries, rate limits, media upload and per-platform adapters already exist and are maintained upstream. |
| No duplicated code here | The local store no longer pretends to schedule or publish. |
| Multi-platform later | Postiz ships adapters for 30+ platforms, so adding a second platform is configuration, not a new local adapter. |
| Public API + webhooks | The handoff uses the documented `/api/public/v1` API; no screen-scraping. |

### Split of responsibilities

| Postiz owns | This repo keeps |
|---|---|
| Approval, scheduling, publishing, retries, rate limits | RAG retrieval, prompt/agent/skill, eval harness |
| Platform OAuth apps, token refresh, media upload | Deterministic compliance + citation checks against `chunks.jsonl` |
| Calendar, team comments, analytics, short links, RSS plugs, AI features | Verified YouTube limits and the draft store/audit log |
| Post `approved → scheduled → published/failed` state | MoneyPrinterTurbo rendering (`tools/mpt.js`) |
| | A `draft` handoff (`tools/postiz.js`) and its idempotency marker |

### Handoff contract (verified against the public docs, 2026-12-13)

- Self-hosted base URL: `https://{domain}/api/public/v1`.
- `POST {base}/upload` (multipart `file`, MIME `video/mp4`) → `{ id, path, status }`.
- `POST {base}/posts` with `type: "draft"`, `date`, `shortLink: false`, `tags: []` and one
  `posts[]` item → `[{ postId, integration }]`.
- `GET {base}/integrations` lists connected channels and their integration ids.
- Auth header is the API key verbatim: `Authorization: <key>` (no `Bearer`/`Apikey` prefix).
- YouTube settings: `__type: "youtube"`, `title`, `type` (public/unlisted/private),
  `selfDeclaredMadeForKids: "no"`, `tags[]`, `made_with_ai: true`.
- `made_with_ai: true` because the voice is synthetic (Edge TTS); owner rule is to disclose
  synthetic media. Re-verify if the voice/visual pipeline changes.

**Not verified against a live instance:** the exact behaviour/response shape for
`type: "draft"` (the OpenAPI schema marks `posts` required only when type is not draft) and
how Postiz handles a video attached to a draft. The first real push is a trial.

### What was removed from this repo (2026-12-13)

- `tools/publish.js` and `tools/test-publish.js` (Upload-Post client and its tests).
- Local `approve`, `schedule`, `unschedule` commands and the `scheduled`/`published`/`failed`
  statuses; `approved_by`, `post_id`, `published_url`, `metrics` columns and `recordPublish()`.
- `UPLOAD_POST_*` / `BUTEYKO_PUBLISH_ENABLED` environment variables.
- The local store now stops at `in_review`; `postiz_post_id` is the only handoff field.

The earlier Upload-Post decision remains below as history, marked superseded. It is not the
current plan.

### What still needs an owner action

1. `.env` now has `POSTIZ_API_URL` set to `https://postiz.aalpha.media/api/public/v1` and
   `POSTIZ_API_KEY` set (the key was pasted into `.env`; never commit it). **Still needed:
   `POSTIZ_INTEGRATION_ID`** — run `node tools/postiz.js probe` (after exporting the
   `.env` values) once a channel is connected.
2. The probe currently returns **no connected integrations** — connect the **YouTube** channel
   in Postiz first, then re-run the probe.
3. Create/approve the **YouTube OAuth app inside Postiz** and complete Google's verification;
   that app, not Upload-Post, now holds the channel.
4. Re-verify Postiz's current terms, AGPL obligations (running an unmodified instance as a
   service is distinct from modifying and serving it), and the platform's automated-posting
   and AI-disclosure rules before the first real publish.
5. Real B-roll still needs a `PEXELS_API_KEY` or a licensed local library (`tools/mpt.js`).

---


## Steps

### A. Choose distribution approach — decided

**Chosen: Option B, self-hosted Postiz** (2026-12-13). It owns approval, scheduling,
publishing and the platform adapters; this repo hands it a draft. The other options are
kept for history:

1. **Option A — Scheduler product:** Buffer / Hootsuite / Later + API.
2. **Option B — Open-source scheduler (self-host):** **Postiz** (chosen); n8n is the
   generic alternative.
3. **Option C — Own adapters:** one module per platform on official APIs; most control,
   most maintenance.
4. **Option D — Hybrid:** own pipeline → push to a scheduler.
5. **MCP:** Postiz ships an MCP server; not used here because the API handoff is auditable
   and runs outside the model.

**Note:** one platform end-to-end is still the rule. YouTube Shorts is the only platform
this repo builds templates for; Postiz's other adapters stay unused until then.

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

### C. Publishing mechanics — owned by Postiz

Postiz implements media upload, idempotency/retries, rate limits, error states, token
refresh and post-id recording. This repo does **not** rebuild them. What remains local:

6. **Media first:** upload the rendered MP4 as a Postiz draft (`tools/postiz.js`).
7. **Idempotency / exactly-once:** `postiz_post_id` is stored locally; a pushed post is
   refused a second time. A retry after an unconfirmed create must be reconciled in Postiz.
8. **Rate limits / errors / auth:** Postiz owns per-platform limits, token refresh and the
   `failed` state; secrets live in env vars and Postiz's own configuration.
9. **Record:** the local store keeps only `postiz_post_id`; `post_id`, `published_url`,
   `published_at` and metrics live in Postiz.
10. **Human gate retained:** the local store stops at `in_review`; a human approves and
    schedules **inside Postiz**. The handoff has a dry run by default and a kill switch.

### D. Analytics feedback

Postiz provides analytics. Phase 6 does not rebuild it; if metrics are needed for the eval
loop, pull them from Postiz's API later. **Honest metrics; no causation claims from noise.**

## Deliverables

- A configured self-hosted Postiz instance (approval, scheduling, publishing, analytics).
- The local handoff: `tools/postiz.js` (upload + draft, dry run, kill switch, idempotency).
- A local store that stops at `in_review` and records `postiz_post_id`.
- **One platform proven end-to-end first** (YouTube Shorts).

## Acceptance criteria

- An `in_review` post with a passing check can be handed to Postiz exactly once; a retry
  cannot create a second Postiz draft.
- The handoff refuses a draft without a passing check, without a real video file, or with
  the kill switch off; `--confirm` is required.
- Secrets stay in `.env`/Postiz config; nothing is committed.
- Approval and scheduling happen in Postiz; this repo cannot publish on its own.
- **No** platform ToS / AI-disclosure violations in the process.

## OpenCode notes

- Publishing is **Postiz's** job. This repo hands it a draft through `tools/postiz.js`; keep **model generation** (OpenCode) separate from **side effects** (publishing), and keep approval outside the model (in Postiz). Postiz also ships an MCP server, which this project does not use because the API handoff is auditable and runs outside the model. Re-verify docs. See [`appendix-opencode.md`](appendix-opencode.md), [`appendix-platforms.md`](appendix-platforms.md).

## Compliance notes

- **Platform ToS + automated-posting rules + app review + rate limits + no spam**; **AI disclosure / synthetic media**; **no fabrication**; **rights/licensing** on media + content; **privacy**; keep audit. See [`appendix-compliance.md`](appendix-compliance.md).

## Next

Phase 6 — Automate + learn ([`phase-6-automate-learn.md`](phase-6-automate-learn.md)).

---

## Media rendering: MoneyPrinterTurbo (2026-12-12, **current**)

> The 2026-12-13 Postiz decision replaced only the **publishing** half of the original
> 2026-12-12 toolchain. Rendering with MPT still stands. The Upload-Post half is kept as history
> at the end of this file.

**Decision:** use **MoneyPrinterTurbo** (MIT) to render Shorts — script in, vertical MP4 out.
This supersedes the 2026-12-07 "paid AI media only, local assembly dropped" decision: the paid
Console image/video models still fail with `Invalid credential` / `Missing API key`, so no
AI-generated visuals were ever produced.

### Verified (2026-12-12, from the upstream repository)

| Fact | Source |
|---|---|
| MIT licence | `LICENSE` |
| `--video-script` skips LLM script generation; `--video-aspect` accepts 9:16 / 16:9 / 1:1 | `cli.py` |
| Voice ids such as `en-US-AriaNeural` | `docs/voice-list.txt` |
| Min config: 4 cores / 4 GB RAM; GPU not required | `README.md` |

### Trade-offs recorded, not hidden

1. **Stock footage, not generated visuals.** Output is Pexels/Pixabay (or local) clips.
   That suits breathwork B-roll and avoids the AI-video credential problem.
2. **Edge TTS** is free and needs no key, but it is a Microsoft endpoint rather than a
   contracted service. Check this before a brand-bearing voice goes out.
3. **MPT's own auto-upload stays off.** Renders are exported and handed to Postiz through
   `tools/postiz.js`, so the draft handoff and its gates stay in front of every post.

### Implemented (current)

- `tools/mpt.js` — builds the MPT render command from the reviewed `body`; strips
  publishing credentials (`UPLOAD_POST*`, `POSTIZ_*`) from the render environment.
  **It now has a CLI** (`node tools/mpt.js`):
  `probe` shows how MPT will be started, `plan <id>` prints the command and renders nothing,
  `run <id>` renders. Planning is the default; only `run` touches disk or network.
- `tools/test-mpt.js` — 8 tests, no render and no network (command shape, runner
  resolution, env stripping).

### Local install (2026-12-13, verified on this machine)

| What | Where | How it was checked |
|---|---|---|
| Python 3.11.9, per-user, not added to PATH | `.mpt/python311/` (gitignored) | `python --version` |
| MoneyPrinterTurbo v1.3.12 (MIT) | `.mpt/MoneyPrinterTurbo/` (gitignored) | `git clone`, `cli.py --help` |
| MPT venv from the pinned lock | `.mpt/MoneyPrinterTurbo/.venv` | `uv sync --frozen` |
| Every flag `tools/mpt.js` emits still exists | — | `cli.py --help` on this clone |
| Node cannot spawn a `.cmd`/`.bat` (EINVAL) | — | direct probe, both a test `.cmd` and `mpt.cmd` |

Two consequences are baked into `tools/mpt.js`: it starts `python cli.py` directly
(`MPT_PYTHON` + `MPT_DIR`) because a `mpt.cmd` wrapper cannot be spawned, and it drops the
`cli` subcommand token on that path (`mpt cli ...` vs `python cli.py ...`). Both were bugs
found by running it, not by reading the docs. The upstream package also ships an `mpt`
console script now (`pip install mpt`); the clone + `uv sync` route was used instead so the
version stays pinned by `uv.lock`.

**Not done, and not claimed:** no Pexels key, no Postiz credentials and no real publish has
ever run. The render output was verified by the local test render below; the Postiz handoff
response shape is still unverified against a live instance.

### First render (2026-12-13) — test fixture only

```
node tools/mpt.js run short-20261207-air-hunger --source local --materials .mpt/test/bg.mp4
```

With `MPT_PYTHON` and `MPT_DIR` set, MPT returned `status: 0` after about two minutes and wrote
`final-1.mp4`. `ffprobe` on that file: **1080x1920, 30 fps, 58.43 s, 5.59 MB** — a valid
Shorts-shaped vertical clip. Pipeline from the log: Edge TTS (`en-US-AriaNeural`) produced
58.4 s of audio, subtitles came from the `edge` provider, and the 20 s local clip was looped
into 12 segments to cover the audio. (The outer PowerShell pipeline reported exit 1 because of
the `Select-Object -Last` truncation, the same artifact seen with `cli.py --help`; the file and
its ffprobe output are the evidence, not that wrapper code.)

**Not publishable, and nothing was published.** The only material was a gradient placeholder
generated with ffmpeg as a render fixture. Real B-roll needs `PEXELS_API_KEY` or a licensed
local library. `short-20261207-air-hunger` still has `media.url_or_path: null`, so its Postiz
handoff preflight still fails `no_media` — deliberately.

---

## Publishing history: Upload-Post (2026-12-12 → superseded 2026-12-13)

Kept for traceability. **This is not the current plan.** Publishing moved to self-hosted
Postiz; see the decision section at the top of this file.

**Original decision:** use **MoneyPrinterTurbo** (MIT) to render Shorts, and **Upload-Post**
for publishing. This supersedes the 2026-12-07 "paid AI media only, local assembly dropped"
decision.

### Verified at the time (2026-12-12, from the upstream repository)

| Fact | Source |
|---|---|
| MPT does **not** call YouTube directly — cross-posting goes through Upload-Post | `app/services/upload_post.py` |
| `POST {base}/api/upload` (multipart), `GET {base}/api/uploadposts/status?request_id=`, `Authorization: Apikey <key>` | `app/services/upload_post.py` |

### Trade-offs recorded at the time

1. **Account custody.** Upload-Post held the connected YouTube account; the project did not
   own the OAuth client. Postiz removes that custody, but as a self-hosted instance the
   YouTube OAuth app becomes ours.
2. **Not official APIs.** A third-party publisher was the accepted exception to the
   official-API preference in `AGENTS.md` §6. Replaced by self-hosted Postiz.

### Removed on 2026-12-13

- `tools/publish.js` — preflight + Upload-Post client; dry run by default; required
  `BUTEYKO_PUBLISH_ENABLED=1`, `--confirm`, and a scheduled post. `store.recordPublish()`
  wrote `post_id` / `published_url` and audited the result.
- `tools/test-publish.js` — 26 tests, no network (injected HTTP).
- Environment variables: `UPLOAD_POST_API_KEY`, `UPLOAD_POST_USERNAME`, `UPLOAD_POST_API_BASE`,
  `BUTEYKO_PUBLISH_ENABLED`.
- The local `approve` / `schedule` / `unschedule` commands, the `approved` / `scheduled` /
  `published` / `failed` statuses and the `approved_by` / `post_id` / `published_url` /
  `metrics` columns.

No Upload-Post account ever existed and no upload was ever made.

