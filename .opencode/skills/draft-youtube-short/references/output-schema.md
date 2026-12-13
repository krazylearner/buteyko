# Structured post object — YouTube Short

Use this shape for every draft. It follows the project post-object schema in
`docs/phase-4-content-pipeline.md`.

```json
{
  "id": "short-YYYYMMDD-slug",
  "idempotency_key": "youtube:topic:YYYY-MM-DD:v1",
  "platform": "youtube",
  "account_id": null,
  "title": "Short title, max 100 characters.",
  "description": "Visible description: one or two sentences, hashtags, and the exact disclaimer. Max 5,000 characters.",
  "body": "Hook and spoken script, one idea, 3-5 beats.",
  "thread_parts": [],
  "media": [
    {
      "type": "video",
      "url_or_path": null,
      "duration_seconds": null,
      "aspect_ratio": "9:16",
      "alt_text": "Describe the visual, not the claim.",
      "caption": "Full spoken captions."
    }
  ],
  "hashtags": ["#breathwork"],
  "cta": "Gentle call to action.",
  "link": null,
  "source_refs": [
    {
      "title": "Source title",
      "url_or_path": "data/raw/...pdf#page=3",
      "chunk_id": "CHUNK-ID"
    }
  ],
  "ai_disclosure": true,
  "disclosure_text": "Made with AI assistance and reviewed by a human. For education only — not medical advice.",
  "scheduled_at": null,
  "status": "draft",
  "postiz_post_id": null
}
```

## Rules

- `status` starts as `"draft"`. The local pipeline moves it to `"in_review"`; approval,
  scheduling and publishing happen in Postiz, not here.
- `postiz_post_id` stays `null` until a human hands the reviewed draft to Postiz.
- `source_refs` must use exact refs and chunk IDs from the retrieved context.
- Put the visible disclaimer **"For education only — not medical advice."** in `body` and in
  `description` (and in `disclosure_text`).
- `body` is the spoken script; `title` and `description` are the YouTube upload fields.
- Verified limits (`data/platforms/youtube.json`, checked 2026-12-07): title ≤ 100 characters,
  description ≤ 5,000, hashtags ≤ 60, video ≤ 180 s and square/vertical. `title` and
  `description` cannot contain `<` or `>`.
- `duration_seconds` and `aspect_ratio` may stay `null` until a real video exists; the checker
  warns when the duration is unknown.
- Do not add keys outside this schema unless the user asks for an extra field.
- `url_or_path` and `link` stay `null` until a human supplies real media or links.
