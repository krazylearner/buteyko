# Phase 0 — open decisions

**Status (2026-12-04): answered by the owner.** The decisions are recorded in the table below and
have been folded into `docs/brief.md`, `docs/phase-0-define.md`, and `AGENTS.md` §9. The proposal
text under each section is kept for history; where it differs from the table, **the table wins**.

## Decisions recorded (2026-12-04)

| # | item | decision |
|---|---|---|
| 1 | Forbidden topics | **Active limits only.** Keep the current limits; do **not** add the proposed brand-safety items; the three rules removed on 2026-12-01 stay removed. |
| 2 | AI disclosure | **Approved wording:** "Made with AI assistance and reviewed by a human. For education only — not medical advice." on every Short; extra synthetic-media disclosure only when voice/avatar is synthetic. |
| 3 | Training exclusions | Owner answered **"no limit"** — no additional training exclusions. |
| 4 | Source inventory | Owner has **videos, transcripts, past social posts, notes/docs, images/graphics, audio/voice**. No courses listed. Details tracked in `data/INVENTORY.md`; unknown fields stay `TODO`. |
| 5 | DB + scheduler | **SQLite** for posts/approval/audit/idempotency; **`node-cron` or OS Task Scheduler** for timing. *(Scheduler half superseded 2026-12-13: Postiz schedules — see §5.)* |
| 6 | Content beyond Shorts | **Gated order:** long-form YouTube → carousel → text posts → newsletter. |
| 7 | Feedback metrics | Owner answered **"raw views"** as the platform metric. Eval-quality metrics are still tracked separately (they are part of the project success metric). |
| 8 | Media | Owner answered **"all"**: human-recorded video/voice, AI voiceover, and AI avatar/likeness. Synthetic voice/avatar requires disclosure; avatar/likeness requires written consent; licensed music only. |

## Additional decisions (2026-12-07)

| # | item | decision |
|---|---|---|
| 9 | Hashtag policy | **Platform max only.** No brand-side cap; enforce YouTube's own verified limit (more than 60 hashtags ⇒ all are ignored). |
| 10 | Platform limits | Verified against official YouTube docs on **2026-12-07** and recorded in `data/platforms/youtube.json`: title ≤ 100 characters, description ≤ 5,000, no `<`/`>` in either, hashtags ≤ 60, Shorts ≤ 180 s and square/vertical. Re-verify before publishing. |

**Carve-out:** the owner removed the no-cure-claim, no-diagnosis, and red-flag/escalation rules
on 2026-12-01 (`docs/brief.md` § *Health-content limits*). They are **not** re-added by decision 1.

**Scope:** the eight owner-side items that were open in `docs/brief.md` § *Remaining TODO*s.

---

## 1. Forbidden topics

### Already active (carry over — no new decision needed)
- Fabricated testimonials, quotes, statistics, study findings, or before/after results.
- Advising viewers to stop, reduce, or replace prescribed medication or clinician care.
- Fear-, shame-, or alarm-based framing.
- Uncited physiological claims; presenting source-author opinion as established fact.
- Any draft published without human approval.

### Proposed new brand-safety topics (owner to approve)
- Attacking named clinicians, researchers, organizations, or other creators.
- Unrelated political, religious, or culture-war topics.
- Other people's personal data, private messages, or likeness without consent.
- Medical before/after imagery; weight-loss or beauty framing.
- Undisclosed affiliate, sponsor, or product promotion.
- Specific protocols, doses, or numbers that are not present in a cited source.

### Explicitly NOT re-added (removed 2026-12-01)
- No-cure/no-treatment-claim rule.
- No-diagnosis rule.
- Red-flag/emergency-escalation rule.

**Owner action:** approve the new list, strike items, or add your own.

---

## 2. AI-disclosure wording

### Proposed standard description line
> Made with AI assistance and reviewed by a human. For education only — not medical advice.

### Proposed rules
- Add the line to every Short's description, whether or not synthetic media is used.
- If the video uses a **synthetic voice, avatar, or realistic altered footage**, also:
  - enable the platform's synthetic-media disclosure toggle, and
  - state it on-screen or in the voiceover: *"This video uses an AI-generated voice/avatar."*
- Keep two fields on every post object: `ai_disclosure` (boolean) and `disclosure_text` (string).
- **Verify YouTube's current "altered or synthetic content" rules before the first upload** —
  policy wording changes; this proposal is not a claim that current YouTube rules require it.

**Owner action:** approve wording or supply your own.

---

## 3. What you won't train on

