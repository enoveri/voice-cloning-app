import { PublicFooter, PublicHeader } from "@/components/public-shell";
import { CONTACT } from "@/lib/config";
import { SpeechProvider } from "@/components/speech-provider";
export const metadata = { title: "Privacy" };
export default function Privacy() {
  return (<><PublicHeader /><main className="prose">
    <h1>Privacy</h1>
    <p>Vetella Voice is run by Vetella AI Data Services in Kampala, Uganda. This page says what we keep, why, and who else handles it.</p>
    <h2>What we keep</h2>
    <ul><li>Your email address and password (stored in scrambled form), so you can sign in. If you use Google, we get your name, email address and profile picture from Google instead of a password.</li><li>Our home and sign-in pages load Google&apos;s sign-in tool, so Google can see that your browser opened them.</li><li>Voice recordings you add, and the title and speaker name you give each one. A recording that hasn&apos;t finished saving stays on your own device for up to a week, so you can try again.</li><li>A consent record for each voice: whose voice it is, how and when they agreed, and the words they saw.</li><li>Your scripts, saved production projects, voiceovers and how much of your plan you have used.</li></ul>
    <h2>Production tools and sharing</h2>
    <p>Browser drafting and translation use local models where supported. When you create a project, the script is saved to your account. Video backgrounds are processed locally. Saving a recorded scene stores the take in your private Library.</p>
    <p>Adults can opt in to voice casting. Signed-in members can see your chosen display name, languages, description and starting rate. Casting profiles alone do not share audio. Briefs and any contact details in them are shared between the sender and the listing owner. Removing a listing deletes its associated briefs. Removing a voice hides its listing. Never include confidential information in a listing.</p>
    <h2>Voice licensing</h2>
    <p>If you publish an offer, signed-in members can hear up to eight seconds of your separate demo and read the offer details, including any instant clip script. The original voice sample stays private. Only the buyer and creator see custom scripts, agreed terms, placement details and download counts in the marketplace. The buyer can download the finished audio while the licence is active. Copies they have already downloaded remain with them.</p>
    <p>We keep the offer and order records, including the script, approved audio, agreed terms, placement history and payment records, separately so we can fulfil licences, account for payments and handle disputes even after a voice or account is deleted. Removing the listing stops sales and removes its preview. Settlement admins can see account emails, payment details, transfer references and dispute reasons. Please avoid private information in scripts and dispute reports.</p>
    <h2>Project access</h2>
    <p>A Business project key lets whoever holds it read the current script and future edits, including scene titles and timing. Keys expire after 30 days. Revoke access in Project API. Copies recipients already made remain with them.</p>
    <h2>Preset narrators</h2>
    <p>Kitten, Kokoro and Tiny Voca generate speech locally. Downloads contact Hugging Face for the model files. The browser can cache those files until removed or evicted. The public Sunbird Tacotron 2 demo operated by damla921 and the ZONOS3 Mini demo operated by Zyphra receive the script you approve and may store their outputs. Preset narration does not use your voice recording. Your comparison takes stay in this tab until you leave the page or remove them, unless you download them.</p>
    <h2>Why</h2>
    <p>To create the voices and voiceovers you ask for, to apply plan limits, and to show that a speaker agreed. We don&apos;t sell your recordings or use them to train our own models.</p>
    <h2>What our team can see</h2>
    <p>Admins can see your email address, plan, payments, how much you have used, and the title, speaker and consent details of each voice. The admin panel doesn&apos;t show your scripts or play your recordings and voiceovers. Changes made there are recorded.</p>
    <h2>Who else handles it</h2>
    <ul><li>Supabase stores accounts, recordings, projects and voiceovers, in Germany.</li><li>Vercel hosts this website.</li><li>ioTec handles mobile money payments. We send them your phone number and the amount. We keep only the last three digits, the amount and the result, and we never see your PIN.</li><li><SpeechProvider /></li></ul>
    <h2>How long</h2>
    <p>We keep recordings, voiceovers and saved projects until you delete them. Deleting a project does not delete its separately saved voiceovers. When you delete a voice, its recording is erased, along with any copy ElevenLabs holds for us. The free public demos may hold on to files for a while under their own terms, which we don&apos;t control. The consent record stays until you close your account. Closing your account erases your private studio content. We retain licensing records as described above and payment records for accounting.</p>
    <h2>Your choices</h2>
    <p>You can play, download and delete your voices and voiceovers in the studio, and close your account from the Account page. If someone has used your voice without permission, or you want to see or correct what we hold, <a href={CONTACT}>contact us</a>.</p>
  </main><PublicFooter /></>);
}
