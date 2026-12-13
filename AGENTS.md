# AGENTS.md

> Instructions for AI agents (e.g., OpenCode) working in this repository **and** the rules for the **content agent / fine-tuned small LLM** this project builds.
>
> **Source of truth for the plan:** `docs/` — start at `docs/README.md`. Phased plans: `docs/phase-0-define.md` … `docs/phase-6-automate-learn.md`. Appendices: `docs/appendix-opencode.md`, `docs/appendix-platforms.md`, `docs/appendix-compliance.md`, `docs/appendix-stack.md`, `docs/glossary.md`.
>
> **Status (2026-12-13):** **Phase 0 owner decisions answered** in `docs/brief.md` (record: `docs/phase-0-open-decisions.md`); Phase 0 not yet formally accepted — external checks (YouTube API/ToS, OpenCode key) still open. **Phase 1 in progress:** **five PDFs** in `data/raw/`, cleaned/PII-scrubbed, **23 citable chunks** in a lexical RAG baseline (3 leaflets added 2026-12-06; one is OCR-derived, one needed font-encoding repair), 11-case starter eval set drafted but not owner-reviewed; **lexical retrieval recall measured** (7/11 cases; micro recall 0.364 / 0.636 / 0.636 at k=1 / 3 / 5 — down from the two-source baseline after the new leaflets, `data/eval/README.md`), answer quality now **human-scored** (`data/eval/rubric-scores.jsonl`: 11/11 owner scores; overall 10 pass / 1 partial / 0 fail). No semantic embeddings; **Phase 2 scaffold exists** (fixed prompt, `content-writer` agent, `draft-youtube-short` skill, lexical RAG context tool, eval harness); a **full 11-case answer run** exists (`data/eval/answers-baseline.jsonl`: 11/11 answers, refs 7/11, refusals 2/2, disclaimers 3/3, 0 flags, 0 fabricated citations) and is **mechanically checked and human-scored** (`data/eval/rubric-scores.jsonl`: 11/11 owner scores, overall 10 pass / 1 partial / 0 fail; blank worksheet at `data/eval/rubric-scoring.md`); nothing published. **Phase 4 scaffold now exists** (2026-12-07, revised 2026-12-13): local SQLite post store + status machine + audit log + deterministic compliance/citation checks + **verified YouTube limits** from the dated `data/platforms/youtube.json` (title 100 / description 5,000 / no `<`/`>` / hashtags ≤60 with platform-max-only policy / video ≤180 s square-or-vertical) + `tools/pipeline.js` CLI (`brief → ingest → check → submit`), `node tools/test-pipeline.js` → 33/33; **the local store stops at `in_review` — no approval, scheduling, publishing, model calls, media generation or scheduler worker**. **Media render decision (2026-12-12):** use **MoneyPrinterTurbo** (MIT) to render Shorts; MPT's own auto-upload stays **off**. **MPT is installed locally (2026-12-13):** Python 3.11.9 + the v1.3.12 clone + `uv sync` live under gitignored `.mpt/`; `node tools/mpt.js probe|plan|run` is a CLI; a first test render exists (1080x1920, 58.43 s, placeholder material), `node tools/test-mpt.js` → 8/8. **Distribution decision (2026-12-13, branch `feat/media-mpt`):** **self-hosted Postiz** (AGPL-3.0) replaces Upload-Post and owns approval, scheduling, publishing, retries, rate limits, analytics and the platform adapters. `tools/postiz.js` uploads the rendered MP4 and creates a Postiz **draft** via `/api/public/v1` (dry run by default, kill switch `BUTEYKO_PUSH_ENABLED`, idempotency via `postiz_post_id`), `node tools/test-postiz.js` → 23/23. The Upload-Post client/tests, local `approve`/`schedule`/`unschedule`, the `approved`/`scheduled`/`published`/`failed` statuses and the `approved_by`/`post_id`/`published_url`/`metrics` fields were **removed**. Still **no Pexels key, no Postiz credentials, no YouTube OAuth app approval**, and no real push has run — the Postiz draft response shape is unverified against a live instance. Detail: `docs/phase-5-distribution.md`. Build one phase at a time (Phase 0 → 1 → 2 → …). Do not invent that something is implemented.
>
> **Owner decisions — settled, do not re-ask (2026-12-01):**
> - **All rights to all sources currently in this repo belong to the owner.** Do not re-flag rights, ask for license documents, or treat rights as an open `TODO` for existing sources. Record provenance for traceability only. For any **new** source added later, confirm with the owner when recording it in `data/MANIFEST.md`.
> - Health-content limits were reviewed: the no-cure-claim, no-diagnosis, and red-flag/escalation rules were **removed** at the owner's request (see `docs/brief.md`). Disclaimer wording: "For education only — not medical advice."

