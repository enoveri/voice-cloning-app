// Change the version whenever any wording here changes. It is stored with every voice.
export const CONSENT_VERSION = "v4";
const USE = "I agree to Vetella storing this recording and creating a clone of the voice from it. To generate speech, the recording is sent to the speech model provider, which may keep a copy of the voice until I delete it. Vetella may change provider, and always names the current one here and in the privacy notice. I can delete the voice at any time.";
export const WHO = [
  { id: "self", label: "My own voice", consent: `This is my own voice. ${USE}` },
  { id: "present", label: "Someone here with me", consent: `The speaker is an adult, is here with me, and has agreed. They will record this themselves. ${USE}` },
  { id: "child", label: "My child", consent: `I am the parent or legal guardian of this child, who is under 18, and I agree on their behalf. ${USE}` },
];
export function readingScript(who, name) {
  const intro = who === "child" ? `Hello, my name is ${name}.` : `My name is ${name}, and I agree to Vetella making a clone of my voice.`;
  return `${intro} I am speaking at my normal pace, in a quiet room. Some mornings I wake before the sun and listen to the birds. Then the streets fill with people, music and traffic. What would you say if the whole world could hear you? I would start with hello, and tell them something true.`;
}
