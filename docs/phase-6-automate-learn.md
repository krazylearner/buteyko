# Phase 6 — Automate + learn

**Goal:** Run the pipeline repeatedly and safely; monitor quality + policy; use real analytics to improve data, templates, and (if kept) the fine-tune; **retain human oversight**. Nothing is set-and-forget.

---

## Objective

Schedule recurring content runs; keep a **human-approval** gate; monitor hallucination/brand/policy; track honest metrics; iterate dataset + templates + model with eval discipline; keep a **kill switch**.

## Why

Value comes from a reliable loop, not a one-off. Automation amplifies both good output and mistakes; safety + measurement must scale with it. Honest feedback (what worked, what failed, what broke policy) improves the system without fooling yourself.

## Inputs

- Working Phase 4 + Phase 5; metrics; eval set; approval workflow; budget.

## Steps

### A. Scheduling

> **Project note (2026-12-13):** the publishing calendar is **Postiz**. Automation in this repo
> may draft, check and create a Postiz **draft**, but it must not approve, schedule or publish.
> Postiz owns cadence, rate limits and time zones.

1. **Cron** / scheduler / **n8n**; or **OpenCode automations** in this harness (at / every / cron / event) to run a prompt or code unattended. Schedule e.g. "draft today's posts → notify for approval"; **approval still human**; **not** auto-publish unless explicitly allowed + safe. **Idempotency**; don't duplicate on re-run. 
2. Respect platform **cadence + rate limits** + quiet hours; per-platform scheduling; timezone correctness. 

### B. Human oversight retained
3. Approval queue + **notifications**; **dry-run**; **pause + kill switch**; per-platform disable; **review samples**; **audit log**; can correct/stop. (OpenCode supports ask/allow/deny + human confirmation; keep publishing side effects gated.) 

### C. Monitoring + honesty
4. Track **hallucination** rate; **schema** validity; **citation** correctness; **policy/ToS** violations; **failed** publishes; **rate-limit** hits; **cost** + latency; **engagement** honestly. Alerts. Don't report success you didn't verify. Keep logs + the ability to **retract/delete** where the platform allows (know which actions are reversible). 

### D. Feedback loop
5. Store published posts + metrics; learn what works (hooks, length, timing, format, topics); **update templates + briefs**; **add high-performing + corrected examples** to RAG + fine-tune datasets; re-run **eval** before promoting a new model/prompt. **Avoid overfitting to noise; keep a held-out eval; keep human review.** 
6. Re-**fine-tune** periodically **only** if eval shows a gap; keep baseline fallback; version models + datasets; track **licenses**. 

### E. Cost + reliability
7. Budget caps; model + platform cost tracking; retry/backoff; graceful degradation (fall back to baseline model / pause); no silent failures. 

## Deliverables

- Scheduling config; approval + notifications; kill switch + dry-run; monitoring + alerts; honest metrics dashboard; audit log; feedback pipeline updating RAG/templates/(optional) fine-tune; versioning; runbook.

## Acceptance criteria

- Recurring runs work; no duplicates; **approval still required**; kill switch + dry-run work.
- Honest metrics; alerts on failure/policy/hallucination signals; audit retained.
- Improvements ship only after **eval** confirms; baseline fallback available; cost bounded; can pause everything instantly.

## OpenCode notes

- **OpenCode automations** (this harness) or external scheduler + `opencode run` / SDK / server; keep side effects gated; no hidden actions. Re-verify current docs. See [`appendix-opencode.md`](appendix-opencode.md).

## Compliance notes

- Maintain **platform ToS + AI disclosure + rate limits + no spam**; **honest reporting**; **no claiming unmeasured results**; privacy + licenses; audit + oversight retained. 

## Done

You now have phased plans for Phases 0–6 + appendices. Next: implement Phase 0/1/2 first; re-verify OpenCode + platform docs at build time.