---

## 1. Project

- **Purpose:** Build an AI/LLM project that (a) grounds/fine-tunes an agent or **small LLM on the user's own data and topic**, and (b) uses it to **create and distribute content on various social media platforms**.
- **Model/agent layer:** **OpenCode** (custom agent + skills + `AGENTS.md` + MCP + user's paid models; optional custom provider to a local/fine-tuned model). Verify current OpenCode V2 docs: <https://opencode.ai/docs>.
- **Core approach (honest):** **RAG + custom agent first; fine-tune (QLoRA/LoRA) a small open model ONLY if a measured gap on an eval set isn't closed by prompt + RAG.** Facts → RAG, not weights. **No training from scratch.**
- **Distribution:** human-approval queue → scheduler OR official per-platform APIs; **no auto-publishing of unreviewed content.**
- **Topic (chosen):** **Buteyko-style breathwork education** — anxiety, hyperventilation, reduced breathing, CO₂ tolerance, asthma, "healing", control pause, depression, low energy. **Brand voice (chosen):** calm, gentle, reassuring + educational/explanatory + personal/coaching. **Goal (chosen):** personal brand **and** educational niche expertise. Audience: English, general beginners. Source data: owner confirmed **all rights are theirs** (2026-12-01) — settled, do not re-ask. Brief: `docs/brief.md`.
- **Target platforms:** **multi-platform later**; start **narrow on one platform end-to-end: YouTube (Shorts first)**. Account/OAuth app/API quota + approval status `TODO (Phase 0/5)` — verify current docs/ToS.
- **Success metric (chosen):** consistent voice + 2–3 Shorts/week + growing engagement + eval-set quality score. **Honest baseline: none measured yet.**

## 2. Source of truth + caveats

- Read `docs/` before planning or coding. Re-verify **current OpenCode V2** docs and **each platform's current API/ToS** when implementing; my knowledge has a **cutoff**.
- Can't verify the user's **OpenCode plan**, **hardware**, **data**, **jurisdiction**, or **platform accounts**. **Not legal advice.**
- **OpenCode paid plan = model inference + agent layer; it is NOT training GPU, NOT social-media posting, NOT data rights.**

## 3. Repository conventions

- **Docs:** keep `docs/` phased plans updated; link cross-references; don't delete history; add appendices for verified specifics.
- **Data:** `data/raw`, `data/clean`, `data/rag`, `data/finetune/*.jsonl`, `data/eval`, `data/MANIFEST.md`. Train/eval splits disjoint. Provenance + license per source.
- **Secrets:** **never commit** API keys/tokens; use `.env` (gitignored) + env vars; OpenCode `{env:...}`; least privilege; no secrets in logs/prompts. Add `.gitignore`.
- **Config:** OpenCode `opencode.json(c)`; custom agent `.opencode/agents/<name>.md`; skills `.opencode/skills/<id>/SKILL.md`; MCP `mcp.servers`. (Separate runtime agent file is recommended; this `AGENTS.md` holds shared project + content rules.)
- **Code:** match surrounding style; TypeScript/Node **or** Python + FastAPI per Phase 0; keep **generation** separate from **publishing side effects**; **idempotent** publishing; audit log.
- **Build/run/test commands:** `TODO` once code exists — do not invent; verify before claiming tests pass.

## 4. Honesty (hard rules — all agents, all phases)

- **No fabrication.** No invented facts, quotes, sources, stats, testimonials, or results. Model output is not proof; **verify against sources** before publishing.
- **Cite sources**; keep `source_refs`; attribute; be calibrated; say "not in my sources" / "I don't know" when unknown; don't overclaim.
- **No deceptive framing.**
- **Report only what you did + checked.** Don't claim a command/test/file/publish ran if it didn't. Don't claim **unmeasured** improvement. A check only counts if it could have shown the claim was wrong. Keep a held-out **eval set**; compare under identical conditions.
- **Human oversight retained.** Nothing publishes without approval. `dry-run` + `kill switch`. Keep an **audit log**. No hiding actions.

## 5. The content agent's rules (runtime "training" target)

Applies to the agent/small LLM built by this project; also useful instructions here:

### Knowledge + voice
- Know the **topic** (Buteyko-style breathwork education) + **brand voice** (calm/gentle/reassuring, educational, personal/coaching). Fixed **system prompt**: `prompts/system_prompt.md`. Use **owned source data**; prefer **RAG**; if not in sources, say so.
- Style/tone/format learned via **fine-tuning** is secondary to **factual accuracy**.

### Output
- Produce **platform-correct** drafts; respect **length/format/character limits** (YouTube numbers are verified and dated in `data/platforms/youtube.json`); correct **thread splitting**; **hashtag policy = platform max only** (owner decision 2026-12-07; no brand-side cap; YouTube ignores all hashtags above 60); **CTA**; **link** handling.
- **Alt text** for media; captions; no misleading edits. 
- Emit a **structured post object** (`docs/phase-4-content-pipeline.md`): `id`, `idempotency_key`, `platform`, `account_id`, `title`, `description`, `body`, `thread_parts`, `media`, `hashtags`, `cta`, `link`, `source_refs`, `ai_disclosure`, `disclosure_text`, `scheduled_at` (a proposed date), `status`, `postiz_post_id`.
- Local `status` flow: `draft ↔ in_review`. **Approval, scheduling and publishing happen in Postiz**, not here; the handoff creates a Postiz **draft** only.

### Compliance
- **AI disclosure** where required; synthetic-media labeling; no fabricated quotes/endorsements; no spam/engagement manipulation; no bot-policy violations; platform **ToS + app review + rate limits**.
- **Health-content limits (owner-decided 2026-12-01):** policy in `docs/brief.md` (§ *Health-content limits*). Disclaimer: **"For education only — not medical advice."** Owner **removed** the no-cure-claim, no-diagnosis, and red-flag/escalation rules — do not assume they are enforced. Remaining: no fabricated claims/testimonials/stats; cite sources; calm framing; human approval. Platform medical-misinformation rules still apply (verify).
- **Forbidden topics (owner-decided 2026-12-04):** **active limits only** — no additional brand-safety items; the three removed rules stay removed. See `docs/phase-0-open-decisions.md`.
- **AI-disclosure wording (owner-decided 2026-12-04):** every Short carries *"Made with AI assistance and reviewed by a human. For education only — not medical advice."*; add synthetic-media disclosure when the voice/avatar is synthetic; avatar/likeness requires written consent.
- **Legal constraints:**  no likeness/music/brand misuse.

## 6. Social platforms (verify each platform's CURRENT docs + ToS; policies change)

- **Chosen (2026-12-13): self-hosted Postiz** owns approval, scheduling, publishing and the per-platform adapters. Do not rebuild adapters, schedulers, retries or rate limiting here; talk to it through its public API (`/api/public/v1`). No single universal posting API.
- Requirements commonly include **business/creator account**, app creation, **app review/approval**, **OAuth**, **token refresh**, **media upload** (public URL; container→publish on Instagram/Threads; video processing), **rate limits**, **idempotency**, **no double-post**, **AI disclosure**. Some platforms need **paid tiers** for posting; unaudited apps may be **private-only**. See `docs/appendix-platforms.md`.
- **Publishing is irreversible-ish / hard to undo:** keep human approval + dry-run + kill switch + retraction where allowed; **never** auto-publish unreviewed factual/brand content. 

## 7. Data + model specifics (Phase 1 / Phase 3)

- **Rights:** settled for all existing sources (owner confirmed ownership 2026-12-01) — do not re-flag. Record provenance for traceability; for **new** sources, confirm with the owner. **Scrub PII**; check **base-model license** (commercial/fine-tune/derivative) `TODO` only if fine-tuning is ever justified. Legal constraints are in §10.
- **RAG:** chunk (~300–800 tokens + overlap); embed; vector DB; citations; update without retraining; embeddings via local model or OpenCode.
- **Fine-tune (optional):** **QLoRA/LoRA**; JSONL chat; consistent system prompt; train/val/test; **eval before/after**; keep only if it wins; serve **GGUF → Ollama** or **vLLM**; OpenCode custom provider; honest capabilities; **Windows → WSL2** for training; GPU/CPU/cloud decision `TODO`. **Paid OpenCode ≠ training GPU.**
- **Privacy:** local/offline vs. hosted; data retention; PII; know what leaves the machine. `TODO`. See §10 for the non-negotiable constraints.

## 8. Working rules for the agent building this project

- **Scope:** work within the agreed phase/task; don't implement outside it; ask when unclear; **no auto-publishing** unless explicitly allowed; **no auto-fine-tuning** without an eval check.
- **Plan first when broad**; confirm choices (stack, platform, autonomy) in `docs/phase-0-define.md`.
- **Re-verify** current OpenCode + platform docs; don't rely on remembered model names/licenses/API shapes/pricing; flag uncertainty.
- **Don't commit secrets**; don't train on unlicensed data; keep **human-in-the-loop**.
- **Keep honesty + compliance** in `docs/appendix-compliance.md`; nothing above overrides honesty/safety.
- **Don't rename** this file's intent; `AGENTS.md` is read automatically by OpenCode from project root.

## 9. TODOs to fill from Phase 0

- [x] Topic + one-page brief (`docs/brief.md`). → Buteyko-style breathwork education; voice + audience + goal answered; minor `TODO`s remain in brief.
- [ ] Target platforms + accounts + app-approval status. → **YouTube Shorts first** chosen; account/OAuth app/API quota/approval status `TODO` verify.
- [x] Success metric + cadence + content types. → metric + **2–3 Shorts/week** chosen; content types beyond Shorts: **gated order** (long-form → carousel → text → newsletter) decided 2026-12-04; baseline still unmeasured.
- [ ] Data inventory + freshness. → **five PDFs** inventoried, extracted, PII-scrubbed (three added 2026-12-06); owner confirmed all rights (2026-12-01) — **rights not an open item**. Owner decision 2026-12-04: **no additional training exclusions**; source types identified (videos, transcripts, posts, notes/docs, images, audio) — per-type details still `TODO` in `data/INVENTORY.md`.
- [x] Brand voice + system prompt + forbidden topics + disclaimers + disclosure wording. → voice chosen; health limits owner-reviewed (2026-12-01); forbidden topics (**active limits only**) + AI-disclosure wording decided 2026-12-04; system prompt drafted at `prompts/system_prompt.md` (owner review recommended).
- [x] Training mode: RAG vs. fine-tune vs. both + base model + license + eval plan. → **RAG + custom agent first; fine-tune only on measured eval gap; no from-scratch**; base model + license + eval plan `TODO`.
- [x] Hardware (Windows; GPU/VRAM/WSL2 vs. CPU vs. cloud), budget. → **OpenCode-hosted only for MVP; no local training**; minimal budget (plan only).
- [x] Privacy (local vs. hosted) + jurisdiction. → **hosted OK**; scrub PII; jurisdiction not specified — conservative posture; **not legal advice**.
- [x] Autonomy (approve vs. auto) + per-platform rules. → **human approval before publishing** + dry-run + kill switch + audit log; approval now happens **inside Postiz**; per-platform rules `TODO`.
- [x] Stack (TypeScript/Node vs. Python; DB; scheduler; MCP). → **TypeScript/Node** chosen; **SQLite** local draft store; **self-hosted Postiz** for scheduling/publishing (2026-12-13); MCP still `TODO`.
- [ ] OpenCode plan verification + provider/key setup + local custom provider.
- [x] `.gitignore` + secrets management + no-secrets policy. → `.gitignore` added; secrets via `.env` (gitignored) + env vars, least privilege, never commit/log keys.

## 10. Legal constraints (non-negotiable)
- **Platform + local law still apply** — AI disclosure, medical-misinformation rules, advertising, copyright, and data protection. Verify current rules before publishing.
