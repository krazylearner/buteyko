# Phase 0 brief

**Status (2026-12-06):** Phase 0 **owner decisions answered** (record: [`phase-0-open-decisions.md`](phase-0-open-decisions.md)); Phase 0 **not yet formally accepted** — external verification (YouTube account/API/ToS, OpenCode console key/embeddings) still open. **Phase 1 not yet complete** (eval set owner review still pending; human rubric scoring done). Phase 1: **five** PDFs copied to `data/raw/` (three leaflets added 2026-12-06; owner confirmed **all rights are theirs**, 2026-12-01 — rights question closed), cleaned/PII-scrubbed/chunked into a lexical RAG baseline (**23 chunks**), and an 11-case starter eval set drafted but **not reviewed**; **lexical retrieval recall is measured** (0.364 / 0.636 / 0.636 at k=1/3/5 after the source expansion — `data/eval/README.md`). Phase 2 scaffold exists (fixed prompt, `content-writer` agent, `draft-youtube-short` skill, RAG context tool, eval harness) and a **full 11-case answer run** now exists (`data/eval/answers-baseline.jsonl`: 11/11 answers, refs 7/11, refusals 2/2, disclaimers 3/3, 0 flags, 0 fabricated citations) — **mechanically checked and human-scored** (`data/eval/rubric-scores.jsonl`: overall 10 pass / 1 partial / 0 fail). Nothing published. Nothing invented. See [`phase-0-define.md`](phase-0-define.md) and [`AGENTS.md`](../AGENTS.md).

---

## One-page brief (answered)

- **Topic / niche:** **Buteyko-style breathwork education.** Topics named by owner: anxiety, hyperventilation, reduced breathing, carbon dioxide (CO₂ tolerance), asthma, "healing", **control pause**, depression, low energy. **Health-adjacent → high compliance risk**; factual claims must be sourced and carefully worded (see *Health-content limits* below).
- **Goal (chosen):** personal brand **and** educational niche expertise.
- **Audience + language(s):** English; **general beginners** (new to Buteyko/breathwork and stress/anxiety).
- **Brand voice (chosen):** **calm, gentle, reassuring** + **educational/explanatory** + **personal/coaching** (first-person experience, encouragement). Avoid fear-based or hype framing.
- **Success metric + honest baseline:** consistent voice + **2–3 Shorts/week** + growing engagement (**raw views** as the platform metric, decided 2026-12-04; watch time/follows optional) **plus an eval-set quality score** (factuality vs. sources, no overclaiming, format/schema correctness). **Baseline not measured yet** — no improvement claim until measured on a held-out eval set.
- **Cadence + content types:** **2–3 YouTube Shorts/week**; video-first. Content beyond Shorts (decided 2026-12-04): **gated order** — long-form YouTube → carousel → text posts → newsletter.
- **Platforms (chosen):** **start narrow on one platform end-to-end: YouTube (Shorts first)**; multi-platform later. **Business/creator account + OAuth app + API quota/approval status: `TODO` verify** against current YouTube docs/ToS.
- **Training mode (chosen):** **RAG + custom OpenCode agent first**; **fine-tune (QLoRA/LoRA) only on a measured eval gap RAG can't close**; **no training from scratch**. Facts → RAG, not weights.
- **Hardware / serving (chosen):** **OpenCode-hosted models only** for the MVP; **no local training**. Windows machine details / GPU not needed for MVP. Local Ollama/vLLM custom provider is an optional later path. Paid OpenCode ≠ training GPU.
- **Privacy (chosen):** **hosted OK**; scrub PII from data and outputs; know what leaves the machine; check retention/data terms.
- **Autonomy (chosen):** **human approval before publishing** + **dry-run** + **kill switch** + **audit log**. No auto-publishing of unreviewed content.
- **Stack (chosen):** **TypeScript/Node**. DB: **SQLite**; scheduler: **`node-cron`/OS Task Scheduler** (decided 2026-12-04). Generation separate from publishing side effects; idempotent publishing.
- **Budget (chosen):** **minimal — OpenCode plan only** for the MVP; no extra scheduler/compute spend assumed.
- **Jurisdiction:** **not specified by owner** (owner declined to choose). Conservative compliance posture applies by default; local law may still impose duties. **Not legal advice.**
- **OpenCode:** **exact plan benefits, Console inference key, BYOK, embeddings, Go: `TODO` verify in your console.** Don't assume.

## Data inventory (rights settled)

- **Sources (owner-reported 2026-12-04):** notes/docs/writing; past social posts; **videos + transcripts**; **images/graphics**; **audio/voice**; the two ingested PDFs. No courses listed.
- **Rights (settled 2026-12-01):** owner confirmed **all rights to all current sources are theirs**. Do not re-flag rights or request license documents for these sources — provenance in `data/MANIFEST.md` is for traceability only. For any **new** source added later, confirm with the owner when recording it.
- **Owner decision (2026-12-04):** no additional training exclusions ("no limit"). Base-model license `TODO` only if fine-tuning is ever justified.
- **Source types (owner-reported 2026-12-04):** videos, transcripts, past social posts, notes/docs, images/graphics, audio/voice. No courses listed. Per-type volume/format/freshness/PII details `TODO` in `data/INVENTORY.md`.
- **Layout:** `data/raw`, `data/clean`, `data/rag`, `data/finetune/`, `data/eval`, `data/MANIFEST.md` — scaffold created 2026-12-01; **five PDFs** now ingested. Train/eval splits must be disjoint.
- **MVP adaptation:** because the first platform is video-first (Shorts), Phase 1/2 eval and Phase 4 draft objects should include **video/voiceover + captions + alt text**, not just text posts. Verify current YouTube API/media upload + quota before implementation.

