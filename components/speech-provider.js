import { MODELS } from "@/lib/engines";
export function SpeechProvider() {
  const sent = [...new Set(MODELS.filter((m) => m.sends).map((m) => m.sends))];
  return <>When you clone a voice with a hosted speech model, your script and the voice recording go to whoever runs the model you picked in the studio, under their own terms: {sent.slice(0, -1).join(", ")} or {sent.at(-1)}. The public demos are free services we don&apos;t control, so don&apos;t use sensitive recordings or scripts with them. The Pocket model runs on your own device and sends nothing. ElevenLabs may keep a copy of the voice so it can speak again, until you delete the voice here.</>;
}
