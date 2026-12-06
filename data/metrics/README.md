# Metrics

**Decision (2026-12-04):** the platform success metric is **raw views** (owner-selected).
Eval-quality metrics are tracked separately because they are part of the project success metric
in `docs/brief.md`; they are not replaced by views.

## What to log per Short

| field | notes |
|---|---|
| `post_id` / `idempotency_key` | links back to the post object |
| `published_at` | timestamp |
| `views` | raw view count (primary platform metric) |
| `eval_scores` | factuality vs. sources, citation correctness, disclaimer present, schema valid, overclaim flags |
| `human_edits` | what a human changed before publishing |

Optional fields (not required by the 2026-12-04 decision): impressions, CTR, average view
duration, likes, comments, shares, saves, net subscribers.

## Review cadence

- Weekly review of raw views + eval scores.
- Feed findings into **templates and eval cases**, not into model weights.
- Keep the audit trail; do not report unmeasured improvement.

## Honesty note

Raw views alone do not measure content quality. Report them alongside the eval scores, and do not
claim a quality improvement that was not measured on the held-out eval set.
