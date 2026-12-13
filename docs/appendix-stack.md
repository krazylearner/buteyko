# Appendix — Recommended stack (opinionated starting point)

> One concrete suggestion, not a requirement. Verify current versions/licenses. You're on **Windows**. **No secrets in repo.**

## Core recommendation

- **Orchestration/agent:** **OpenCode** (custom agent + skill + `AGENTS.md` + MCP + your **paid OpenCode models**; optional custom provider to local/fine-tuned model; CLI/SDK/server; verify current V2). 
- **App language:** **TypeScript + Node** (smoothest with `@opencode/client`; n8n-friendly) **or** **Python + FastAPI** (smoothest for fine-tuning + RAG). 
- **Data + RAG:** **Postgres + pgvector** (prod) **or** **SQLite + Chroma/LanceDB/Qdrant** (local); local embeddings **or** OpenCode **embeddings**; chunking + citations. 
- **Model serving (if fine-tuned):** **Ollama** (GGUF; native Windows) **or** **vLLM** (OpenAI-compatible; WSL2/Linux); fine-tune via **Unsloth / Axolotl / LLaMA-Factory / HF TRL+PEFT** (**WSL2** on Windows); cloud GPU or hosted tuning fallback. 
- **Queue + storage:** **Postgres/SQLite** + worker; or **n8n**. 
- **Distribution (chosen 2026-12-13):** **self-hosted Postiz** (AGPL-3.0) — owns approval, scheduling, publishing, retries, rate limits and the platform adapters. This repo talks to its public API (`/api/public/v1`) and creates a **draft**. Alternatives kept for context: Buffer/Hootsuite/Later, n8n, own adapters on official APIs, MCP. 
- **Media:** **MoneyPrinterTurbo** (MIT, renders Shorts) + **FFmpeg**; `PEXELS_API_KEY` or a licensed local library for B-roll; TTS; captions; alt text. 
- **Approval + audit:** human approval **inside Postiz**; local audit log for drafts; **dry-run** + kill switch on the handoff. 
- **Scheduling:** **Postiz** owns the publishing calendar; **cron** / **OpenCode automations** may only produce/check drafts and create Postiz drafts. 
- **Secrets:** env + secret manager; `{env:...}`; never commit. 

## Layer map (Phase-aligned)

```
[Your owned data]
   -> clean/format (JSONL chat + chunked corpus + provenance)        [Phase 1]
   -> eval set                                                       [Phase 1]
   -> RAG store (vector DB + embeddings + citations)                 [Phase 1/2]
   -> OpenCode custom agent + skills + AGENTS.md + MCP               [Phase 2]
        model: paid OpenCode  OR  custom provider -> Ollama/vLLM     [Phase 2/3]
   -> (optional) QLoRA small LLM (Unsloth/Axolotl) -> GGUF -> Ollama [Phase 3]
   -> content pipeline: brief->retrieve->draft->compliance->APPROVE  [Phase 4]
   -> post object store                                              [Phase 4]
   -> distribution: scheduler OR per-platform adapters (official APIs)[Phase 5]
   -> analytics feedback + automation + monitoring                   [Phase 6]
```

## Minimal honest MVP

Own docs folder → simple RAG (local embeddings + SQLite/Chroma/Qdrant) → **OpenCode custom agent** (paid models; no fine-tune) → CLI drafting **one** platform → **you approve** → post manually or **one** platform API → measure on eval set. Then add fine-tuning + scheduler + more platforms. 

## What NOT to do

- Don't train from scratch for this. 
- Don't fine-tune to inject facts; use RAG. 
- Don't auto-publish unreviewed factual/brand content. 
- Don't skip eval; don't claim unmeasured improvement. 
- Don't commit secrets; don't train on data you lack rights to; scrub PII. 
- Don't rely on memory for current model names/licenses/API shapes/pricing; verify. 
- Don't assume your OpenCode plan includes social posting or training GPU. 
