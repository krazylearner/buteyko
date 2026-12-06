# Phase 3 — (Optional) Fine-tune a small LLM

**Goal:** QLoRA/LoRA fine-tune a small open model on your Phase-1 JSONL **only if** Phase 2 baseline has a **measured gap** that prompt + RAG can't close (typically **tone/style/format/domain vocabulary**). Serve locally; plug into OpenCode; **keep only if it beats baseline on your eval set**. **Keep facts in RAG.**

---

## Objective

Produce a small, locally-served model that matches your voice/format better than baseline, wired into OpenCode as a **custom provider**, with honest eval + license checks. **This phase is optional.**

## Why (and why not)

- **Worth it for:** consistent persona/tone, strict output schema, domain-specific phrasing, reduced prompt length, privacy/local control, offline.
- **Not reliable for:** injecting facts, current info, citations, reasoning depth. Those need **RAG** + stronger base + **human verification**. Small models **hallucinate**.
- **Skip if** baseline (Phase 2) already passes eval, or you can't measure improvement. **Don't train from scratch.**

## Inputs

- Phase 1 `train.jsonl` / `val.jsonl` / `test.jsonl`, fixed system prompt, **eval set**, baseline scores.
- Chosen **base model** + **license** (commercial/fine-tune/derivative).
- **Windows** machine → **WSL2**; GPU/VRAM or cloud; or hosted fine-tuning service.

## Steps

### A. Choose base model + license
1. Pick a current small open **instruct** model (e.g., from **Qwen / Llama / Mistral / Phi / Gemma** families; check Hugging Face for today's best small sizes — my knowledge has a cutoff). **Verify license** allows fine-tuning, commercial use, and any planned redistribution; note attribution. Don't rely on remembered model names; confirm current.

### B. Choose method + tooling
2. **QLoRA / LoRA** (4-bit + adapters; low VRAM). Tools: **Unsloth** (fast, low-memory, **GGUF export** for Ollama), **Axolotl**, **LLaMA-Factory**, or **HF TRL + PEFT + transformers**. Unsloth/Axolotl are friendlier than raw TRL.
3. Hyperparameters: modest LoRA rank/alpha; few epochs; watch val loss; avoid overfitting; keep a **held-out test**. Don't invent numbers; tune on your eval.

### C. Hardware / environment
4. **Windows:** run training under **WSL2** (Linux). **NVIDIA GPU**: ~8GB VRAM OK for 1–3B QLoRA; ~12–24GB for 7–14B QLoRA; verify. **CPU-only** works for tiny models but is slow. **No GPU:** **Google Colab**, **cloud GPUs** (RunPod/Lambda/Modal/vast.ai, etc.), or **hosted fine-tuning APIs** (Hugging Face/Together/Fireworks/etc.; verify current). Honest note: **OpenCode paid sub does not provide training compute.**

### D. Train + evaluate honestly
5. Train; save adapter; merge or keep adapter. **Evaluate on your held-out eval set:** factuality-vs-source (with RAG), hallucination, tone, **format/schema**, citation, refusal. **Compare base vs. +RAG vs. fine-tuned vs. fine-tuned+RAG** under identical conditions. **Keep only if it measurably wins**; report cost + latency too. (A check only counts if it could have shown the claim was wrong.)

### E. Serve + wire into OpenCode
6. **Export GGUF** (e.g., Unsloth) → **Ollama** (native Windows OK; `ollama create` custom model; serves OpenAI-compatible `/v1`); or **vLLM** / **llama.cpp server** / **LM Studio** (OpenAI-compatible; vLLM best on WSL2/Linux). 
7. **OpenCode custom provider** (verified V2): `providers.<id>` with `package: "@opencode/ai/providers/openai-compatible"`, `settings.baseURL`, `settings.apiKey: "{env:...}"`, `models.<id>` (+ `modelID`, capabilities, limits); select `provider/model`. **Ollama/LM Studio/vLLM auto-discovery** also available. **No secrets committed.** Set tool capability honestly (local models may need tool-calling flags, e.g., vLLM `--enable-auto-tool-choice`; discovered models may start with tools disabled).
8. Point your Phase-2 agent's `model` at the fine-tuned provider; **keep RAG**.

## Deliverables

- `model/` adapter + merged + GGUF; serving instructions; OpenCode provider config; **license note**; **eval results vs. baseline**; honest write-up (what improved, what didn't, cost/latency).

## Acceptance criteria

- Eval shows **measured** improvement on target metrics vs. baseline (and you didn't regress factuality/hallucination).
- Model serves locally; OpenCode agent uses it; RAG still active.
- License + data-rights documented.
- Cost + latency acceptable.
- You can **revert to baseline** trivially.

## OpenCode notes

- Verified custom provider + Ollama/vLLM/LM Studio; `modelID`; `capabilities`; `limit`; env substitution; don't commit keys. Re-verify current docs. See [`appendix-opencode.md`](appendix-opencode.md).
- Fine-tuned model still needs honest capability flags; small local models may be weaker at **tool calling** and **long context**; test before relying in an agentic loop.

## Compliance notes

- **Base-model license** (commercial, fine-tune, derivative); **training-data rights**; no PII; outputs you publish are your responsibility; honest eval; AI disclosure downstream. Don't claim quality you didn't measure.

## Next

Phase 4 — Content pipeline ([`phase-4-content-pipeline.md`](phase-4-content-pipeline.md)).
