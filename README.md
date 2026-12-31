# Vetella Voice

Clone a voice from a 30 second reading, then turn scripts into voiceovers in that voice. Live at https://voice.vetelladata.com

- **App:** Next.js on Vercel. Pushing to `main` publishes.
- **Data:** Supabase project `vetella-voice` (sign-in, database, private audio files). Schema and rules are in `supabase/migrations`.
- **Run it:** `npm install && npm run dev`. There are no secrets to set.

## How it fits together
- **Speech models:** listed in `lib/engines/index.js`. The free ones are public demos on Hugging Face, plus Pocket, which runs on the visitor's device. **The public demos are shared and can be busy or run out for the day.** Each model names who receives the recording, and the studio shows that before it is first used.
- `lib/cloud.js` is the only file that talks to Supabase.
- Plan limits (`plans` table), consent records and file access are enforced by the database, not the browser. Users can't change their own plan.
- `lib/consent.js` holds the consent wording. Bump the version when it changes.

## Common jobs
- **Move someone to a paid plan:** set `plan` on their row in `profiles` to `creator` or `business`.
- **Pause an account:** set `suspended` to true on their `profiles` row. This blocks new voices and voiceovers.
- **See who wants a paid plan:** `plan_interest`.

- **Put a plan on sale:** set `price_ugx` on its row in `plans`. While it is empty, people can only join the waiting list.

## Switching on the premium models
In Supabase, open Edge Functions > Secrets and add either or both. The app picks them up on the next page load. Only people on a paid plan can use them, and the server checks this.
- `ELEVENLABS_API_KEY`: Eleven v4, adds Luganda, Kinyarwanda, Amharic and Somali. Needs an ElevenLabs plan with instant voice cloning. `ELEVENLABS_MODEL` overrides the model.
- `FAL_KEY`: Chatterbox Pro on fal.ai. `FAL_MODEL` overrides the endpoint.

The code is in `supabase/functions/speak`. It keeps `split.js` identical to `lib/split.js` (a test checks this). Scripts are read from the database, calls per voiceover are capped, and delivered speech counts towards the allowance even if it is dropped.

Run the provider tests with `deno test --no-check --allow-env --allow-read tests/`.

## Google sign-in and One Tap
`components/one-tap.js` shows Google's One Tap on the home and sign-in pages. It gets the public client ID from the edge function `google-id`, so there is nothing to configure beyond Google in Supabase. The studio pages are cross-origin isolated (`next.config.mjs`) and the public ones are not, because One Tap can't open on isolated pages. Move between them with full page loads, not `router`.

## Payments
MTN MoMo and Airtel Money go through ioTec Pay, in the Supabase edge function `pay` (`supabase/functions/pay`). It needs three secrets, set in Supabase under Edge Functions > Secrets: `IOTEC_CLIENT_ID`, `IOTEC_CLIENT_SECRET`, `IOTEC_WALLET_ID`. A plan is only granted after ioTec itself confirms the amount, wallet and reference. Each payment buys 30 days and does not renew by itself.

## Before a public launch
Add a speech provider key, email sending through your own domain, the ioTec secrets and prices, and get the privacy notice and terms checked by a lawyer.

## Admin panel

`/studio/admin` shows accounts, payments, plans and a history of admin changes. Admins are listed in `private.admins`, which the API can't reach, and every `admin_*` function checks that list itself. It never returns scripts or audio. To add an admin, see the note at the top of `supabase/migrations/20261225183000_admin.sql`.

## Production studio

`/studio/projects` is a cloud-saved, account-private workspace for producing a full podcast, course, campaign, story or localization job. Choose a template or start blank; edit, reorder and save up to 24 scenes. Each scene has its own consented voice, language, speech model and pause. Rendering uses the existing server-enforced plan limits and provider disclosure. If the scene changes, its old take becomes stale rather than silently being reused. Matching existing audio from the library can also be attached manually.

After every scene has a current saved take, export the joined audio (MP3 or WAV) or scene-level SRT captions. The plain text script can be exported at any time. Assembly happens on the user's device; complete audio projects are limited to 20 minutes per export to keep mobile memory usage reasonable. Captions use scene timing, not word-level alignment. Deleting a project leaves its existing voiceovers in the library; closing an account removes saved projects through the profile's cascading deletion.

