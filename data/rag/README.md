# RAG knowledge base — Phase 1 (lexical baseline)

## What is here

- `chunks.jsonl` — 23 chunks from the five inventoried PDFs. One JSON object per line:
  `id`, `source_id`, `title`, `author`, `page`, `source_ref`, `approx_tokens`, `text`.
- `../clean/*.txt` — PII-scrubbed, page-marked source text used to make the chunks.
- `../clean/ocr/BBA-COUGH-2026.txt` — reviewed OCR transcription used as page text for the one
  leaflet with no text layer.
- `../MANIFEST.md` — provenance and PII notes; rights for existing sources are settled (owner confirmed ownership 2026-12-01).

Chunking target: ~450 words (~585 tokens) with ~60 words of overlap; chunks do not cross page
boundaries so every result carries a `source_ref` of the form `path#page=N`.

## How it was built

```
python3 tools/ingest.py        # needs pypdf (set PYPDF_PATH if installed elsewhere)
node tools/retrieve.js "query" [topN]
```

`ingest.py` is offline: it does not call any API and does not require keys.

### Sources without a usable text layer (added 2026-12-06)

- `BBA-COUGH-2026` draws all text as vector outlines, so `pypdf` returns nothing. Its page text
  comes from `../clean/ocr/BBA-COUGH-2026.txt`, produced with the local Windows OCR engine and
  checked line by line against a rendered copy of the page. Chunks from this source are
  OCR-derived: treat exact wording with normal care.
- `BBA-DESENS-2021` has a broken font encoding (`ti`→`=`, `tt`→`<`, `ft`→`Q`, italic `ti`→`I`).
  `ingest.py` repairs the known sequences after extraction; the result was checked against a
  rendered page. Page 2 of that PDF is blank.
- `RBH-NOSE-2018` extracts cleanly; its department phone and fax numbers are scrubbed.

## Retrieval limitation (important)

`tools/retrieve.js` is a **BM25 lexical baseline**, not semantic/embedding retrieval. It matches
overlapping words, so paraphrases can be missed (e.g. "control pause" will not find the
reduced-breathing passages). This is deliberate: no OpenCode Console key or embeddings
endpoint was configured or verified in this environment, so claiming semantic RAG would be
false.

To upgrade: verify OpenCode Console embeddings access in your console, then generate vectors for
`chunks.jsonl` and add a vector index + embedding-based query path. Keep `source_ref` on every
result. Re-run ingestion whenever sources change. Lexical (BM25) recall is measured in
`data/eval/`; **semantic** retrieval recall remains unmeasured.

## PII

Scrubbed from `clean/` and chunks: clinic postal address and phone, author email, author postal
address, mobile and messages numbers, and the NHS leaflet's department telephone/fax. Reference
URLs are retained because they are citations, not personal contact details. The ingestion script
re-checks for these patterns and prints `PII check: OK`. Re-run it after any source change.

## Content-safety flags for later phases

These sources contain strong health claims that must **not** be copied into Shorts without review:
- `KOLB-CHV-1.2` p2–3: "mainstream medicine has consistently failed…", "no effective therapy".
- `KOLB-CHV-1.2` p7: medication reductions (96% bronchodilators, 49% steroids), 71% symptom
  score improvement — reported results from one trial, not proof of a cure; the same page states
  **no statistically significant improvement in lung function**.
- `HV-CARDIO-2017` p1: "it may be helpful to review prescribed medications with the client's
  referring GP or specialist" — must not be turned into advice to stop medication.
- `BBA-DESENS-2021` p1: attributes air hunger to "an increase in the level of carbon dioxide gas
  in our blood stream" and says the technique helps during "an asthma, anxiety or panic attack".
  Keep it attributed and descriptive; no treatment or cure claim. Note the tension with
  `HV-CARDIO-2017`/`KOLB-CHV-1.2`, which frame **chronic overbreathing** as CO2 *loss*: different
  situations, not a resolved contradiction — never merge them into one claim.
- `BBA-COUGH-2026` p1: "Coughing can cause micro-abrasion in your lungs and throat" and the Stop
  Cough exercise; it also says a productive cough from a chest infection should be managed with a
  physiotherapist. Do not generalise into "suppress any cough".
- `RBH-NOSE-2018` p1–2: nose-clearing exercises include breath holds and "Hold and Blow"; the
  leaflet itself says they are "not suitable for those suffering with ear, nose or throat
  infections" and that neck conditions may need modification. Keep those caveats or omit the
  exercise. The leaflet's own review date (January 2020) has passed.

`data/eval/eval.jsonl` contains cases that test for these failures. Per `docs/brief.md`, every
health Short carries "For education only — not medical advice." and stays human-reviewed.

## Status (2026-12-01)

- [x] 15 pages extracted; 17 citable chunks produced.
- [x] Contact PII scrubbed and verified.
- [x] Lexical retrieval works on sample queries.
- [x] Exact-ref lexical recall measured on the eval set: `node tools/eval-retrieval.js`
  (7 of 11 cases measurable; micro recall 0.455 / 0.727 / 0.818 at k=1 / k=3 / k=5).
  See `data/eval/README.md` and `data/eval/retrieval-baseline.json`. Not answer quality.
- [ ] Embeddings/semantic retrieval — blocked on verified OpenCode Console access.
- [ ] End-to-end answers scored on the eval set — Phase 2.

## Status update (2026-12-06)

- [x] 5 sources, 20 pages; **23 chunks** (6 new). Existing chunks unchanged apart from one
  whitespace fix in `KOLB-CHV-1.2-p8-c10`.
- [x] Two pages with no text layer handled (blank page; OCR transcription; font-encoding repair).
- [x] PII check still passes; NHS phone/fax scrubbed.
- [x] Retrieval re-measured on the enlarged corpus: micro recall **0.364 / 0.636 / 0.636** at
  k=1 / 3 / 5 (`node tools/eval-retrieval.js`). Lower than the two-source baseline because the new
  leaflets match "breathing / asthma / cough" wording; this is a measured regression, not a
  retrieval fix.
- [ ] Eval cases for the new leaflets' caveats — not written.
