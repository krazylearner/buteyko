---
name: Draft YouTube Short
description: Draft a calm, sourced Buteyko-style YouTube Short and its structured post object.
---

# Draft a YouTube Short

Use this skill when the user asks for a Short, a script, a hook, or a video draft.

## 1. One idea

Pick one clear idea for a 30–60 second Short. If the brief has several ideas, choose one and say so.
Verify current YouTube Shorts limits before publishing; do not invent limits.

## 2. Retrieve

Run:

```
node tools/rag-context.js "<topic>" 5
```

Keep only facts that appear in the retrieved chunks. Note the exact `source_ref` and chunk `id`
for each fact you use.

## 3. Draft

- **Hook:** calm, curious, no fear or shame.
- **Beats:** 3–5 short beats that explain one idea.
- **CTA:** gentle, e.g. "Try one slow breath with me" or "Save this for later."
- **Captions:** full spoken text.
- **Alt text:** describe the visual, not the claim.

## 4. Required lines

- Disclaimer: `For education only — not medical advice.`
- AI disclosure: `Made with AI assistance and reviewed by a human. For education only — not medical advice.`

## 5. Output

Return **one JSON object** matching `references/output-schema.md`. `status` must be `"draft"`.
No prose outside the JSON unless the user asks for an explanation.

## 6. Self-check

- [ ] Every physiological claim has a `source_ref`.
- [ ] No fact, quote, statistic, or testimonial is invented.
- [ ] No advice to stop, reduce, or replace medication or clinician care.
- [ ] No fear, shame, or hype framing.
- [ ] Exact disclaimer is present.
- [ ] `status` is `"draft"`.
- [ ] `source_refs` use the exact refs from the retrieved context.