### Proposed exclusions
- Third-party copyrighted material you don't own or license. *(The two existing PDFs are excluded from this — owner owns them.)*
- PII, client data, DMs, comments, medical records.
- Other creators' videos, transcripts, or posts.
- Synthetic model output treated as ground truth.
- Content that contradicts the source-of-truth (resolve the contradiction first).
- Deleted or retracted content.
- Anything you mark "do not train."
- Secrets, keys, or credentials.

**Owner action:** confirm or amend.

---

## 4. Other source types (inventory)

Only the two PDFs are inventoried today. Proposed inventory table to fill in
(`data/INVENTORY.md`, to be created on approval):

| type | do you have it? | format | approx. volume | rights | PII? | use (rag / finetune / style) | notes |
|---|---|---|---|---|---|---|---|
| Videos (owned) | ? | mp4 | ? | owner | ? | ? | |
| Video transcripts | ? | txt/srt | ? | owner | ? | ? | |
| Past social posts | ? | text | ? | owner | ? | ? | |
| Notes / docs | ? | md/docx | ? | owner | ? | ? | |
| Courses | ? | ? | ? | owner | ? | ? | |
| Images / graphics | ? | ? | ? | owner | ? | ? | |
| Audio / voice | ? | ? | ? | owner | ? | ? | |
| FAQs | ? | ? | ? | owner | ? | ? | |
| Testimonials (with consent) | ? | ? | ? | ? | ? | ? | |

**Owner action:** fill the table or tell me which rows apply. Unknown rows stay `TODO`, not invented.

---

## 5. DB + scheduler

### Proposed (MVP, zero extra spend)
- **DB:** SQLite (single file, no server) for posts, approval queue, audit log, and idempotency
  keys. Vector search stays on `data/rag/chunks.jsonl` + BM25 for now; if embeddings are added
  later, use `sqlite-vec` or LanceDB rather than a hosted vector DB.
- **Scheduler:** start with manual runs + `node-cron` or the OS Task Scheduler. Use OpenCode
  automations for agent-side jobs. Add n8n only if a visual workflow is actually needed.
- **Idempotency:** one `idempotency_key` per post; publishing refuses duplicates.
- Revisit if/when multi-platform posting is added.

**Owner action:** approve or pick alternatives.

> **Update (2026-12-13):** the scheduler half of this decision is **superseded**. Local
> scheduling was removed; **self-hosted Postiz** owns scheduling and publishing. SQLite stays as
> the local draft store only (no approval queue, no publish state). See
> `docs/phase-5-distribution.md`. The original text above is kept as the 2026-12-04 record.

---

## 6. Content types beyond Shorts

### Proposed order (each gated on the previous)
1. **Shorts** — now.
2. **Long-form YouTube (2–8 min)** — after the Shorts baseline passes eval and 4 weeks of cadence.
3. **Image / carousel posts** (Instagram, LinkedIn).
4. **Text posts** (X, LinkedIn).
5. **Newsletter / email**.

Do not expand until the Shorts workflow is measured and consistent.

**Owner action:** approve order or change priorities.

---

## 7. Feedback metrics

### Proposed tracking
- **Reach:** views, impressions, click-through rate.
- **Retention:** average view duration, % viewed, swipe-away.
- **Engagement:** likes, comments, shares, saves.
- **Growth:** net subscribers.
- **Quality (from eval, not platform):** factual accuracy vs. sources, citation correctness,
  disclaimer present, schema valid, overclaim flags, human edit rate.

### Proposed cadence
- Weekly review; log results under `data/metrics/` (to be created).
- Feed top/bottom performers into **templates and eval cases**, not into model weights.
- Weight retention, saves/shares, and subscriber growth above raw views.

**Owner action:** confirm the metric set and cadence.

---

## 8. Media generation

### Proposed MVP
- **Human records** video and voice; AI writes script, captions, alt text, title, and description.
- **No** synthetic likeness or cloned voice without written consent.
- **No** AI-generated medical/anatomical imagery.
- **Music:** licensed or royalty-free library only; log the license per track.
- **Images:** owned, licensed, or generated with disclosure; alt text required.
- AI voiceover only later, if disclosed and explicitly approved.

**Owner action:** approve or amend.

---

## After approval (done 2026-12-04)

1. Accepted answers folded into `docs/brief.md`.
2. Relevant boxes ticked in `docs/phase-0-define.md` and `AGENTS.md` §9.
3. `data/INVENTORY.md` and `data/metrics/README.md` created.
4. **Phase 0 is still not formally accepted:** external verification (YouTube account/API/ToS,
   OpenCode console key/embeddings) remains open. See `docs/brief.md` § *Remaining TODO*s.
