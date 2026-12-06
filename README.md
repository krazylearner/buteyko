# Buteyko content agent — Phase 2 baseline

RAG-grounded content agent for Buteyko-style breathwork education.
Current state: Phase 1 lexical RAG + Phase 2 scaffold. **Only a 2-case smoke test has been run; the full eval has not been generated or scored.**

## What exists

- `data/rag/chunks.jsonl` — 23 citable chunks from five owner-owned PDFs (one OCR-derived).
- `tools/retrieve.js` — BM25 lexical retriever (no embeddings).
- `tools/rag-context.js` — citation-ready context block for the agent.
- `prompts/system_prompt.md` — fixed system prompt (loaded by `opencode.json`).
- `.opencode/agents/content-writer.md` — custom OpenCode agent.
- `.opencode/skills/draft-youtube-short/` — Shorts drafting skill + post-object schema.
- `data/eval/eval.jsonl` — 11 starter cases, not yet owner-reviewed.
- `tools/eval-retrieval.js` — lexical recall measurement.
- `tools/eval-answers.js` — answer collection harness.
- `tools/check-answers.js` — mechanical checks only.

## Quick start

Retrieval (offline, no keys):

```sh
node tools/retrieve.js "normal breathing volume" 5
node tools/rag-context.js "normal breathing volume" 5
```

Draft with the agent (uses your OpenCode plan; model inherited unless you pass `--model`):

```sh
opencode run --agent content-writer "Draft a 30-second Short about normal breathing volume at rest."
```

Eval:

```sh
node tools/eval-retrieval.js
node tools/eval-answers.js
node tools/eval-answers.js --run --model <provider/model>
node tools/check-answers.js
```

## Honesty notes

- Retrieval is lexical BM25, not semantic embeddings.
- The eval set is not owner-reviewed.
- `check-answers.js` does not score factuality.
- Nothing publishes; every draft is `status: "draft"` for human review.