Apply `supabase/migrations/20261230210000_production_projects.sql` before publishing. The project table explicitly denies anonymous access and uses owner-only read/write/delete policies. Revision checks prevent overwriting stale changes from another device.

Run production workflow unit tests with `node --test tests/production.test.mjs`.

### Working with a full script

Use **Import script** in Projects to paste text or select a plain text file. In Dialogue mode, put each turn on its own line, for example `Host: Welcome.` and `Guest: Thank you.` Assign one recorded voice per speaker. Narration mode treats each line as prose. Both modes split overlong lines within plan limits and reject imports above 24 scenes without truncating them.

Projects save after a pause in editing. Wait for the saved confirmation before leaving. Duplicate a saved production to make another edition. The pronunciation guide expands case-sensitive whole terms in the speech request and library script, keeping original project captions and transcript spelling. The review panel shows the required characters, provider disclosures and remaining daily renders. Render remaining skips ready scenes, respects the existing account limits and stops if a scene fails. Keep the tab open. If interrupted, return to the saved project to review unfinished scenes.

Choose a volume adjustment for each scene and preview the full mix before downloading. Volume adjustments apply only to the combined file, and positive gain is limited by the available peak headroom. No regeneration is needed for volume, reordering or pauses. SRT exports use scene lengths and pauses, without word alignment. Localization requires translated text supplied by the creator.

## Creator workflows

The project editor includes a script writer, language copies, direct microphone takes and captioned videos. The writer uses the browser LanguageModel API when available. Translation uses the browser Translator API and skips lines the creator has already written. Model availability depends on browser, device and language pair. The outline and manual editor work without either API. Localized projects preserve speaker choices and mix levels, discard old takes and require fresh review. Microphone takes use the existing voiceover allowance and are saved to the private Library.

Video export dynamically loads MediaBunny and uses WebCodecs with a 24 fps timeline. The browser selects MP4 with AVC/AAC when supported or WebM with VP8/Opus. The maximum duration is three minutes. Uploaded visuals stay in the browser. The new soundtrack replaces the source audio. Captions are spaced proportionally within each scene. This workflow requires a script and finished takes and does not extract speech or match lips.

## Casting and Business delivery

Apply the production projects and casting and delivery migrations before rollout. The voice_tools schema is private. Its tables deliberately have no client policies. Signed-in members use voice_cast to publish their own ready voice profiles and exchange briefs. A positive response indicates interest only. Audio access, licence grants, transfers and royalties are outside this workflow.

Business owners can issue one read-only bearer key per project under Project API. Keep it on the server. Example request using a key stored in an environment variable

```sh
curl --fail -H "Authorization: Bearer $VETELLA_PROJECT_KEY" https://voice.vetelladata.com/api/v1/project
```

The endpoint returns title, revision, updated_at and ordered scenes with title, script, language and pause. It excludes takes and speaker identifiers. Each project allows 1,000 reads per 24-hour window. A key expires after 30 days. Replacing or revoking it invalidates the old key. A missing, revoked or expired key yields 401, quota exhaustion yields 429 and upstream failure yields 503.

Run unit tests with `node --test tests/*.test.mjs` and verify a production build with `npm run build`.

## Narrator studio

The signed-in route `/studio/narrators` works without registering a personal voice. Local synthesis runs in a separate worker with pinned Hugging Face downloads, browser caching and optional pack removal. Tiny Voca LG reads Luganda. Kitten TTS 2 Nano and Kokoro 82M read English. Build and dev copy the ONNX runtime, phonemizer and decompressor to the site. See `public/speech/credits.txt` for attribution.

Smart selection only picks local models. The public Sunbird and ZONOS3 demos require explicit consent for each submission and can be rate-limited. Preset takes are temporary, with up to four comparisons per page and WAV or MP3 export. ZONOS3 in Create and Projects also supports a personal sample marked as the user's own. This uses the existing metered voiceover workflow.

Run `node --test tests/*.test.mjs` for offline tests. Run `npm run build` before deploying.

