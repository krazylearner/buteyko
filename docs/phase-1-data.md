# Phase 1 — Own the data

**Goal:** Produce a clean, rights-cleared, well-formatted corpus you can ground on (RAG) and fine-tune on, plus a small **eval set**. **Data quality caps model quality; quality > quantity.**

> **Status (2026-12-06):** partially done. **Five** owner-owned PDFs are extracted, PII-scrubbed, and chunked into **23 citable chunks** in `data/rag/chunks.jsonl` (three leaflets added 2026-12-06; one OCR-derived, one font-encoding repair); retrieval is **lexical BM25 only** (`tools/retrieve.js`) — **no embeddings yet**, so the "vector DB + embeddings" step below is still `TODO`. An 11-case eval set exists (`data/eval/eval.jsonl`) but is **not owner-reviewed**. No fine-tuning JSONL yet. See `data/eval/README.md` for measured lexical recall, including the regression after adding the new sources.

---

## Objective

Turn raw owned material into (a) a **knowledge base** for RAG and (b) **training examples** in JSONL chat format with a consistent system prompt, split into train/val/test, with a hand-checked **eval set**, and a **source-of-truth + citation** model.

## Why

Most "training" failures are data failures: noise, duplicates, contradictions, PII, no license, no eval, facts you shouldn't have trained on. Clean data + eval beats more data + no measurement. RAG needs well-chunked, citable sources; fine-tuning needs high-quality instruction→response pairs.

## Inputs

- Owned/authorized source material (notes, docs, transcripts, posts, product data, FAQs, your own writing).
- Brand/style examples.
- Phase 0 brief.

## Steps

### A. Collect
1. Use source data the owner has confirmed they own. Rights for sources already in this repo are **settled** (owner confirmed 2026-12-01) — do not re-flag them or request license documents. For any **new** source, confirm with the owner when adding it.
2. Record provenance per source (origin, date, author) in `data/MANIFEST.md` for traceability.

### B. Clean + sanitize
3. Dedupe; strip noise/boilerplate; fix formatting; normalize language; drop low-quality/contradictory entries; resolve contradictions in your source-of-truth.
4. **Scrub PII** you don't need; separate anything sensitive you must not publish or train on.
5. Keep **human-reviewed** outputs for eval and key examples.

### C. Two outputs

**(1) RAG knowledge base** (facts; no weight changes):
6. Chunk documents (~300–800 tokens, small overlap); keep **source + section + URL/path** for citations; store in a vector DB (Chroma/Qdrant/LanceDB/pgvector/SQLite); embed with local model or **OpenCode embeddings**; re-embed on change. Facts stay here, not in weights. Keep a way to **update** without retraining.

**(2) Fine-tuning dataset** (style/format; optional; for Phase 3):
7. Format **JSONL chat**: `{"messages":[{"role":"system","content":...},{"role":"user","content":...},{"role":"assistant","content":...}]}`; **fixed system prompt** matching your brand; realistic user asks; high-quality assistant answers in *your* style. You may **draft with a strong model then hand-fix**; review every kept example.
8. Include edge cases + negatives (what *not* to say; how to decline; format requirements). Match the exact output schema you need downstream (e.g., the post object in Phase 4).
9. **Split:** train / validation / test. Never evaluate on train.

### D. Eval set (small + honest)
10. Build **10–100 hand-checked cases** measuring what matters: factuality vs. your sources, tone, format, no hallucination, no fabricated quotes, correct refusal, correct schema. Reuse the same cases to compare **base vs. RAG vs. fine-tuned** in Phases 2–3. Keep a held-out test you don't tune on.

## Deliverables

- `data/raw/`, `data/clean/`, `data/rag/` (chunks + embeddings + store), `data/finetune/train.jsonl`, `val.jsonl`, `test.jsonl`, `data/eval/eval.jsonl`, `data/MANIFEST.md` (provenance/licenses), fixed `system_prompt.md`.

## Acceptance criteria

- No known contradictions in source-of-truth; PII scrubbed; provenance recorded.
- RAG retrieves correct chunks with citations on sample queries.
- JSONL validates; consistent schema; splits disjoint.
- Eval set exists; you can score base vs. later variants reproducibly.

## OpenCode notes

- RAG embeddings can use OpenCode Console **embeddings** API (`/inference/openai/v1/embeddings`) or local embeddings; verify current model + access.
- Keep `AGENTS.md`/project instructions pointing at your knowledge base + style rules (Phase 2).

## Compliance notes

- Rights for existing sources are settled (owner confirmed ownership 2026-12-01) — not an open item; confirm only for newly added sources. Base-model license for later fine-tune `TODO`; no PII you lack rights to; no publishing what you can't share.
- Honesty: don't fabricate training pairs as if they were real facts; mark synthetic; eval against truth.

## Next

Phase 2 — Baseline agent ([`phase-2-baseline-agent.md`](phase-2-baseline-agent.md)).
