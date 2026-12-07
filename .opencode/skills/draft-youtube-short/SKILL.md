---
name: Draft YouTube Short
description: Draft a calm, sourced Buteyko-style YouTube Short and its structured post object.
---

# Draft a YouTube Short

Use this skill when the user asks for a Short, a script, a hook, or a video draft.

## 1. One idea

Pick one clear idea for a 30–60 second Short. If the brief has several ideas, choose one and say so.
Limits are verified and dated in `data/platforms/youtube.json` (checked 2026-12-07); re-verify
before publishing rather than trusting memory.

## 2. Retrieve

Run:

```
node tools/rag-context.js "<topic>" 5
```

Keep only facts that appear in the retrieved chunks. Note the exact `source_ref` and chunk `id`
for each fact you use.

## 3. Draft

- **Title:** ≤ 100 characters, no `<` or `>`.
- **Description:** ≤ 5,000 characters; carry the disclaimer and the hashtags here.
- **Hook:** calm, curious, no fear or shame.
- **Beats:** 3–5 short beats that explain one idea.
- **CTA:** gentle, e.g. "Try one slow breath with me" or "Save this for later."
- **Captions:** full spoken text.
- **Alt text:** describe the visual, not the claim.
- **Hashtags:** stay within YouTube's verified limit (60; more are ignored). No brand cap.
- **Video:** ≤ 180 s and square or vertical; leave `duration_seconds`/`aspect_ratio` null until
  a real file exists.

## 4. Required lines

- Disclaimer: `For education only — not medical advice.` in `body` and `description`.
- AI disclosure: `Made with AI assistance and reviewed by a human. For education only — not medical advice.`

## 5. Output

Return **one JSON object** matching `references/output-schema.md`. `status` must be `"draft"`.
No prose outside the JSON unless the user asks for an explanation.

## 6. Self-check

- [ ] Every physiological claim has a `source_ref`.
- [ ] No fact, quote, statistic, or testimonial is invented.
- [ ] No advice to stop, reduce, or replace medication or clinician care.
- [ ] No fear, shame, or hype framing.
- [ ] Exact disclaimer is present in `body` and `description`.
- [ ] `title` ≤ 100 chars and `description` ≤ 5,000 chars, with no `<` or `>`.
- [ ] Hashtags within the verified limit and present in the description.
- [ ] `status` is `"draft"`.
- [ ] `source_refs` use the exact refs from the retrieved context.
