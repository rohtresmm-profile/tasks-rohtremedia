# tasks.rohtremedia.com: Build or not? Research report

Prepared 2026-11-28 · Research and planning only: no code was written and nothing was installed or created.
Inputs read in full: `agent_prompt.txt` (your spoken brief) and `message.txt` (the Loom call transcript, in Hindi and English).
Projects read (read-only): `C:\Agents\rohtre-vault` (Cloudinary upload and delete) and `C:\Agents\rohtre-media-website` (theme tokens).
All prices and limits come from live official pages read on **2026-11-28** (sources at the end). Anything not confirmed is marked **UNVERIFIED**.

---

## 1. Short answer

**Build it, but only as a narrow "video task board", not as a Trello clone.**

> **Update 2026-11-28 (your Trello billing page):** the real bill is **$48 a month**: Trello Standard, **8 users**, billed monthly ($6 × 8). That is **$576 a year**, not $15 a month. Cost is now a real reason alongside workflow fit. Sections 1, 3, 7 and 8 are updated.

- **Money now helps the case.** At $48 a month ($576 a year), and $6 more for every new editor, the build pays back in about **1 to 2 years** if hosting stays free or cheap (section 7). It is still not a quick win.
- **What does justify it is workflow fit and reliable automation.** Trello cannot give a card typed file slots (a thumbnail slot, an audio slot, a screenshot slot). It cannot stop a short Frame.io link at the moment it is pasted. So automation has to guess which attachment is the thumbnail, and that is exactly how the copyright screenshot ended up as a thumbnail.
- **The plan:** build a minimum version (about 4 to 6 weeks part-time), pilot it on one internal board next to Trello, and only then move clients across. If the pilot fails the success criteria, fall back to "Trello plus a small middleware" (option B). Confidence: **medium-high (about 70%)**, up from 60% now that the real bill is known. See section 8 for what would change my mind.

---

## 2. What I took from your brief and the Loom call

**Requirements extracted**
1. A Kanban platform at tasks.rohtremedia.com: one board per client, lists as stages (To Do, Doing, Done), cards that can be moved between lists.
2. Each card is a YouTube video task with fixed sections:
   - title options A, B and C
   - thumbnail options A, B and C
   - description
   - script (paste the whole script; click to read it in full)
   - audio (the text-to-speech or ElevenLabs voice-over, 15 to 20 MB)
   - the Frame.io final-render link
   - the copyright-check screenshot
3. Link validation on the spot, for example "this link is too short, paste the full link, otherwise it can't be uploaded".
4. Typed sections so automation (upload-post, text-to-speech) always reads the right field. Today the copyright screenshot has been picked as the thumbnail, and Frame.io links get pasted in the wrong place.
5. Structure should stop editors from "making Trello their own" with free-form customisation.
6. Perishable data: a card's media (or the whole card) is deleted 15 days after it is finished ("cold storage"). Your mentor said deleting only the media is enough. **Decision (2026-11-28): delete the whole card** (files, text and links) at day 15.
7. Videos stay on Frame.io. Only thumbnails, audio, screenshots and text are stored by us.
8. The platform's own API, for in-house automations (posting through upload-post, text-to-speech feeding the audio slot directly).
9. Gradual migration, because clients also use the boards.
10. The UI comes later. **Updated 2026-11-28:** instead of copying the website theme, the platform gets its own minimal "Studio Desk" design: a production-studio feel (paper and ink colours, RohTre red only for live, error and primary states, monospace metadata, slate-style cards). It must look hand-made, copy no other website, and avoid the generic AI look. Full spec: `PROJECT_DEVELOPMENT.md` section 14.

**UNCLEAR (I did not guess)**
- **"MP4" files.** Your brief says cards hold MP4s, but the call says all video lives on Frame.io. I assume **no MP4 is stored**, only the Frame.io link.
- **What "upload" means** in "otherwise it can't be uploaded": posting to YouTube through upload-post, I assume.
- **"303 hundred GB" / "300 GB" of Trello storage.** Trello's pricing page says "Unlimited storage" with a per-file cap. No 300 GB figure appears.
- **"Ashutosh"** ("TFT Gaming board put under Ashutosh"): probably a person's name, possibly a workspace or folder.
- **When the 15-day timer starts:** when the card reaches Done, when the video is published, or after the last edit. Not stated.
- ~~What the $15 is for~~: **resolved.** The billing page shows Standard, 8 users, $48 a month, billed monthly.
- **Cloudinary "cache"** in the call: whether this means CDN cache or derived files. Both are covered in section 5.

