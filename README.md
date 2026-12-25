# Vetella Voice

Clone a voice from a 30 second reading, then turn scripts into voiceovers in that voice. Live at https://voice.vetelladata.com

- **App:** Next.js on Vercel. Pushing to `main` publishes.
- **Data:** Supabase project `vetella-voice` (sign-in, database, private audio files). Schema and rules are in `supabase/migrations`.
- **Run it:** `npm install && npm run dev`. There are no secrets to set.

## How it fits together
- **Speech model:** with no provider key, the app uses Resemble AI's free public Chatterbox demo from the browser. **That is for testing only:** it is shared and has a small daily limit. Adding a key switches to a paid provider, see below.
- `lib/cloud.js` is the only file that talks to Supabase.
- Plan limits (`plans` table), consent records and file access are enforced by the database, not the browser. Users can't change their own plan.
- `lib/consent.js` holds the consent wording. Bump the version when it changes.

## Common jobs
- **Move someone to a paid plan:** set `plan` on their row in `profiles` to `creator` or `business`.
- **Pause an account:** set `suspended` to true on their `profiles` row. This blocks new voices and voiceovers.
- **See who wants a paid plan:** `plan_interest`.

- **Put a plan on sale:** set `price_ugx` on its row in `plans`. While it is empty, people can only join the waiting list.

## Switching on a stronger speech model
In Supabase, open Edge Functions > Secrets and add **one** of these. The app picks it up on the next page load, with no code change or deploy.
- `ELEVENLABS_API_KEY`: ElevenLabs, model `eleven_v4`, adds Luganda, Kinyarwanda, Amharic and Somali. Needs an ElevenLabs plan with instant voice cloning. `ELEVENLABS_MODEL` overrides the model.
- `FAL_KEY`: Chatterbox on fal.ai, the same model family as the test demo. `FAL_MODEL` overrides the endpoint.
- `SPEECH_ENGINE` (optional): `elevenlabs` or `fal`, if both keys are set.

Remove the key and the app goes back to the test model. The code is in `supabase/functions/speak`; another provider is one more entry in `engines.ts`. It keeps `split.js` identical to `lib/split.js` (a test checks this). Scripts are read from the database, calls per voiceover are capped, and delivered speech counts towards the allowance even if it is dropped. **Every free user then costs real money**, up to their `chars_per_month`, so check the free limits in `plans` before adding a key.

Run the provider tests with `deno test --no-check --allow-env --allow-read tests/`.

## Payments
MTN MoMo and Airtel Money go through ioTec Pay, in the Supabase edge function `pay` (`supabase/functions/pay`). It needs three secrets, set in Supabase under Edge Functions > Secrets: `IOTEC_CLIENT_ID`, `IOTEC_CLIENT_SECRET`, `IOTEC_WALLET_ID`. A plan is only granted after ioTec itself confirms the amount, wallet and reference. Each payment buys 30 days and does not renew by itself.

## Before a public launch
Add a speech provider key, email sending through your own domain, the ioTec secrets and prices, and get the privacy notice and terms checked by a lawyer.
