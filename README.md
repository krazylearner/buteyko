# Buteyko content agent

RAG-grounded content agent for Buteyko-style breathwork education. It drafts sourced YouTube
Shorts, checks them, renders them, and hands them to **self-hosted Postiz** as drafts. Postiz
owns approval, scheduling and publishing; this repo never publishes.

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
- `tools/pipeline.js`, `tools/store.js`, `tools/compliance.js` — brief → ingest → check → submit, a local SQLite draft store with an audit log, and deterministic compliance/citation checks.
- `tools/mpt.js` — MoneyPrinterTurbo render CLI (script in, vertical MP4 out).
- `tools/postiz.js` — draft handoff to self-hosted Postiz (dry run by default, kill switch, `postiz_post_id` idempotency).

## Content lifecycle

One Short, end to end. Everything inside the first box is local, reversible and owned by this
repo. Postiz owns approval, scheduling, publishing, retries and analytics — so no code here can
publish on its own.

```mermaid
flowchart TD
  subgraph LOCAL["Local repo: drafts and review only, nothing publishes here"]
    A["Topic and angle"] --> B["brief<br/>tools/pipeline.js<br/>writes data/briefs/YYYY-MM-DD-slug.md"]
    CHUNKS[("data/rag/chunks.jsonl<br/>23 citable chunks")]
    CHUNKS -.->|BM25 preview via tools/retrieve.js| B
    B --> C["draft<br/>content-writer agent<br/>prompts/system_prompt.md<br/>skill: draft-youtube-short"]
    CHUNKS -.->|node tools/rag-context.js| C
    LIMITS[("data/platforms/youtube.json<br/>verified 2026-12-07")] -.->|limits| C
    C --> D["JSON post object<br/>status: draft"]
    D --> E["ingest<br/>tools/pipeline.js ingest"]
    E --> F{"tools/compliance.js<br/>schema, citation provenance,<br/>YouTube limits, disclosure"}
    F -->|errors| C
    F -->|pass| G[("tools/store.js<br/>SQLite data/store/posts.db<br/>status draft + audit log")]
    G --> H["check<br/>tools/pipeline.js check"]
    H --> G
    G --> I["submit<br/>tools/pipeline.js submit --by<br/>draft to in_review"]
    I -.->|send back| G
    I --> J["render<br/>tools/mpt.js run<br/>MoneyPrinterTurbo in .mpt/"]
    J --> K["MP4 1080x1920<br/>checked with ffprobe"]
    K --> U["attach media<br/>pipeline update --file<br/>sets media.url_or_path + duration"]
    U --> V{"tools/postiz.js preflight<br/>in_review, passing check,<br/>source_refs, real file, disclaimer"}
    V -->|fail| G
    V -->|pass, then confirm| W["handoff<br/>tools/postiz.js push<br/>POST /upload then POST /posts type=draft<br/>store.recordPush sets postiz_post_id"]
  end

  subgraph POSTIZ["Self-hosted Postiz: approval, scheduling, publishing"]
    W --> X["Human reviews and edits<br/>then approves and schedules<br/>in the Postiz calendar"]
    X --> Y["YouTube adapter<br/>OAuth + upload"]
    Y --> Z["Published Short<br/>+ analytics stay in Postiz"]
  end
```

### Who does what

| # | Stage | Module | Local status after |
|---|---|---|---|
| 1 | Brief | `node tools/pipeline.js brief` → `tools/retrieve.js` (BM25) | — (markdown file only) |
| 2 | Draft | `content-writer` agent + `prompts/system_prompt.md` + `draft-youtube-short` skill → `tools/rag-context.js` | `draft` |
| 3 | Ingest | `pipeline ingest` → `tools/compliance.js` → `tools/store.js` | `draft`, checks stored |
| 4 | Check / edit | `pipeline check`, `pipeline update` | `draft` |
| 5 | Submit | `pipeline submit --by "Name"` | `in_review` |
| 6 | Render | `node tools/mpt.js run` (MoneyPrinterTurbo) | `in_review` |
| 7 | Attach the file | `pipeline update --file <patch.json>` | `in_review` |
| 8 | Handoff | `node tools/postiz.js plan` then `push --confirm` → records `postiz_post_id` | `in_review` |
| 9 | Approve + schedule | Postiz UI (human) | Postiz `draft → schedule` |
| 10 | Publish | Postiz YouTube adapter | Postiz `published` / `failed` |
| 11 | Measure | Postiz analytics | metrics stay in Postiz |

### Gates

- **Ingest** refuses a draft that fails compliance; nothing is stored until it passes.
- **Handoff** refuses unless the post is `in_review`, has a *passing* recorded check,
  non-empty `source_refs`, a real non-empty video file, and the disclaimer in the description.
- **Publication** cannot happen here: `BUTEYKO_PUSH_ENABLED=1` and `--confirm` only create a
  Postiz **draft**. Approval and scheduling are Postiz-side.
- **Known gap:** `submit` does not re-verify the stored check result — the gate is enforced at
  the handoff, not at submit.

### Not automated (on purpose)

- `brief → draft` needs the agent; there is no unattended drafting loop.
- The rendered file is attached by hand (`pipeline update`), so a render can never silently
  replace media.
- Nothing burns captions or generates B-roll automatically; `tools/mpt.js` renders, and real
  B-roll still needs `PEXELS_API_KEY` or a licensed local clip.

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

Pipeline (offline; no keys, no model calls):

```sh
node tools/pipeline.js brief --topic "normal breathing volume at rest"
node tools/pipeline.js ingest data/briefs/<file>.draft.json
node tools/pipeline.js check <id>
node tools/pipeline.js submit <id> --by "Your Name"
node tools/mpt.js plan <id>       # prints the render command; renders nothing
node tools/postiz.js plan <id>    # prints the draft request; sends nothing
```

## Honesty notes

- Retrieval is lexical BM25, not semantic embeddings.
- The eval set is not owner-reviewed.
- `check-answers.js` does not score factuality, tone, or medical accuracy; the 11 answers were **rubric-scored by the owner** separately (`data/eval/rubric-scores.jsonl`, 11/11 → 10 pass / 1 partial / 0 fail).
- Answer-level ref citation (7/11) equals the k=5 retrieval recall — retrieval is the current bottleneck.
- Nothing publishes; the local store stops at `in_review`, and `tools/postiz.js` only creates a Postiz **draft**. No real push, render for publication, or compliance-gated publish has run.
- Media limits, the Postiz draft response shape and the `image-text-slides`/Veo3 render option are **unverified** on this machine (no Postiz, Pexels or AI-video credentials).
