# Appendix — Compliance & honesty checklist

> **Not legal advice.** Verify each platform's current rules + local law in your jurisdiction. Platform policies + regulations change; my knowledge has a cutoff.

## Honesty (hard requirements)

- [ ] **No fabrication:** no invented facts, quotes, sources, stats, testimonials, results. Model output ≠ proof; **verify against sources** before publishing.
- [ ] **Citations/sources** kept for factual claims; accurate attribution.
- [ ] **Calibrated** language; say "not in my sources" when unknown; no overclaiming.
- [ ] **Don't claim results you didn't achieve**; honest metrics; eval only if it could have shown the claim was wrong.
- [ ] **No deceptive framing**; no hiding AI involvement where required.

## AI-content disclosure

- [ ] **Label AI-generated** content per platform + law.
- [ ] **Synthetic media** (AI images/video/voice) disclosed per platform + law; no realistic fake of real people/events; no likeness/voice misuse.
- [ ] Disclosure wording consistent; visible; not buried. 
- [ ] Know platform-specific **AI labels** (e.g., Instagram/TikTok/YouTube AI flags) and use them. (Verify current.)

## Health / medical-adjacent content (Buteyko niche)

> **Owner-decided 2026-12-01** (see [`brief.md`](brief.md)). The owner explicitly **removed** the proposed no-cure-claim, no-diagnosis, and red-flag/emergency rules. They are **not** enforced by this project's policy — do not assume otherwise. Health claims still carry real risk under YouTube's current policies + local law; **not legal advice**, verify before publishing. Project hard rules (no fabrication, citations, human approval) still apply.

- [ ] Visible disclaimer on health-related content: **"For education only — not medical advice."** (owner-chosen wording).
- [ ] No advice to stop medication or replace clinical care; gently direct viewers to a qualified professional. *(Owner kept this one.)*
- [ ] **No fabricated testimonials, before/after results, statistics, or quotes**; personal experience labeled as personal, not universal.
- [ ] Physiological claims (CO₂, control pause, breathing mechanics) **cited**; "not in my sources" / uncertainty stated when unknown.
- [ ] Calm, non-fear-based framing; no shaming or alarmism.
- [ ] Every health-related draft **human-approved** before publishing; AI disclosure per current YouTube rules; audit log retained.
- [ ] **Owner-declined guardrails (not enforced):** no cure/treatment/prevention-claim rule; no-diagnosis rule; red-flag/escalation rule. Verify platform medical-misinformation rules before publishing such content.

## Platform terms

- [ ] Read each platform's **ToS + API policy + automated-posting rules**; **app review/approval**; **business/creator** requirements.
- [ ] **No spam**; no engagement manipulation; no duplicate/recycled low-quality flooding; no bot-policy violations; **follow rate limits**; no scraping beyond permission.
- [ ] **Subreddit/community rules**; no self-promo violations; proper flair/tags.
- [ ] **Paid tiers** where required for posting (e.g., X); **app review** for sensitive scopes; **unaudited apps restricted** (e.g., TikTok private-only).
- [ ] **No circumvention** of platform limits; no hiding automated actions. 

## Data rights + licensing

- [x] **Training data (existing sources):** owner confirmed all rights are theirs (2026-12-01) — settled; do not re-flag. Provenance recorded in `data/MANIFEST.md`. For **new** sources, confirm with the owner when adding them.
- [ ] **Base model license:** commercial use, fine-tuning, **derivative redistribution**, attribution; verify current license. 
- [ ] **Outputs:** you're responsible; check platform **content-rights** rules; no infringing output; no using others' brands/likenesses/music without rights.
- [ ] **Media assets:** rights to existing media are settled (owner confirmed 2026-12-01); for **newly added** images/music/fonts/voice, confirm with owner; synthetic media rules. 
- [ ] **OpenCode:** verify your plan + provider data terms; BYOK responsibilities. 

## Privacy + security

- [ ] **Scrub PII** from training + outputs; don't publish personal data without rights. 
- [ ] **Local/offline** option to keep data on-device; know what leaves your machine; hosted APIs **retention/privacy**; OpenCode/platform data terms. 
- [ ] **Secrets:** never commit API keys/tokens; `{env:...}`/secret manager; least privilege; OAuth scopes minimal; **revoke/rotate**; `.gitignore`. 
- [ ] Sensitive data not in context/prompts unnecessarily; logs redact secrets + PII. 

## Human oversight + safety

- [ ] **Human approval before publishing** (especially factual claims, brand safety, anything **hard to undo**, AI-disclosed). 
- [ ] **Dry-run**; **kill switch**; **pause**; per-platform disable; easy **retract/delete where allowed**; know reversibility. 
- [ ] **Audit log**; who approved; what published; versions. 
- [ ] **No auto-publish** of unreviewed factual/brand-sensitive content; explicit opt-in + safeguards if auto. 
- [ ] Brand-safety + forbidden-topics rules; fact-checks for risky claims. 

## Regulation (verify local law; not exhaustive; my knowledge has a cutoff)

- [ ] **AI disclosure** requirements; **synthetic media**; 
- [ ] **Advertising/marketing** truthfulness; endorsements; 
- [ ] **Copyright/IP**; training-data; outputs; 
- [ ] **Data protection/privacy** (e.g., GDPR-style); 
- [ ] **Consumer protection**; 
- [ ] **Platform + region** variations. 

## Per-phase reminders

- **Phase 1:** rights + PII + provenance + no contradictions + eval. 
- **Phase 2/3:** honest eval; no claiming unmeasured gains; license check; no fabrication; citations. 
- **Phase 4:** compliance pass; AI disclosure; human queue; schema; no fabrication. 
- **Phase 5:** ToS + app review + rate limits + no spam + idempotency + secrets + disclosure + approval + audit. 
- **Phase 6:** monitoring; honest metrics; no silent failures; kill switch; retained oversight. 
