# Vetella Voice

Clone a voice from a 30 second reading, then turn scripts into voiceovers in that voice. Live at https://voice.vetelladata.com

- **App:** Next.js on Vercel. Pushing to `main` publishes.
- **Data:** Supabase project `vetella-voice` (sign-in, database, private audio files). Schema and rules are in `supabase/migrations`.
- **Run it:** `npm install && npm run dev`. There are no secrets to set.

## How it fits together
- `lib/engines` holds the speech model, which is one swappable part. It currently calls Resemble AI's free public Chatterbox demo from the browser. **That is for testing only:** it is shared and has a small daily limit. A paid model needs its key kept on a server route that checks the user's allowance before generating.
- `lib/cloud.js` is the only file that talks to Supabase.
- Plan limits (`plans` table), consent records and file access are enforced by the database, not the browser. Users can't change their own plan.
- `lib/consent.js` holds the consent wording. Bump the version when it changes.

## Common jobs
- **Move someone to a paid plan:** set `plan` on their row in `profiles` to `creator` or `business`.
- **Pause an account:** set `suspended` to true on their `profiles` row. This blocks new voices and voiceovers.
- **See who wants a paid plan:** `plan_interest`.

## Before a public launch
Connect a production speech model, email sending through your own domain, payments, and get the privacy notice and terms checked by a lawyer.
