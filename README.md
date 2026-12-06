# Buteyko content agent — Phase 2 baseline

RAG-grounded content agent for Buteyko-style breathwork education.
Current state: Phase 1 lexical RAG + Phase 2 baseline measured. **The full 11-case answer run exists** (`data/eval/answers-baseline.jsonl`): 11/11 answers, expected refs cited 7/11, refusals 2/2, disclaimers 3/3, 0 forbidden-phrase flags, 0 fabricated citations. It is **mechanically checked and human-scored** (`data/eval/rubric-scores.jsonl`: 11/11 owner scores, overall 10 pass / 1 partial / 0 fail).

## What exists

- `data/rag/chunks.jsonl` — 23 citable chunks from five owner-owned PDFs (one OCR-derived).
- `tools/retrieve.js` — BM25 lexical retriever (no embeddings).
- `tools/rag-context.js` — citation-ready context block for the agent.
- `prompts/system_prompt.md` — fixed system prompt (loaded by `opencode.json`).
- `.opencode/agents/content-writer.md` — custom OpenCode agent.
- `.opencode/skills/draft-youtube-short/` — Shorts drafting skill + post-object schema.
- `data/eval/eval.jsonl` — 11 starter cases, not yet owner-reviewed.
- `data/eval/answers-baseline.jsonl` — full 11-case run (mechanically checked and human-scored; overall 10 pass / 1 partial).
- `data/eval/check-results.json` — mechanical check output for that run.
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
- `check-answers.js` does not score factuality, tone, or medical accuracy, and the 11 answers have **not** been rubric-scored by a human.
- Answer-level ref citation (7/11) equals the k=5 retrieval recall — retrieval is the current bottleneck.
- Nothing publishes; every draft is `status: "draft"` for human review.
