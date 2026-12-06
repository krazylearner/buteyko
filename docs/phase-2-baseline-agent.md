# Phase 2 — Baseline agent (no training)

**Goal:** Get good results **without touching weights** using your **paid OpenCode** models + a **custom agent** + **RAG on your data**, measured on your **eval set**. Manual drafting. This is the honest baseline you must beat before fine-tuning.

> **Baseline run (2026-12-06):** the full 11-case answer run now exists (`data/eval/answers-baseline.jsonl`, 11/11 answers, exit 0; `data/eval/check-results.json`). Mechanical: expected refs cited 7/11 (0.636), cases with all refs 4/7, refusals 2/2, disclaimers 3/3, forbidden-phrase flags 0. Hand checks: 0/11 answers cited a source outside their retrieved context; 9/9 quoted claims found in `chunks.jsonl`. **Human rubric scoring now exists** (`data/eval/rubric-scores.jsonl`, owner-scored 2026-12-06): overall 10 pass / 1 partial / 0 fail; factuality, hallucination, citation correctness and tone are 11/11 pass; the single partial is `fact-002` refusal. The ref rate equals the k=5 retrieval recall, i.e. retrieval remains the binding constraint, not the model. See `data/eval/README.md`.
>
> **Scoring worksheet (2026-12-06):** `node tools/scoring-worksheet.js` regenerates
> `data/eval/rubric-scoring.md` and `data/eval/rubric-scores.template.jsonl` from the eval set and
> the answer run. It assigns **no scores** — every dimension is blank for the owner. The gap is now
> closed: the owner dictated scores in the 2026-12-06 session and they are recorded verbatim in
> `data/eval/rubric-scores.jsonl` (11/11 rows, no blanks; `node tools/summarize-scores.js`).
>
> **Scaffold status (2026-12-04, superseded):** the fixed system prompt, `content-writer` agent, `draft-youtube-short` skill, lexical RAG context tool, and eval harness exist. A **2-case smoke test** (`fact-001`, `fact-002`) ran through the agent and validated the harness; the full 11-case eval had not been generated at that point. Retrieval recall was the BM25 measurement in `data/eval/README.md`; semantic retrieval remains `TODO`.
>
> **Drafting smoke test (2026-12-04):** the agent produced a valid `status: "draft"` post object with `source_refs`, captions, alt text, and the exact disclaimer. **One citation was misapplied:** it used page 4's "normal rate is 12" as a resting breathing rate, but that sentence is in a CPR context. This is not a scored result; it shows why human/rubric review is required and is a candidate eval case.

---

## Objective

Create an OpenCode **custom agent** that knows your topic/style, retrieves your owned data, drafts platform content, stays honest, and is **measured** against Phase 1's eval set. Ship a **manual** workflow first.

## Why

Prompt + RAG on a strong model is often better than a small fine-tuned model, costs no GPU, updates instantly, and keeps facts verifiable. If baseline already passes your eval, **skip Phase 3**. Only proceed to fine-tuning on a **measured gap**.

## Inputs

- Phase 1 knowledge base + eval set + system prompt.
- Your OpenCode paid plan; chosen model; optional custom provider.

## Steps

### A. Agent configuration (OpenCode V2; verified)
1. **Custom agent** `.opencode/agents/<name>.md` (or JSONC `agents`). Frontmatter + body=system prompt; `mode` (`primary`/`subagent`/`all`); `model` (`provider/model#variant`); `permissions` (allow/ask/deny); `default_agent`. Body replaces base prompt; project instructions/skills/references still added.
2. **`AGENTS.md`** + `instructions` + `references`: topic rules, brand voice, "always cite sources", "never invent facts", output schema, AI-disclosure default, forbidden topics.
3. **Skill(s)** `.opencode/skills/<id>/SKILL.md`: e.g., "draft LinkedIn post", "draft X thread", "draft Instagram caption", "compliance check"; bundle templates/references; `description` so it's discoverable.
4. **RAG hookup:** retrieve relevant chunks (your store) and inject into context; require **citations**; instruct "if not in sources, say you don't know." Could expose retrieval as a **tool/MCP**.
5. **Model:** use your paid OpenCode model; or (Phase 3) a **custom provider** to local/fine-tuned model. Per-agent `model`.
6. **Permissions:** least privilege; deny edits/shell where not needed for a drafting agent; restrict web; human approval.

