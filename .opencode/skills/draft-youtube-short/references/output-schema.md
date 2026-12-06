# Structured post object — YouTube Short

Use this shape for every draft. It follows the project post-object schema in
`docs/phase-4-content-pipeline.md`.

```json
{
  "id": "short-YYYYMMDD-slug",
  "idempotency_key": "youtube:topic:YYYY-MM-DD:v1",
  "platform": "youtube",
  "account_id": null,
  "body": "Hook and spoken script, one idea, 3-5 beats.",
  "thread_parts": [],
  "media": [
    {
      "type": "video",
      "url_or_path": null,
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
  "approved_by": null,
  "post_id": null,
  "published_url": null,
  "metrics": {}
}
```

## Rules

- `status` starts as `"draft"`; only a human sets `approved_by`.
- `source_refs` must use exact refs and chunk IDs from the retrieved context.
- Put the visible disclaimer **"For education only — not medical advice."** in `body` (and in
  `disclosure_text`).
- Do not add keys outside this schema unless the user asks for an extra field.
- `url_or_path` and `link` stay `null` until a human supplies real media or links.
