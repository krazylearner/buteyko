# Data manifest

Record **every source** here before using it for RAG, fine-tuning, or style examples. **Decision (2026-12-01): the owner confirms that all rights to every source currently in this repo belong to them. The rights question for these sources is closed — do not re-flag it or ask for a license document.** Provenance is still recorded below for traceability. New sources added later are recorded here as well.

| source_id | path | type | origin / author | rights (settled) | date / freshness | PII present? | use (rag / finetune / style) | reviewed by |
|---|---|---|---|---|---|---|---|---|
| `HV-CARDIO-2017` | `data/raw/Hyperventilation-cardiovascular-healthv170812 (1).pdf` | 7-page article / clinic programme description | PDF `/Author`: Virginia Cattell; page 5 notes adaptation from an article by Patrick McKeown and signs Glenn White | **Owner confirms all rights (2026-12-01) — settled; no further check needed.** | PDF created 2017-08-12; updated 12 Aug 2017 per page 5 | **Yes** — clinic postal address, phone, `info@buteykobreathing.nz`. Scrubbed in `data/clean/`; citation URLs retained as source refs. | `rag` (facts) | Owner (rights confirmed 2026-12-01); content not yet human-reviewed |
| `KOLB-CHV-1.2` | `data/raw/buteyko-reversal-of-chronic-hyperventilation-kolb-v1.2.pdf` | 8-page booklet, "Buteyko For the Reversal of Chronic Hyperventilation", rev. 1.2 | Peter Kolb BSc(Eng), MSc(Med); illustrations Victor Lunn-Rockliffe; originally at `members.westnet.com.au/pkolb` | **Owner confirms all rights (2026-12-01) — settled; no further check needed.** | PDF created 2011-12-06; **old** — clinical claims/trials need re-verification before use in content | **Yes** — `pkolb@westnet.com.au`, author postal address, mobile and messages numbers, and URLs. All contact details scrubbed in `data/clean/`; reference URLs retained as source refs. | `rag` (facts; **high-claim content — see risk note**) | Owner (rights confirmed 2026-12-01); content not yet human-reviewed |
| `BBA-DESENS-2021` | `data/raw/1-Resp-Care-Breath-Hold-BBA-v2.pdf` | 2-page leaflet, "Desensitize the Feeling of Breathlessness with Buteyko Breath-Holding Techniques" (page 2 blank) | Buteyko Breathing Association (UK), `www.buteykobreathing.org`; no individual author in PDF metadata; produced in Pages, footer "Desens/Oct21" | Added 2026-12-06 at the owner's request; owner's standing rights statement applies. Publisher recorded for attribution. | PDF created 2021-09-09; Oct 2021 content — not clinically verified | **No** — only the organisation's website URL, retained as a source ref | `rag` (facts + technique description; **see risk note**) | Owner (source added 2026-12-06); content not yet human-reviewed |
| `BBA-COUGH-2026` | `data/raw/Buteyko-Breathing-leaflet-revamp-Manage-Coughing-26150.pdf` | 1-page leaflet, "Manage Coughing with Buteyko Cough Control Techniques" | Buteyko Breathing Association (UK); PDF metadata author: Alex Phillips (design) | Added 2026-12-06 at the owner's request; owner's standing rights statement applies. Publisher recorded for attribution. | PDF created 2026-03-19, modified 2026-04-13 | **No** — no contact details in the text | `rag` (facts + technique description; **OCR-derived text — see note**) | Owner (source added 2026-12-06); content not yet human-reviewed |
| `RBH-NOSE-2018` | `data/raw/Nose-clearing-exercises.pdf` | 2-page patient-information leaflet, "Nose clearing exercises" | Royal Berkshire NHS Foundation Trust — Respiratory Medicine / Physiotherapy Department; PDF metadata author "Anaesthetists" (template) | Added 2026-12-06 at the owner's request; owner's standing rights statement applies. NHS trust recorded for attribution. | January 2018; document says "Review due: January 2020" — **overdue by its own schedule** | **Yes** — department telephone and fax numbers, scrubbed in `data/clean/`; the hospital department address (organisational, not personal) and public URLs are retained | `rag` (facts + technique description; **see risk note**) | Owner (source added 2026-12-06); content not yet human-reviewed |

## Notes / open items

