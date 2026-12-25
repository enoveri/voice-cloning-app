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
