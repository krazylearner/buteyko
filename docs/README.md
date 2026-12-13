# Own-Data LLM + Social Content Project

> Goal: train/fine-tune (or ground) an AI agent or small LLM on **your own data and topic**, then use it to **create and distribute content on various social media platforms**.
>
> **Status (2026-12-07):** **Phase 0 owner decisions answered** (record: [`phase-0-open-decisions.md`](phase-0-open-decisions.md)); Phase 0 **not formally accepted** (YouTube API/ToS + OpenCode key still unverified); **Phase 1 in progress**. **Five** owner-owned PDFs are in `data/raw/` (owner confirmed **all rights are theirs**, 2026-12-01 — rights question closed; three leaflets added 2026-12-06); cleaned, PII-scrubbed, and chunked into a citable lexical RAG baseline (**23 chunks**, BM25 retriever), plus an 11-case starter eval set that is **not yet owner-reviewed** (lexical retrieval recall was re-measured on the enlarged corpus: 0.364 / 0.636 / 0.636 at k=1 / k=3 / k=5 over 7 measurable cases — a regression from the two-source baseline; see `data/eval/README.md`). No semantic embeddings (no verified API key); **Phase 2 scaffold exists** (fixed prompt, `content-writer` agent, `draft-youtube-short` skill, lexical RAG context tool, eval harness); a **full 11-case answer run** now exists (`data/eval/answers-baseline.jsonl`: 11/11 answers, refs cited 7/11, refusals 2/2, disclaimers 3/3, zero forbidden-phrase flags, zero fabricated citations) and it is now **mechanically checked and human-scored** (`rubric-scores.jsonl`: overall 10 pass / 1 partial / 0 fail); nothing published. Brief: [`brief.md`](brief.md) — Buteyko-style breathwork education, YouTube Shorts first (2–3/week), RAG-first, hosted/OpenCode-only MVP, human approval. Open `TODO`s: owner review of eval set, revisit `overclaim-008` (expected numbers are in the corpus at page 7 but were not retrieved), embeddings verification, YouTube account/API status, OpenCode plan verification. Phase 2 human rubric scoring is **done** (`rubric-scores.jsonl`). **Media decision (2026-12-07): paid AI models**, not local assembly; both paid attempts failed on credentials (`Invalid credential` for `generate_image`, `Missing API key` for `generate_video`) because only **OpenCode Go** is connected and image/video are Console pay-as-you-go — **nothing generated yet**. You already have an **OpenCode paid subscription**; see [`appendix-opencode.md`](appendix-opencode.md) for what it does and does not cover.

---

## 1. The honest one-paragraph summary

**Don't train a small LLM from scratch.** Build a **hybrid**: start with a **custom OpenCode agent + retrieval (RAG) on your own data** using your paid OpenCode models; measure on a small **eval set**; and only **fine-tune (QLoRA/LoRA) a small open model** when you can prove a gap that prompt + RAG can't close. Fine-tuning teaches **style/tone/format/domain vocabulary**, **not reliable facts** — facts stay in RAG. Small models still **hallucinate**; **human approval before publishing** is the safe default; and **platform rules, AI-disclosure, rate limits, licensing, and privacy** are real constraints, not paperwork. See [`appendix-compliance.md`](appendix-compliance.md).

## 2. What "train with my own data" means (pick one, usually combine)

| Approach | What it does | When it's right | Effort |
|---|---|---|---|
| **Prompt + agent config** | Custom system prompt, rules, examples, `AGENTS.md`/skills in OpenCode | Always start here; often sufficient | Minutes |
| **RAG (retrieval-augmented generation)** | Model retrieves *your* documents at query time | **Your facts/topic; private, large, changing data** | Low–medium |
| **Fine-tuning (LoRA/QLoRA)** | Adjusts model *weights* on your examples | **Style, tone, format, vocabulary, persona**; *not* reliable for facts | Medium |
| **Training from scratch** | Brand-new base model | Almost never worth it here | Very high |

**"Training an AI agent" ≠ gradient training.** An agent = model + system prompt + tools + memory + RAG + permissions + evals. In OpenCode you "train" an agent by **configuration**, not by adjusting weights; the underlying model can *optionally* be your fine-tuned local model.