## Voice licensing

Apply the licensing and placement migrations in order after voice casting. Deploy `license-pay` using the same ioTec secrets as plan checkout. It checks the Supabase user token itself. Only the service role can call the payment ledger. No client can mark a payment successful.

At `/studio/licensing`, adults can opt in with their own listed voice and spoken consent. The separate demo is available to members. Instant offers license a fixed finished clip. Custom delivery requires approval of the buyer's exact script and audio by the owner. English generation runs locally with Pocket. Short human takes and uploads work without any speech provider. Licences cover one project and expire from activation.

Buyers check pending collections in Purchases. The page also polls briefly while visible. If a transaction is uncertain, reconcile the external ID in ioTec before retrying. An independent administrator can check pending payments in Settlement, verify recipients using their account email, then record a completed external payout or refund with its transaction reference. Recording a transfer does not move funds. Creator share is 70% rounded down to whole UGX. Handle any recovery of previously paid earnings separately when reviewing a refund.

Run `node --test tests/*.test.mjs` on Node 24 and `node tests/licensing-db.cjs` after installing development dependencies. The latter uses an isolated PostgreSQL database in memory. Keep test fixtures out of production.

## Business studio

Use `/business` for the service page and `/studio/business` for the single-account workspace. Apply the business migration after licensing. It provisions a private delivery bucket, supplier and order records, a branded intake endpoint, separate queue and licensed clip credentials, and role-scoped permissions. The existing admin role manages USD quotes and records verified external settlements in Orders. An administrator cannot issue a quote or confirm settlement for their own transaction.

Each provider lists their own speech separately. A named request requires a new approval before quoting. The single-archive handoff is limited to 40 MB. Check the scope and scan the archive safely before releasing it. Confirm the issuer and accuracy of payment instructions independently. Quotes expire after 14 days. Data access expires 90 days after release. Suspension blocks downloads. Use a separate signed scope and secure agreed transfer for any larger collection. Business terms never expand the rights in a marketplace clip.

The same-origin API accepts a server-side Bearer key at `/api/v1/voice`. A clip key allows GET for one active commercial recording with a registered placement. A queue key accepts POST with a JSON script and returns 202 with an ID. Review the script in Batch, choose a local preset, then render and release. GET with the id query parameter returns 202 while pending or an audio/mpeg body once ready. Queue keys are isolated. Each key expires in 30 days and has a daily cap of 1,000 calls. Each queue can hold 25 jobs. Revoking a key clears its queue and results. The API does not perform unattended voice cloning.

Run the Node tests and isolated database harness described above to cover both licensing and business orders. No live checkout or file uploads are needed.

## Video voiceovers and audiobooks

Open Projects and choose Video voiceover or Audiobook. Both run in the signed-in studio. Source data, scene edits and section audio are held in IndexedDB by account and tool. The reader processes bounded passages with a shared worker and reuses completed audio on resume. Keep the browser tab open. Each tool stores one local draft. Clear it to import another project. Local storage is subject to device quota and browser eviction.

Video accepts browser-decodable MP4 or WebM up to 5 minutes and 400 MB. A local worker runs quantized ViT-GPT2 on sampled frames. Review descriptions before publishing. For a directed script, the optional Gemini writer sends two stills per scene to Google using a key provided for the session. It never transcribes dialogue. Video export prefers MP4 with AVC and AAC, then WebM with VP8 and Opus. Unsupported devices can still export narration and SRT. A film retains its original aspect ratio at up to 1080p.

Audiobook import supports selectable PDF text with PDF.js, EPUB reading order, DOCX paragraphs, plain text and Markdown. Scans need OCR before upload. No DRM bypass. Narration exports as chapter MP3s in a ZIP with timing metadata or one continuous MP3. The public speech credits list local models and their sources. The prebuild step copies the matching PDF worker into the isolated static runtime folder.

For browser verification, use short owned media fixtures and separate test accounts. Check import, speaker preview, chapter edits, stopping and resuming after reload, clip alignment, mixed audio, subtitle timing and the final container. Run the Node tests for passage splitting, scene boundaries and caption timing.