## Health-content limits (owner-decided 2026-12-01)

Owner reviewed the draft and **chose to remove** the proposed rules on (a) no cure/treatment claims, (b) no diagnosis/individualized-treatment advice, and (c) red-flag/emergency cases. This is recorded as an explicit owner decision, not an oversight.

**Risk note (not legal advice):** health claims and medical-misinformation rules still apply under **YouTube's current policies** and local law; verify before publishing. The project's hard rules remain in force: **no fabricated facts, quotes, stats, or testimonials; cite sources; human approval before publishing; no auto-publish of unreviewed content** (see [`AGENTS.md`](../AGENTS.md) §4–5).

Active limits for the content agent:

1. Every health-related Short carries the visible disclaimer: **"For education only — not medical advice."** (owner-chosen short wording).
2. **Never** advise stopping medication, avoiding care, or replacing a clinician; gently direct viewers to a qualified professional. *(Kept by owner.)*
3. **No fabricated testimonials, before/after results, statistics, or quotes.** Personal experience must be framed as personal ("in my experience"), not universal.
4. **Cite sources** for physiological claims (CO₂, control pause, breathing mechanics); say "not in my sources" / "uncertain" when unknown; calibrate language.
5. **Calm, non-fear-based framing**; no shaming or alarming claims.
6. **AI disclosure** per current YouTube rules; use the approved wording (2026-12-04): *"Made with AI assistance and reviewed by a human. For education only — not medical advice."* Human approves every draft before upload; keep audit log.
7. Anything factual, medical, or brand-sensitive stays **human-reviewed** — no auto-publish.

Removed at owner's request (do **not** assume these are enforced by the agent): no-cure/no-treatment-claim rule; no-diagnosis rule; red-flag/emergency-escalation rule. See [`appendix-compliance.md`](appendix-compliance.md).

## Success metrics + eval plan pointer

- Metrics as above; **honest baseline:** lexical retrieval recall is measured (`data/eval/README.md`), and a full 11-case answer run is mechanically checked and **human-scored** (`data/eval/rubric-scores.jsonl`: 11/11 owner scores; overall 10 pass / 1 partial / 0 fail). Eval: small held-out **eval set** (10–100 hand-checked cases), compare base vs. RAG vs. fine-tuned under identical conditions; keep fine-tune only if it measurably wins. See [`phase-1-data.md`](phase-1-data.md).

## Remaining `TODO`s before Phase 1 can be called complete

- [x] Owner reviewed the **health-content limits** (2026-12-01): removed no-cure/no-diagnosis/red-flag rules; chose short disclaimer wording. Risk noted above.
- [x] Forbidden topics + disclosure wording finalized (2026-12-04): **active limits only** (no new brand-safety items; removed rules stay removed); AI-disclosure wording approved. See [`phase-0-open-decisions.md`](phase-0-open-decisions.md).
- [ ] Data inventory details: per-source inventory, PII scan and extraction done for the **five PDFs** (`data/MANIFEST.md`); source types now identified (videos, transcripts, posts, notes/docs, images, audio) but per-type details `TODO` in `data/INVENTORY.md`. Rights are settled (owner confirmed all rights are theirs, 2026-12-01) — not an open item.
- [x] YouTube **text/media limits** verified against official docs (2026-12-07): title ≤ 100 chars, description ≤ 5,000, no `<`/`>`, hashtags ≤ 60, Shorts ≤ 180 s and square/vertical → `data/platforms/youtube.json`. Hashtag policy: **platform max only** (no brand cap).
- [ ] YouTube **account/app/API status + current ToS/AI-disclosure rules** verified (still open; limits above do not cover account approval or quota).
- [ ] OpenCode plan + keys + embeddings + Go verified in console.
- [x] DB + scheduler chosen (2026-12-04): **SQLite + `node-cron`/OS Task Scheduler**. Content types beyond Shorts: **gated order** (long-form → carousel → text → newsletter). Feedback metric: **raw views** (platform), eval-quality tracked separately.

## Next

Close the remaining `TODO`s, then finish Phase 2 measurement. The Phase 2 scaffold already exists (agent, skill, fixed prompt, lexical RAG tool, eval harness) — see [`phase-2-baseline-agent.md`](phase-2-baseline-agent.md). Order:

1. Owner review of the 11-case eval set (flags in `data/eval/README.md`).
2. Run the full answer eval and score it against the rubrics → first honest baseline.
3. Then Phase 4 content pipeline, Phase 5 YouTube Shorts distribution.