See [`glossary.md`](glossary.md).

## 3. Recommended hybrid architecture (layers)

1. **Data layer** — your owned, cleaned corpus; JSONL chat examples for tuning; chunked + embedded docs for RAG; an eval set.
2. **Model layer** — baseline strong model via your **paid OpenCode** providers; **optional** QLoRA-tuned small model served locally (**Ollama/vLLM**) and wired in as an OpenCode **custom provider**; local embeddings or OpenCode **embeddings** API.
3. **Agent layer** — OpenCode **custom agent** + **skills** + `AGENTS.md` + **MCP** tools + permissions; callable via CLI / SDK / server / Console inference.
4. **Content layer** — brief → retrieve → draft per platform → compliance check → **human approval queue** → structured post object.
5. **Distribution layer** — **self-hosted Postiz** (chosen 2026-12-13) owns approval, scheduling, publishing, retries, idempotency, rate limits, platform adapters and analytics. This repo keeps the draft/compliance pipeline, the renderer and a thin draft handoff.

See [`appendix-stack.md`](appendix-stack.md).

## 4. The phased plan

Each phase is a separate file with **objective, why, inputs, steps, deliverables, acceptance criteria, OpenCode notes, compliance, open questions**. Phases are sequential but **Phase 3 is optional** and Phase 5 can start narrow (one platform). Build the **smallest honest MVP** first (§5).

| Phase | File | What you get |
|---|---|---|
| **0 — Define** | [`phase-0-define.md`](phase-0-define.md) | Topic, goals, platforms, data inventory, success metrics, budget, hardware, privacy, autonomy decisions; open-question checklist |
| **1 — Own the data** | [`phase-1-data.md`](phase-1-data.md) | Collected + rights-cleared corpus; cleaned/deduped/PII-scrubbed; JSONL chat format; train/val/test split; **eval set**; RAG chunking + embeddings + source citations |
| **2 — Baseline agent (no training)** | [`phase-2-baseline-agent.md`](phase-2-baseline-agent.md) | OpenCode **custom agent + skill + AGENTS.md** + **RAG** on your data; measured vs. eval; manual drafting; your **OpenCode** model or **custom provider** |
| **3 — (Optional) Fine-tune small LLM** | [`phase-3-fine-tune.md`](phase-3-fine-tune.md) | QLoRA/LoRA on your JSONL; eval vs. baseline; serve **Ollama/vLLM**; OpenCode **custom provider**; keep RAG; **keep only if it measurably wins** |
| **4 — Content pipeline** | [`phase-4-content-pipeline.md`](phase-4-content-pipeline.md) | Brief → retrieve → per-platform drafts → compliance pass → **approval queue** → store; media; structured post object; per-platform templates |
| **5 — Distribution** | [`phase-5-distribution.md`](phase-5-distribution.md) | **One platform end-to-end first**; **self-hosted Postiz** owns approval/scheduling/publishing; thin draft handoff; `postiz_post_id`; analytics in Postiz |
| **6 — Automate + learn** | [`phase-6-automate-learn.md`](phase-6-automate-learn.md) | Scheduling automation (cron/OpenCode automations) that stops at a Postiz draft; monitoring; analytics → dataset/template iteration; hallucination + policy monitoring; human oversight retained |

## 5. Smallest honest MVP (do this before anything fancy)

1. Put your own docs in a folder.
2. Simple **RAG**: local embeddings + SQLite/**Chroma**/**Qdrant**/pgvector.
3. **OpenCode custom agent** using your **paid OpenCode models** (**no fine-tuning yet**).
4. CLI that drafts **one** platform's post.
5. **You approve/copy** it; post **manually or via one platform API**.
6. Prove output quality on your **eval set** before adding **fine-tuning**, **scheduling**, or **multi-platform** work.

## 6. Your OpenCode paid subscription — what it does / doesn't do

Short version (full detail + verified V2 specifics in [`appendix-opencode.md`](appendix-opencode.md)):

