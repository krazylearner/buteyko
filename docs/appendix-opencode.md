# Appendix — OpenCode (V2) specifics for this project

> Source of truth: <https://opencode.ai/docs> (V2). The following was verified against current V2 pages (providers, models, agents, skills, MCP, Console inference, API/SDK). **Re-verify when implementing.** Your **exact paid plan benefits** are in your console; I can't verify them. My own model identity is confidential and unrelated to your setup. Nothing here names my underlying model or maker.

## What your paid OpenCode subscription covers (and doesn't)

**Covers (model/agent layer):**
- Model inference in the harness; connect providers (`/connect`, `/models`); choose `model` (`provider/model#variant`); per-agent model.
- **Custom agents**, **skills**, `AGENTS.md`, `instructions`, `references`, **MCP**, **permissions**, **plugins**.
- **Custom providers** incl. **OpenAI-compatible**; local **Ollama / LM Studio / vLLM**; BYOK.
- **OpenCode Console inference** + **OpenCode Go** + `OPENCODE_API_KEY`; **embeddings**.
- **Programmatic use:** `opencode run`, `opencode serve`, HTTP API, TS client, SDK; **scheduling/automations** in this harness.

**Does NOT cover:** GPU for training; hosted fine-tuning; **social-media posting** or platform API approvals; data-rights/licenses; platform rate limits / **AI-disclosure** duties. **Your paid plan ≠ social API access.**

**Free vs. paid:** Free models are usable **inside OpenCode**; **external apps** need **paid models or Go + key** (per current docs). **BYOK** supported. Free models can be hidden with `OPENCODE_DISABLE_FREE_MODELS=1`. Verify current pricing/limits in your console.

---

## Providers & models

- Catalog from **models.dev**; `/connect` + `/models`. `model` in `opencode.json(c)`; `provider/model#variant`; per-run `opencode run --model ...`.
- **Custom provider (OpenAI-compatible)** for your own/fine-tuned model:
```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "providers": {
    "acme": {
      "name": "Acme",
      "env": ["ACME_API_KEY"],
      "package": "@opencode/ai/providers/openai-compatible",
      "settings": { "baseURL": "http://127.0.0.1:11434/v1", "apiKey": "{env:ACME_API_KEY}" },
      "models": { "my-model": { "name": "My Model", "modelID": "my-model", "capabilities": { "tools": true, "input": ["text"], "output": ["text"] }, "limit": { "context": 32768, "output": 8192 } } }
    }
  }
}
```
- **Local auto-discovery:** `ollama` (`http://127.0.0.1:11434`, `/v1`, native discovery; `ollama pull`; custom `baseURL`; `apiKey` optional `{env:...}`; embeddings-only excluded), `lmstudio` (`http://127.0.0.1:1234/v1`), `vllm` (`http://127.0.0.1:8000/v1`; `/health` + `/v1/models`; **tools disabled by default** → `--enable-auto-tool-choice` + `--tool-parser`; `#...`). Or generic **Compatible** provider. **Don't commit secrets.**
- **Provider/model fields:** `modelID`, `name`, `family`, `type`, `package`, `settings`, `headers`, `body`, `capabilities`, `compatibility`, `variants`, `cost`, `limit`, `disabled`. Capability fallbacks assume tool support + 200k/32k unless set — **set honestly** for local models. `model` references `provider/model#variant`. (Per-agent `request` overlays currently not sent with model requests in V2; use provider/model/variant settings.)

## Console inference API

- `https://opencode.ai/inference`; **OpenAI Chat Completions** `/inference/openai/v1/chat/completions`; **OpenAI Responses** `/inference/openai/v1/responses`; **Anthropic Messages** `/inference/anthropic/v1/messages` (max_tokens required); **Gemini** `/inference/google/v1beta/models/<model>:generateContent` (+stream); **embeddings** `/inference/openai/v1/embeddings`; model list `/inference/v1/models`. Auth `Authorization: Bearer <personal-or-service-account-key>` from Console. **Free-tier chat only inside OpenCode;** other clients need paid/Go + key. **Go** under `/inference/go`. **BYOK** billing source. **Cost** reported in `usage`. Verify current models/endpoints. (Example model names in docs are illustrative; check `/inference/v1/models`.)

## Custom agents (V2)

- Markdown `.opencode/agents/<name>.md` or JSONC `agents`. Frontmatter + body=**system**; `mode` `primary|subagent|all`; `model`; `permissions` ordered allow/ask/deny (`action`/`resource`/`effect`, wildcards, last match wins); `steps`; `hidden`; `disabled`; `description`; `color`. `default_agent`. Project instructions/skills/references still added. **Not** legacy `temperature`/`tools`/`prompt`/`permission`/`maxSteps`. 
- Built-ins `build`, `plan`, `general`, `explore`. Subagents fresh context, background. 

## Skills

- `.opencode/skills/<id>/SKILL.md` (+ `scripts/`,`references/`); `name`/`description` (+`metadata.opencode/autoinvoke`,`disable-model-invocation`,`license`,`compatibility`); loaded on demand via `skill` tool; `@skill-id`; permissions `skill`. Project + global + explicit `skills` sources; HTTP catalogs. 

## Instructions + references + MCP

- `AGENTS.md`, `instructions`, `references`. 
- `mcp.servers`, `opencode mcp add` (`--global`), OAuth or header `{env:...}`; don't store secrets. **Social/scheduler MCP** possible. 

## Programmatic

- `opencode run --model ...`; `opencode serve`; HTTP `/openapi.json`; **`@opencode/client`**; **SDK**; plugins. (Verify exact SDK package name in the SDK page.) Keep **model generation** separate from **publishing side effects**; gate publishing on human approval. 

## Automation (this harness)

- Scheduled jobs: `at` / `every` / `cron` / event; run a **prompt** or **code**; used for recurring drafting. **Approval + idempotency + kill switch** still apply; don't hide actions. 

## Windows + local serving + training

- OpenCode runs on **Windows**. **Ollama** native Windows; **vLLM**/**training** best on **WSL2/Linux**. Local fine-tuned **GGUF → Ollama**; **vLLM** OpenAI-compatible. **Paid OpenCode ≠ training GPU.** 

## Secrets

- `{env:...}`; env/secret manager; **never commit keys**; least privilege. 

## Caveats

- My **knowledge has a cutoff**; verify current OpenCode docs + your plan + provider/package names. I can't verify your account. 
