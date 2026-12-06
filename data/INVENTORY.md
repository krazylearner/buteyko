# Source inventory

**Status (2026-12-04):** source **types** identified by the owner. Per-type volume, format,
freshness, and PII details are still `TODO` — do not invent them. Rights for all existing sources
are settled (owner confirmed 2026-12-01); for any **new** source, confirm with the owner when
adding it to `data/MANIFEST.md`.

**Update (2026-12-06):** three more PDFs were added at the owner's request (5 PDFs, 20 pages total
— see `data/MANIFEST.md`). The non-PDF rows below remain `TODO`.

## Types the owner reports having

| type | have? | format | volume | freshness | PII? | use (rag / finetune / style) | notes |
|---|---|---|---|---|---|---|---|
| PDFs (5) | yes | PDF | 20 pages | 2011, 2017, 2018, 2021, 2026 | scrubbed | rag | `HV-CARDIO-2017`, `KOLB-CHV-1.2`, `BBA-DESENS-2021`, `BBA-COUGH-2026`, `RBH-NOSE-2018` — see `data/MANIFEST.md` |
| Videos | yes | `TODO` | `TODO` | `TODO` | `TODO` | `TODO` | owner-owned |
| Transcripts | yes | `TODO` | `TODO` | `TODO` | `TODO` | `TODO` | of the owner's videos |
| Past social posts | yes | `TODO` | `TODO` | `TODO` | `TODO` | `TODO` | owner's own posts/captions |
| Notes / docs | yes | `TODO` | `TODO` | `TODO` | `TODO` | `TODO` | |
| Images / graphics | yes | `TODO` | `TODO` | `TODO` | `TODO` | `TODO` | |
| Audio / voice | yes | `TODO` | `TODO` | `TODO` | `TODO` | `TODO` | |
| Courses | no | — | — | — | — | — | not listed by the owner (2026-12-04) |

## Owner decision on training exclusions (2026-12-04)

Owner answered **"no limit"** — no additional training exclusions.

## Next steps

1. Fill the `TODO` cells per type (format, volume, freshness, PII, intended use).
2. For each new source, record provenance in `data/MANIFEST.md` before use.
3. Scrub PII before cleaning/RAG/fine-tuning.
4. Keep train/val/test and the held-out eval set disjoint.