- **Covers:** model inference in the harness; custom agents/skills/permissions; MCP; custom providers; local Ollama/LM Studio/vLLM; **OpenCode Console inference API** (OpenAI/Anthropic/Gemini-compatible) with keys; **embeddings**; optional **OpenCode Go**; CLI/SDK/server; scheduling in this harness.
- **Does NOT cover:** **GPU for training**; hosted fine-tuning; **social-media posting** or platform API approvals; data-rights/licenses; platform rate limits or AI-disclosure duties.
- **Free models** are usable **inside OpenCode**; **external apps** need paid models or **Go + key** (per current docs). **BYOK** supported. Your **exact plan benefits** are in your console — verify; don't assume.
- **My own model identity** is confidential and unrelated to your architecture; I don't name it.

## 7. Hard rules for this project (honesty + safety)

- **No fabrication.** No invented facts, quotes, sources, stats, testimonials, or results. Model output is not proof; **verify against your sources** before publishing.
- **Human-in-the-loop before publishing**, especially factual claims, brand safety, anything **hard to undo**, or **AI-disclosed** content.
- **Platform ToS + AI disclosure** (see [`appendix-compliance.md`](appendix-compliance.md)).
- **Rights:** settled for all existing sources (owner confirmed ownership 2026-12-01) — not an open item; confirm only for newly added sources. Base-model license for fine-tune + commercial + derivative use `TODO`; no PII you lack rights to.
- **Privacy:** local models keep data on-device; hosted APIs send data out; check retention/privacy; scrub PII from training data.
- **No spam / engagement manipulation / bot-policy violations**; respect **rate limits**.
- **Idempotent publishing**; don't double-post; keep an **audit log**.
- **Don't claim results you didn't achieve**; track honest metrics.

## 8. Caveats about this document