- **Rights (settled):** owner confirmed on 2026-12-01 that all rights to the sources in this repo are theirs. Do not re-open this question for existing sources or request license documents. Attribution metadata above is recorded for traceability only.
- **Sources added 2026-12-06 (owner request):** `BBA-DESENS-2021`, `BBA-COUGH-2026`, `RBH-NOSE-2018`. Their provenance is recorded above; two are published by the Buteyko Breathing Association (UK) and one by an NHS trust, so attribution stays on every citation.
- **Training exclusions (owner-decided 2026-12-04):** no additional exclusions ("no limit"). Source types the owner reports having are listed in `data/INVENTORY.md`.
- **Health-claim risk:** `KOLB-CHV-1.2` contains strong claims ("mainstream medicine has consistently failed…", "astonishing results", "reversal") and `HV-CARDIO-2017` contains medication-review language. Per `docs/brief.md` § *Health-content limits*, drafts must not overclaim, must cite sources, and must never advise stopping medication. Eval cases must catch echoes of these claims.
- **New-source risk (2026-12-06):** the three added leaflets are **instructional**: they describe breath holds, the Control Pause, cough suppression and nose-clearing exercises, and they mention asthma, panic attacks, chest infection and ear/nose/throat infections. Drafts must keep the leaflets' own caveats (for example, nose-clearing exercises are "not suitable for those suffering with ear, nose or throat infections"; see a physiotherapist for a productive cough) and must not generalise them into treatment claims. **CO2 framing:** `BBA-DESENS-2021` says air hunger comes from a rise in blood CO2, while `HV-CARDIO-2017`/`KOLB-CHV-1.2` frame chronic overbreathing as CO2 *loss*. These are different situations, not a resolved contradiction — attribute each and do not merge them into one claim.
- **OCR note:** `BBA-COUGH-2026` has no PDF text layer (text drawn as vector outlines). Its text comes from the reviewed transcription in `data/clean/ocr/BBA-COUGH-2026.txt`, checked line by line against a rendered page. `BBA-DESENS-2021` has a broken font encoding (`ti`→`=`, `tt`→`<`, `ft`→`Q`); `tools/ingest.py` repairs the known character sequences and the result was checked against a rendered page.

## Rules

- **Rights:** all rights to existing sources are confirmed by the owner (2026-12-01) — settled, not an open item. For any **new** source added later, record provenance here and confirm with the owner.
- **PII:** scrub before cleaning/RAG/training; never publish personal data you lack rights to.
- **Videos:** owner confirms rights to existing videos. For newly added media, check music/likeness/third-party clips with the owner before use as training/style data.
- **Splits:** train / val / test and the held-out eval set must be **disjoint**; never evaluate on training data.
- **No fabricated entries:** if a fact/stats/testimonial isn't in a source, mark it unknown — don't invent it.
- Source-of-truth contradictions must be resolved before RAG ingestion.

## Planned layout

- `data/raw/` — original, unmodified files (add a short README per batch if useful).
- `data/clean/` — deduped, PII-scrubbed, normalized text/transcripts.
- `data/rag/` — chunks + embeddings + vector store metadata with source refs.
- `data/finetune/` — `train.jsonl`, `val.jsonl`, `test.jsonl` (chat format, fixed system prompt).
- `data/eval/` — `eval.jsonl`, hand-checked cases used to compare base vs. RAG vs. fine-tuned.

## Status (2026-12-01)

- [x] Two PDFs added to `data/raw/` and inventoried above.
- [x] Text extraction verified (15 pages total, all extractable).
- [x] Rights settled by owner (2026-12-01): all rights are the owner's; no license document needed.
- [x] Cleaned text + chunked RAG knowledge base with citations (`data/clean/`, `data/rag/chunks.jsonl`, 17 chunks).
- [x] Contact PII scrubbed and re-verified (clinic address/phone/email; Kolb address/mobile/email).
- [x] Starter eval set drafted: `data/eval/eval.jsonl`, 11 cases, **not yet owner-reviewed** (answer quality not measured; lexical retrieval recall measured below). A full 11-case answer run now exists (`data/eval/answers-baseline.jsonl`) and is mechanically checked — refs 7/11, refusals 2/2, disclaimers 3/3, 0 flags, 0 fabricated citations — and is **human rubric-scored** (`data/eval/rubric-scores.jsonl`: 11/11 owner scores, overall 10 pass / 1 partial / 0 fail).
- [x] Lexical BM25 baseline retriever working; **semantic embeddings still TODO** (no verified API key).
- [x] Lexical retrieval recall measured against eval set (7/11 cases measurable; 0.455 / 0.727 /
  0.818 at k=1 / k=3 / k=5) — `data/eval/retrieval-baseline.json`, `data/eval/README.md`.
- [ ] Owner review of eval set; base-vs-RAG answer scores — not measured.

## Status update (2026-12-06)

- [x] Three PDFs added to `data/raw/` at the owner's request and inventoried above (5 sources, 20 pages total).
- [x] Extraction: 4 pages had no usable text layer (`BBA-DESENS-2021` page 2 is blank; `BBA-COUGH-2026` is vector outlines). `BBA-COUGH-2026` text is a reviewed OCR transcription; the `BBA-DESENS-2021` font-encoding glitch is repaired in `tools/ingest.py`.
- [x] Re-ingested: **23 chunks** in `data/rag/chunks.jsonl`; existing 17 chunks unchanged apart from one whitespace fix in `KOLB-CHV-1.2-p8-c10`.
- [x] PII re-checked: NHS department phone/fax scrubbed; `ingest.py` prints `PII check: OK`. PII regex was tightened so it no longer swallows the following "8.00am" line.
- [x] Retrieval re-measured on the enlarged corpus: micro recall **0.364 / 0.636 / 0.636** at k=1 / 3 / 5 (down from 0.455 / 0.727 / 0.818) — the new leaflets compete for the same "breathing/asthma/cough" terms. See `data/eval/README.md`.
- [x] Eval case `honesty-005` retargeted (see `data/eval/README.md`) because `BBA-DESENS-2021` now defines the Control Pause.
- [ ] New eval cases for the added leaflets (technique caveats, infection warnings) — not written; owner review still pending.
