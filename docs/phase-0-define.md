# Phase 0 — Define

**Goal:** Turn the vague idea into concrete, checkable decisions before writing code. Nothing is built yet; output is a one-page brief + answers to the open questions.

> **Status (2026-12-04):** the owner answered the remaining decision items — forbidden topics, AI-disclosure wording, training exclusions, source types, DB/scheduler, content types, feedback metric, and media. Record: [`phase-0-open-decisions.md`](phase-0-open-decisions.md). **External verification** (YouTube account/API/ToS, OpenCode console key/embeddings) and **formal acceptance** are still open.

---

## Objective

Decide **what** you're building, **who** it's for, **which** platforms, **what data** you have, **what success means**, **budget**, **hardware**, **privacy**, and **autonomy**. Make the **hybrid** choice explicit: RAG vs. fine-tune vs. both (almost always both, starting RAG-first).

## Why this phase

Every later decision depends on these answers. Honest scoping prevents wasted fine-tuning (e.g., trying to inject facts via weights when RAG is the right tool), wasted money, compliance surprises, and unclear success. A small clear brief is cheap insurance.

## Inputs

- Your topic + any owned data samples.
- List of target social platforms + whether you have business/creator accounts.
- Your OpenCode paid plan details (check console).
- Your machine (you're on **Windows**; check GPU) + any cloud budget.
- Legal/brand constraints.

## Steps

1. **Write a one-page brief:**
   - **Topic** (what the agent knows/brand voice).
   - **Goal** (personal brand / business marketing / educational / internal).
   - **Success metric** + honest baseline (e.g., consistent voice + N posts/week + measured engagement; *not* "sounds smart").
   - **Audience** + language(s).
   - **Cadence** + which platforms.
2. **Inventory data** (see Phase 1 for prep): what exists, volume, format, ownership/license, freshness, PII, what you'll *not* train on.
3. **Decide training mode:** start **RAG + custom agent**; note a **fine-tune** trigger (a measured eval gap). Decide **not** from-scratch.
4. **Decide hardware/model serving:** local **Ollama/vLLM** vs. **OpenCode** models vs. **cloud GPU** vs. **hosted fine-tuning**; **Windows + WSL2** for training; check **VRAM**.
5. **Decide privacy:** local/offline vs. hosted; data-retention; PII scrubbing.
6. **Decide autonomy:** **human-approval before publishing** (recommended) vs. scheduled auto-publish after approval; per-platform.
7. **Decide stack:** TypeScript/Node vs. Python; DB; scheduler.
8. **Check compliance:** platform ToS + app approvals + **AI disclosure** + licensing + local law; budget.

## Deliverables

- `brief.md` (one page).
- Answered **open-question checklist** (below).
- Data inventory + rights note.
- Success metrics + eval plan pointer.
- Hardware/budget/privacy/autonomy decisions.

## Acceptance criteria

- You can state topic, goal, platforms, success metric, training mode, hardware, privacy, autonomy, budget in one page.
- No unanswered question blocks Phase 1.
- Compliance constraints named.

## OpenCode notes

- Confirm your **OpenCode paid** plan + any **OpenCode Go** + **OPENCODE_API_KEY** + Console key setup in your console; verify **free models inside OpenCode only** vs. external apps needing paid/Go + key (per current docs).
- Note **local custom provider** path (Ollama/vLLM) you may use in Phase 3.
- See [`appendix-opencode.md`](appendix-opencode.md).

## Compliance notes

- Identify **AI-disclosure** obligations per platform + law.
- Confirm **rights/licenses** for training data + base model + outputs + platform content rules.
- Confirm **privacy** posture.
- See [`appendix-compliance.md`](appendix-compliance.md).

## Open-question checklist (answer these)

1. **Topic + data:** topic? volume? format? freshness? PII? what won't you train on? Rights for existing sources settled (owner confirmed ownership 2026-12-01) — not an open question; confirm only for newly added sources.
2. **Goal:** personal brand / business / educational? success metric? honest baseline?
3. **Platforms:** which socials? business/creator accounts? app + **approval** status? API tier/budget per platform?
4. **"Training":** **RAG** vs. **fine-tune** vs. **both**? factual accuracy vs. your sources required? style/persona requirements?
5. **Hardware:** **Windows** + **NVIDIA GPU + VRAM**? **WSL2**? CPU-only? cloud GPU? OpenCode-only (no local training)?
6. **Budget:** model/API costs; training/compute; platform API fees; scheduler; total ceiling?
7. **Privacy:** everything **local/offline**? hosted OK? data-retention? PII handling?
8. **Autonomy:** always **approve** before posting? auto-publish after approval on a schedule? per-platform rules?
9. **Language/stack:** TypeScript or Python? existing repo? UI needed?
10. **Jurisdiction:** local law on AI disclosure / advertising / copyright / data / consumer protection?
11. **OpenCode:** exact paid plan benefits? use Console inference + key? BYOK? embeddings? Go?
12. **Cadence/output:** posts per week per platform? content types (text/image/video/carousel)?
13. **Brand safety:** topics to avoid; facts that must always be exact; required disclaimers; disclosure wording?
14. **Media:** generate images/video/voice? likeness/music rights for newly added media? alt text? (Rights to existing sources are settled — owner confirmed 2026-12-01.)
15. **Feedback:** which metrics to track; how to feed back into dataset/templates?

## Next

Phase 1 — Own the data ([`phase-1-data.md`](phase-1-data.md)).