- My knowledge has a **cutoff**; **OpenCode docs** (<https://opencode.ai/docs>) and **each platform's current docs** are the source of truth. I verified OpenCode **V2** pages for agents/skills/providers/models/inference at time of writing; re-verify when implementing.
- I **cannot verify your exact OpenCode plan**, your hardware, your data, your jurisdiction, or any platform account status.
- Platform API names/policies/pricing and model licenses **change**; check before relying.
- Nothing here is legal advice; check **local law** (AI disclosure, advertising, defamation, copyright, data protection, consumer protection).

## 9. Open questions to answer in Phase 0

See [`phase-0-define.md`](phase-0-define.md). **Owner decisions answered 2026-12-04** (record: [`phase-0-open-decisions.md`](phase-0-open-decisions.md)); **external verification still open**: YouTube account/API/ToS and OpenCode console key/embeddings. The big questions: topic + data (volume/format/ownership/freshness/PII); goal + success metric + cadence; which platforms + account/approval status; RAG vs. fine-tune vs. both; **Windows** + GPU/VRAM/WSL2 vs. CPU-only vs. cloud; budget; local/offline vs. hosted; autonomy (approve vs. auto); language/stack; jurisdiction.

## 10. Current build state (updated 2026-12-13)

`docs/` holds the plan; the repo now also contains a **Phase 1 + Phase 2 scaffold**:

End-to-end **content lifecycle diagram** (stages, modules, statuses): [`../README.md#content-lifecycle`](../README.md#content-lifecycle).

| Area | File | State |
|---|---|---|
| Sources + chunks | `data/raw/`, `data/clean/`, `data/rag/chunks.jsonl` | 5 owner-owned PDFs → 23 citable chunks; **lexical** only |
| Retriever | `tools/retrieve.js`, `tools/rag-context.js` | BM25; no embeddings |
| Fixed prompt | `prompts/system_prompt.md` + `opencode.json` | Loaded via `instructions` |
| Agent | `.opencode/agents/content-writer.md` | Registered (`opencode debug agents`); least privilege |
| Skill | `.opencode/skills/draft-youtube-short/` | Workflow + post-object schema |
| Eval set | `data/eval/eval.jsonl` | 11 starter cases; **not owner-reviewed** |
| Retrieval eval | `tools/eval-retrieval.js` | Measured: 0.364 / 0.636 / 0.636 @ k=1/3/5 |
| Answer eval | `tools/eval-answers.js`, `tools/check-answers.js` | **Full 11-case run** (`answers-baseline.jsonl`): refs 7/11, refusals 2/2, disclaimers 3/3, flags 0; no fabricated citations. **Mechanically checked + human-scored** (see Human scoring row) |
| Human scoring | `tools/scoring-worksheet.js` → `data/eval/rubric-scoring.md`, `rubric-scores.template.jsonl`; scores in `data/eval/rubric-scores.jsonl` | Worksheet + blank template (tool assigns **no scores**); **11/11 owner scores recorded**: overall 10 pass / 1 partial / 0 fail · factuality, hallucination, citation, tone 11/11 pass · format 3 pass / 8 n/a · refusal 7 pass / 1 partial / 3 n/a · summarise with `node tools/summarize-scores.js` |
| Content pipeline (Phase 4) | `tools/store.js`, `tools/compliance.js`, `tools/pipeline.js`, `tools/test-pipeline.js`, `data/platforms/youtube.json`, `data/store/` | **Scaffold (2026-12-07):** SQLite post store + status machine + audit log + idempotency; deterministic compliance checks that **verify citations against `chunks.jsonl`** and enforce **verified YouTube limits** (title 100 / description 5,000 / no `<`/`>` / hashtags ≤60 / video ≤180 s square-or-vertical; numbers sourced and dated in `data/platforms/youtube.json`); `brief/ingest/list/show/update/check/submit/send-back/stats/audit` CLI. **No approval, scheduling, publishing, model calls or media generation**; the store stops at `in_review`. `node tools/test-pipeline.js` → 33/33 pass |
| Hero Short draft | `data/briefs/2026-12-07-air-hunger-short.draft.json` → `short-20261207-air-hunger` | Drafted from `BBA-DESENS-2021#page=1`, ingested, **passes checks** with one expected warning (`duration_unknown`); no media file yet |
| Media | `.mpt/` (gitignored): Python 3.11.9, MPT v1.3.12 + venv, `tools/mpt.js` CLI | **Installed and first render verified 2026-12-13:** `node tools/mpt.js run` produced 1080x1920 / 30 fps / 58.43 s via Edge TTS + `edge` subtitles. **Test fixture only** (a gradient placeholder as material) — nothing publishable. Real B-roll still needs `PEXELS_API_KEY` |
| Publishing | `tools/postiz.js` | Handoff to **self-hosted Postiz**: uploads the MP4 and creates a **draft**; dry run by default, kill switch `BUTEYKO_PUSH_ENABLED`, idempotency via `postiz_post_id`. Postiz owns approval, scheduling and publishing. **Response shape for a draft is unverified against a live instance**; no real push has run |

**Human rubric scoring is complete** (`data/eval/rubric-scores.jsonl`: 11/11 owner scores; no blanks; overall 10 pass / 1 partial / 0 fail — see `node tools/summarize-scores.js`). Still open: owner review of the eval set, the `overclaim-008` revisit (numbers not retrieved), semantic embeddings, YouTube API/account status, and OpenCode plan/key verification. **Phase 4 scaffold now exists** (`tools/pipeline.js` + `tools/store.js` + `tools/compliance.js`): drafts can be briefed, ingested, compliance-checked, submitted for review and handed to Postiz in a local SQLite store with an audit log; **approval, scheduling, publishing, a scheduler worker and real media are not local responsibilities**. **Distribution decision (2026-12-13):** self-hosted **Postiz** replaces Upload-Post; it owns approval, scheduling, publishing, analytics and the platform adapters. `tools/postiz.js` uploads the MP4 and creates a Postiz **draft** (dry run by default, kill switch, `postiz_post_id` idempotency), `node tools/test-postiz.js` → 23/23; local scheduling/approval and the Upload-Post code were removed. The immediate blockers are **credentials, not code**: a `PEXELS_API_KEY` for real B-roll, the **Postiz** URL/API key/YouTube integration id, and the **YouTube OAuth app approval** inside Postiz. The 2026-12-07 "paid Console image/video" route is superseded by the 2026-12-12 MoneyPrinterTurbo render decision; the local `ffmpeg` assembly route stays dropped — see `docs/phase-4-content-pipeline.md` and `docs/phase-5-distribution.md`.