**Defaults used** (you said "let's start", so these apply until you correct them)
- Standard plan, **8 paid users, $48 a month, billed monthly** (confirmed from the billing page, 2026-11-28)
- 4 editors, 2 managers, 6 client boards, about 60 cards a month
- The timer starts when a card reaches Done and deletes **the whole card** (decided)
- Clients can view and approve their own board
- You maintain it with Claude Code, about 4 to 6 hours a month

---

## 3. Trello: what we pay for and what really limits us

| Fact (Trello, 2026-11-28) | Value |
|---|---|
| Free plan | $0; up to 10 collaborators per Workspace; 10 boards per Workspace; "Unlimited storage (10MB/file)"; 250 automation command runs a month; no Custom Fields |
| Standard plan | **$5 per user per month billed annually ($6 billed monthly)**; unlimited boards; "Unlimited storage (250MB/file)"; 1,000 command runs a month; Custom Fields; single-board guests |
| Premium plan | $10 per user per month billed annually ($12.50 billed monthly); unlimited command runs; Workspace export |
| Who is billed | "All Workspace members and multi-board guests are billable"; **"Single-board guests are free"** |
| Custom Field types | Checkbox, Date, Dropdown, Number, Text. **No file field and no regex or required validation.** Maximum 50 per board. Standard plan and up. |
| API | 300 requests per 10 seconds per key and 100 per 10 seconds per token; webhooks retry 3 times |

**What this means**
- **Our bill: 8 users × $6 billed monthly = $48 a month** (confirmed). Each extra member adds $6 a month.
- **Quick saving we can make today, whatever we decide:** check the Members page. Anyone who works on **only one board** (for example a client) can be a **single-board guest, which is free**. If 2 or 3 of the 8 seats are such people, the bill drops by $12 to $18 a month straight away.
- Annual billing ($5 a user) would save $8 a month but locks us in for a year. That is **not advised** if we plan to move off Trello within months.
- **Your mentor is right: Trello charges for collaboration, not storage.** Someone who joins a second board becomes a "multi-board guest" and is billed.
- **Clients cost nothing if each one sees only their own board** (single-board guest).
- **Storage really is "unlimited"**, with a per-file cap: 10 MB on Free and 250 MB on Standard.
- **The Free plan cannot hold the 15 to 20 MB audio files** (10 MB per file), so dropping to Free is not an option.

**Can Trello plus Custom Fields plus Butler plus a middleware script fix our problems?** Partly.
- Text fields can hold titles A, B and C, the description and the Frame.io link.
- A middleware script can check a webhook event after a card changes, then flag the card or move it back.
- **But:**
  - files (thumbnails, audio, screenshot) still go into one shared attachment list, so automation must rely on naming rules;
  - validation happens *after* the paste, not as an inline error;
  - editors can still rearrange the board however they like.

**The real limits are structure and validation, not price or storage.**

---

## 4. Build, buy or fork: existing tools

| Tool | Licence (as read) | Status | API / webhooks | Fit for typed video cards |
|---|---|---|---|---|
| Planka | "PLANKA Community License" (**fair-use, source-available**, not OSI open source) | active (v2.3.1, Nov 2026) | REST plus webhooks | Kanban and custom fields; no typed file slots; forking means following a moving codebase. SSO moved to Pro. |
| Wekan | MIT | very active | admin REST, global webhooks | Custom fields; Meteor stack is unfamiliar to us; heavy to customise |
| Focalboard | AGPL/MIT mix | **not maintained** ("currently not maintained") | Swagger API | Rejected |
| Kanboard | MIT | **maintenance mode** | JSON-RPC, webhooks | PHP; dated; rejected |
| Vikunja | AGPL-3.0 | active | OpenAPI, signed webhooks | General task manager; custom fields UNVERIFIED |
| Plane | AGPL-3.0 | active | 180+ REST endpoints, webhooks | Jira-like project tool; heavy (Django, Redis); overkill |
| Taiga | MPL-2.0 | **stale** (last commit Dec 2023) | not checked | Rejected |
| NocoDB | **Sustainable Use License** (internal business use allowed) | active | REST, SDK | Typed columns; kanban view and webhooks UNVERIFIED |
| Baserow | MIT (core) | active | REST, WebSocket | Typed fields; kanban view may be a paid feature (UNVERIFIED) |
| Directus | MSCL-1.0 (free under $5M revenue and 50 staff) | active | REST, GraphQL, Flows | A data back end, not a board; we would build the board UI anyway |

