// The speech model is one swappable part. An engine has: id, provider, maxChars,
// and generate({ text, sample, language, seed }) which returns an audio Blob.
// To change model, add a file here and point `engine` at it. Paid models need their
// key kept on the server, so theirs should call a route handler, not the provider.
import { chatterboxDemo } from "./chatterbox-demo";
export const engine = chatterboxDemo;