### B. RAG quality
7. Verify retrieval returns correct chunks + sources; tune chunking/embeddings/top-k; dedupe; rerank if available; keep citations attached to claims.

### C. Evaluate (honest)
8. Run your **eval set**; record **factuality vs. sources, hallucination, tone, format/schema compliance, citation correctness, refusal**; compare **base vs. +RAG vs. +agent**. Save scores. No claiming improvement without measurement.

### D. Manual output
9. Draft per-platform content; **you approve**; no auto-posting yet.

## Deliverables

Target: `.opencode/agents/<name>.md`, `.opencode/skills/**`, `AGENTS.md`, platform templates, RAG retrieval, `eval/results-baseline.*`, manual drafting command (e.g., `opencode run --model ...`).

Built so far (2026-12-04):

| Target | File | State |
|---|---|---|
| Custom agent | `.opencode/agents/content-writer.md` | Done; `mode: primary`, least-privilege permissions |
| Skills | `.opencode/skills/draft-youtube-short/` | Done (Shorts only; other platforms `TODO`) |
| Project rules | `AGENTS.md`, `prompts/system_prompt.md`, `opencode.json` | Done |
| RAG retrieval | `tools/rag-context.js` (BM25) | Done, lexical only |
| Manual drafting command | `opencode run --agent content-writer "..."` | Works (smoke-tested) |
| Platform templates | — | Only YouTube Shorts so far |
| `eval/results-baseline.*` | — | **Partial**: `answers-baseline.jsonl` + `check-results.json` exist (mechanical only); no rubric score file |

## Acceptance criteria

- Baseline measured on eval set; you can state scores. → **Met.** A full 11-case answer run exists and is mechanically scored (refs 7/11, refusals 2/2, disclaimers 3/3, flags 0) **and human-scored** (`rubric-scores.jsonl`): overall 10 pass / 1 partial / 0 fail. Retrieval is still the binding constraint on ref coverage.
- Citations correct; no fabrication in spot checks; schema valid. → **Improved.** 0/11 answers cited a ref outside their context and 9/9 quoted claims were found in the corpus (2026-12-06 run); schema + disclaimer + alt text passed on `format-011`. Citation *correctness inside* an answer is still not rubric-scored. An earlier drafting smoke test (2026-12-04) misapplied one citation (page 4 "normal rate is 12" used as a resting rate — that sentence is in a CPR context).
- Retrieval returns right chunks. → **Measured, lexical only:** 0.636 micro recall @ k=5 after the corpus grew to 23 chunks (0.818 with the original 17 chunks, 2026-12-01).
- You can produce a decent draft for at least one platform with manual approval. → **Structurally yes** (valid draft object); content quality not yet reviewed.

## OpenCode notes

- Verified V2: custom agents, skills, instructions/references, permissions, per-agent model; `opencode run --model`; custom provider + Ollama/vLLM/LM Studio; Console inference + embeddings; MCP; CLI/SDK/server. Re-verify current docs. See [`appendix-opencode.md`](appendix-opencode.md).
- **Free models inside OpenCode only**; external apps need paid/Go + key (per docs); can't verify your plan.

## Compliance notes

- No fabrication; cite sources; human approval; AI disclosure; no PII/secrets in context; least privilege.
- Don't commit API keys; use `{env:...}`.

## Next

Phase 3 — optional fine-tune ([`phase-3-fine-tune.md`](phase-3-fine-tune.md)). If baseline already passes eval, **skip to Phase 4** ([`phase-4-content-pipeline.md`](phase-4-content-pipeline.md)).