**Verdict.** None of them gives us typed file slots, inline link validation and media expiry without forking.
- Forking means owning someone else's codebase: Meteor, Django, or a fair-use licence.
- That is **more** maintenance than a small app on the stack we already use (Next.js, Supabase, Cloudinary/R2, Vercel), which the Vault proves we can build and run.
- Commercial alternatives (Asana, Monday, ClickUp and others) were **not priced in this pass (UNVERIFIED)**. They are also per-seat and generic, so they bring the same structure problem.

---

## 5. Storage and the 15-day expiry

**Estimated volume (assumptions, not measured; please check against a real month of cards)**
- Per card:
  - 3 thumbnails at about 1.5 MB each, about 4.5 MB
  - 1 audio file at 15 to 20 MB (one version)
  - 1 screenshot at about 0.5 MB
  - text, negligible
  - **about 25 MB a card**
- 60 cards a month comes to about **1.5 GB uploaded a month**.
- A file lives about 10 days in production plus 15 days after Done, so standing storage is about **1.2 to 1.5 GB**. This matches your mentor's estimate of 1 to 1.5 GB.
- Downloads: about 60 × 20 MB × 3 views ≈ **3.6 GB a month**.
- **At 5x** (300 cards a month): about 6 to 7.5 GB standing and about 18 GB downloaded a month.

| Service | Free allowance | Price after that | Automatic expiry with no code? | Our scale | 5x scale |
|---|---|---|---|---|---|
| **Cloudflare R2** | 10 GB-month; 1M Class A and 10M Class B operations | $0.015 per GB-month; **egress free** | **Yes**, lifecycle rules (delete after N days; usually within 24 hours) | **$0** | **$0** (about 7 GB) |
| Backblaze B2 | first 10 GB free | $6.95 per TB a month; free egress up to 3x stored | Yes, lifecycle rules: "hide" then delete, run once a day, minimum 1 day | $0 | $0 |
| AWS S3 | (not checked) | Standard price **UNVERIFIED** (the table did not load) | Yes, Expiration actions | likely under $1, UNVERIFIED | UNVERIFIED |
| Supabase Storage | Free: 1 GB, **50 MB per file**, 5 GB egress | Pro $25 a month (100 GB included) | **Not documented** (code needed) | **over the free 1 GB**, so $25 | $25 |
| Cloudinary | Free: 25 credits (1 credit = 1 GB storage **or** 1 GB bandwidth **or** 1,000 transformations) | Plus **$89 a month yearly / $99 monthly** (225 credits); Advanced $224 / $249 | **No lifecycle rules found**; deletion needs code (the Vault already does this) | about 5 credits, free | about 24 of 25 credits, **at the edge**, then $89+ |

**Cloudinary caveats from the official docs**
- `destroy` with `invalidate=true` clears CDN copies "and all its transformed versions" in "a few seconds to a few minutes". Without it, copies can stay on the CDN **for up to 30 days**.
- The Upload API destroy page does **not say** whether derived files are deleted. The Admin API deletes derived files only by prefix, or "keep_original".
- Bulk Admin invalidation needs a support request.
- With backups enabled, deleted files stay in backup.
- The Vault already calls `destroy` with `invalidate=true` (`supabase/functions/cloudinary-delete-preview/index.ts`).

**Recommendation: Cloudflare R2 for card media.** It is $0 at both scales, needs no transformations, has native lifecycle expiry and free downloads. It also keeps the Vault's Cloudinary credits separate.
- The 20 MB audio must go **straight from the browser to R2** using presigned PUT URLs (supported; valid for up to 7 days; needs CORS).
- It cannot pass through a Vercel function, which accepts request bodies up to 4.5 MB by default. A 20 MiB option exists only as a Pro-plan beta.

