# Voice Cloning App

Internal Vetella test tool: enter the speaker's name, tick consent, record or upload a sample, then type text and hear it in that voice.

Run it with `npm install && npm run dev`. No keys or paid accounts are needed.

- **Model:** Chatterbox Multilingual V3 (MIT licence), through Resemble AI's free public demo on Hugging Face, called from the browser. It is shared, has a daily limit and can be slow or offline. For real use, host the model privately; `NEXT_PUBLIC_TTS_SPACE` points the app at another Space or URL.
- **Consent:** a voice can't be added without a name and a ticked box. Name, time, wording and version are stored with the sample. Change `lib/consent.js` and bump the version together.
- **Long scripts:** up to 3,000 characters, split at sentence ends, generated one part at a time and joined in the browser into a single WAV.
- **Storage:** voices live in the browser (IndexedDB). Clearing site data deletes them and their consent records.
- **Privacy:** samples are sent to that third-party demo when speech is generated. Don't use sensitive recordings.