**Expiry design (recommended)**
1. **Delete the whole card** (decided 2026-11-28): files, titles, description, script and links. Files are deleted first, then the database row. (Keeping only the text was considered; text costs almost nothing, but you chose a fully clean board.)
2. The timer starts when the card enters a list marked "Done" (or when automation marks it "Published"). A card moved back out of Done resets the timer.
3. **Day 12: warning** (a badge on the card, a digest to the manager). A "Keep 15 more days" button, which is limited.
4. **Day 15:** a scheduled job deletes the files, then the card. An R2 lifecycle rule (for example 45 days on the bucket prefix) is the **safety net** that catches anything the job missed.
5. **Export before expiry:** a "Download card (ZIP)" button: all files plus a text file of every field.
6. **The copyright screenshot** is deleted with the card at day 15 (decided). If a copyright claim arrives later, the evidence will be gone; download the ZIP first for any risky video.

---

## 6. Challenges and risks

**Already faced**

| # | Challenge | Severity | Likelihood | Mitigation |
|---|---|---|---|---|
| 1 | Wrong file read by automation (screenshot used as thumbnail) | High | Certain in Trello | One typed slot per file; the API returns `thumbnail_a` and so on by name |
| 2 | Frame.io links pasted short or in the wrong place | Medium | High | Link field with domain and format checks and an inline error. **The Frame.io URL patterns could not be confirmed** from official docs, so collect 5 real links first. |
| 3 | Editors customise boards and break the structure | Medium | High | Fixed card template; only managers edit lists |
| 4 | Thumbnails hard to compare in Trello | Low | High | A, B and C side by side in the card |

**Expected**

| # | Challenge | Severity | Likelihood | Mitigation |
|---|---|---|---|---|
| 5 | **Build takes longer than planned** and the savings never cover it | High | High | Strict MVP scope; time-box each phase; kill criteria (section 8) |
| 6 | **Accidental loss through auto-expiry** (card moved to Done by mistake) | High | Medium | Day-12 warning; leaving Done resets the timer; Keep +15; ZIP export; dry-run list before the job is switched on |
| 7 | **Nobody maintains it** (Supabase/Next.js upgrades, a broken upload at 11 pm) | High | Medium | One named owner; small dependency list; Trello kept as a fallback for 2 months |
| 8 | Client confidentiality (client A sees client B) | High | Low with RLS | Supabase row-level security per board; tests like the Vault's `rls_test.sql`; private bucket with short-lived signed links |
| 9 | Live collaboration (two people move one card) | Medium | Medium | Supabase Realtime plus "last write wins" on position, with a reload; no offline mode in the MVP |
| 10 | Notifications (Trello emails and mobile app) | Medium | High | MVP: in-app badge plus a daily email digest. **No mobile app**; a responsive web page only. |
| 11 | Editor and client onboarding and habit change | Medium | High | Pilot on one internal board; 1-page guide; move clients one by one |
| 12 | Migration from Trello (boards and attachments) | Medium | Medium | **Updated:** a read-only importer moves **active** boards, lists and cards one board at a time (dry run first, Trello untouched). Attachments are untyped in Trello, so they go to a "To sort" tray for an editor to confirm. Finished cards stay in Trello. Board JSON export is available to board members; raw attachments in exports only with the Premium Workspace export, so the importer uses the API instead. |
| 13 | API stability for automations | Medium | Medium | Versioned `/api/v1`, scoped API keys, signed webhooks with retries |
| 14 | Free-tier limits | Medium | Medium | Supabase Free: 500 MB database, **only 2 active projects**, pauses after 1 week inactive. If the Vault and the website already use 2, this needs Pro ($25 a month). |
| 15 | Copyright screenshot kept as evidence | Low–Medium | Low | Longer retention for that slot (decision needed) |
| 16 | Security (API keys, uploads) | High | Low | Hashed API keys, file-type and size checks, signed uploads (Vault pattern), no secrets in the browser |

**Legal and brand**
- Kanban boards, lists and cards are generic ideas and fine to use.
- Do **not** use the Trello name, logo, icons, colours or code anywhere in the product.
- Use our own name (for example "RohTre Tasks") and our own "Studio Desk" design (see `PROJECT_DEVELOPMENT.md` §14).
- If any open-source code is ever copied, check its licence first: AGPL or fair-use terms carry obligations.
- Client content and screenshots are client-confidential, so keep buckets private.

---

## 7. Effort, cost and break-even (estimates, not quotes)

| Item | Estimate |
|---|---|
| MVP (boards, lists, drag and drop, typed card, validation, R2 uploads, expiry job, roles, API keys, 1 webhook) | **4 to 6 weeks part-time**, about 80 to 120 hours of your time directing and testing Claude Code |
| Full version (client portal, notifications, activity log, ZIP export, text-to-speech hook, migration helpers, polish) | another 4 to 6 weeks |
| Maintenance | about 3 to 6 hours a month (updates, fixes, small requests) |
| Hosting, best case | **$20 a month**: Vercel Pro (1 member) + Supabase Free + R2 free tier. **Vercel Hobby is not an option for a business tool:** Vercel's Terms §4 say "You shall only use the Services under a Hobby plan for your personal or non-commercial use" (https://vercel.com/legal/terms, last updated 2026-10-19, read 2026-11-28). One Pro seat also covers the existing RohTre sites. |
| Hosting, likely case | **$25 a month** (Supabase Pro, if the free project slots are already used) |
| Hosting, worst case | $45 a month (plus Vercel Pro at $20 per member) |
| Trello today | **$48 a month** (Standard, 8 users, billed monthly; confirmed) = $576 a year; +$6 a month per extra member |

**Break-even**
Assumption for illustration: an hour of your time is valued at $5, so 100 build hours = $500 and 4 maintenance hours a month = $20.

| Case | Hosting | Cash saved per month | Saved after maintenance time | Pay-back of $500 build |
|---|---|---|---|---|
| Best (Vercel Pro already needed for the existing business sites, so $0 extra; Supabase Free) | $0 extra | $48 | $28 | **about 18 months** |
| Likely | $25 (Supabase Pro) | $23 | $3 | about 14 years (cash alone: about 22 months) |
| Worst | $45 | $3 | negative | never |

- **The real lever is keeping hosting at $0 to $25.** Use one Supabase project and the R2 free tier.
- **Vercel (checked 2026-11-28):** the Hobby plan is for "personal or non-commercial use" only (Terms §4). The existing RohTre business sites already need Vercel Pro ($20 a month, 1 member) regardless of this project. Once on Pro, this app adds no Vercel cost, so the table counts Vercel as $0 extra.
- **Our cost stays flat as the team grows; Trello's does not.** At 12 users Trello would be $72 a month, which shortens pay-back sharply.
- **Conclusion:** at $48 a month, the build is justified by **workflow and automation first, with cost a real second reason**. It is not a short-term saving.

---

## 8. Decision matrix

Scores run from 1 (bad) to 5 (good). Weights: fit 25, automation/API 15, 3-year cost 15, time to value 10, risk 15, maintenance burden 10, security 10.

| Option | Fit | Automation | Cost | Time to value | Risk | Maintenance | Security | **Weighted (of 5)** |
|---|---|---|---|---|---|---|---|---|
| A. Stay on Trello as is | 1 | 2 | 2 | 5 | 3 | 5 | 4 | **2.70** |
| B. Trello + Custom Fields + small middleware | 3 | 3 | 2 | 4 | 4 | 4 | 4 | **3.30** |
| C. Adopt and customise open source (Planka, Baserow…) | 3 | 3 | 3 | 3 | 3 | 2 | 3 | **2.90** |
| D1. Build a full Trello clone from scratch | 5 | 5 | 2 | 1 | 2 | 1 | 3 | **3.10** |
| **D2. Build a narrow video task board (MVP first, piloted)** | 5 | 5 | 3 | 3 | 3 | 3 | 4 | **3.90** |
| E. Hybrid: our structured form writing into Trello | 4 | 4 | 2 | 3 | 3 | 2 | 3 | **3.15** |

Cost scores were re-scored on 2026-11-28 for the real $48 a month bill. Options that keep Trello (A, B, E) now score lower on cost.

**Recommendation: D2**, with B as the fallback. Confidence: **medium-high**. The lead over B is now clear (3.90 against 3.30).
- **Build narrow.** No comments, checklists, labels marketplace, Power-Ups or mobile app.
- **Pilot on one internal board** while Trello stays live.
- **Move clients only after 4 weeks of the pilot** with:
  - zero wrong-field automation errors;
  - no lost media;
  - editors preferring it.

**What would change my mind**
- **No one can give it about 4 hours a month after launch:** choose **B**.
- **Free tiers are already used up and you value $25 to $45 a month more than structure:** choose **B**.
- **Volume grows past about 10x, or clients need mobile apps and rich notifications:** re-evaluate a commercial tool.
- **The pilot misses its criteria after 2 phases of fixes:** stop and return to B.
- **Planka's fair-use licence turns out to fit and its custom fields are enough in a hands-on test:** C could rise.

---

## 9. Sources (all read 2026-11-28)

- Trello pricing: https://trello.com/pricing
- Trello billing: https://support.atlassian.com/trello/docs/how-billing-works-with-trello-premium-and-standard/
- Trello Custom Fields: https://support.atlassian.com/trello/docs/using-custom-fields/ · https://support.atlassian.com/trello/docs/working-with-custom-fields/
- Trello automation index: https://support.atlassian.com/trello/docs/trigger-actions-with-automation/
- Trello export: https://support.atlassian.com/trello/docs/exporting-data-from-trello/ · https://support.atlassian.com/trello/docs/making-sense-of-trellos-json-export/
- Trello API: https://developer.atlassian.com/cloud/trello/guides/rest-api/rate-limits/ · https://developer.atlassian.com/cloud/trello/guides/rest-api/webhooks/
- Cloudinary: https://cloudinary.com/pricing · https://cloudinary.com/documentation/image_upload_api_reference_destroy_by_public_id · https://cloudinary.com/documentation/admin_api_resources_delete_resources_by_public_id · https://cloudinary.com/documentation/admin_api_resources_delete_derived_resources · https://cloudinary.com/documentation/invalidate_cached_media_assets_on_the_cdn · https://cloudinary.com/documentation/upload_parameters
- Supabase: https://supabase.com/pricing · https://supabase.com/docs/guides/storage
- Cloudflare R2: https://developers.cloudflare.com/r2/pricing/ · https://developers.cloudflare.com/r2/buckets/object-lifecycles/ · https://developers.cloudflare.com/r2/api/s3/presigned-urls/
- Backblaze B2: https://www.backblaze.com/cloud-storage/pricing · https://www.backblaze.com/docs/cloud-storage-lifecycle-rules
- AWS S3: https://aws.amazon.com/s3/pricing/ (Standard price did not load: UNVERIFIED) · https://docs.aws.amazon.com/AmazonS3/latest/userguide/object-lifecycle-mgmt.html
- Vercel: https://vercel.com/pricing · https://vercel.com/docs/functions/limitations · https://vercel.com/docs/plans/hobby · https://vercel.com/docs/limits/fair-use-guidelines
- YouTube: https://support.google.com/youtube/answer/57404 · https://developers.google.com/youtube/v3/docs/videos · https://support.google.com/youtube/answer/72431 · https://developers.google.com/youtube/v3/docs/thumbnails/set
- Frame.io: https://help.frame.io/en/articles/9105232-shares-in-frame-io (no URL pattern stated)
- upload-post: https://www.upload-post.com · https://www.upload-post.com/pricing/ · https://docs.upload-post.com/api/upload-video.md
- Open-source tools: https://github.com/plankanban/planka (and its LICENSES/ file) · https://github.com/wekan/wekan · https://github.com/mattermost-community/focalboard · https://github.com/kanboard/kanboard · https://github.com/go-vikunja/vikunja · https://vikunja.io/docs/webhooks/ · https://github.com/makeplane/plane · https://developers.plane.so/ · https://github.com/kaleidos-ventures/taiga · https://github.com/nocodb/nocodb (LICENSE.md) · https://github.com/baserow/baserow · https://github.com/directus/directus · https://directus.com/license

**Could not verify:**
- Cloudinary per-plan upload size limits (support page returned 403)
- S3 Standard price
- Frame.io link formats
- Vercel Terms of Service on commercial use
- commercial Kanban tool prices
- NocoDB and Baserow kanban and webhook features
