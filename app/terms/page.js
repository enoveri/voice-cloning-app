import { PublicFooter, PublicHeader } from "@/components/public-shell";
import { CONTACT } from "@/lib/config";
export const metadata = { title: "Terms" };
export default function Terms() {
  return (<><PublicHeader /><main className="prose">
    <h1>Terms of use</h1>
    <p>These terms cover your use of Vetella Voice, run by Vetella AI Data Services. You need to be 18 or older to have an account.</p>
    <h2>Only voices you have the right to use</h2>
    <p>Add your own voice, an adult who is with you and agrees, or a child you are the parent or legal guardian of. You are responsible for that permission being real.</p>
    <h2>What isn&apos;t allowed</h2>
    <ul><li>Pretending to be someone else, or misleading people about who is speaking.</li><li>Fraud, harassment, threats, sexual content without consent, or anything sexual involving children.</li><li>Fake statements by public figures, including about elections.</li><li>Getting around voice checks used by banks or other services.</li><li>Getting around plan limits, or disrupting the service.</li></ul>
    <h2>Your work</h2>
    <p>Your scripts and recordings stay yours. Between you and Vetella, so do the voiceovers you make. You let us store and process them only to run the service. Tell listeners a voice is AI-generated where it could mislead them or where the law or a platform requires it.</p>
    <h2 id="licensing">Voice licensing · version 1</h2>
    <p>Only adults may offer their own voice with recorded consent. You must have permission to supply every recording and script. By publishing, you let signed-in members listen to your separate demo. A preview is for evaluation only. Clients receive no access to your source recording or voice model.</p>
    <p>The creator grants the named client permission to use the finished clip for one named project. The agreed script, sector, channels, territory, additional restrictions, placement count and duration in the licence record apply. Personal use is non-commercial. Advertising, audiobook and brand permissions cover only the specified project. An exclusive licence prevents overlapping Vetella Voice licences for that same saved voice during the term. It cannot guarantee exclusivity elsewhere.</p>
    <p>Register each distinct publication or ad before release. Views of the same publication do not count as new placements. Disclose AI speech. Never extract or clone a voice, train models, resell or sublicense a clip, impersonate someone, or use it for political campaigning, sexual content, fraud or deceptive endorsements.</p>
    <p>Publishing an instant clip approves delivery under the chosen terms. For a custom request the creator must approve the exact script and supply the audio. A free licence starts on approval or instant acceptance. Paid licences start on verified payment. Start checkout within 48 hours of approval. Before checkout, the buyer can withdraw and the owner can decline an unpaid request. Pausing or unlisting closes unpaid requests. Payments already started and active licences survive removal of a voice or listing.</p>
    <p>Each price is a one-time fee in Ugandan shillings. On a verified sale the creator earns 70%, rounded down to whole shillings. Vetella keeps the balance. We verify payout details through the creator’s account email and process transfers manually. Please resolve outstanding payments before closing your account.</p>
    <p>Stop use and remove publications when the term ends or access is suspended. Either party can suspend an active licence and give a reason. Downloads stop immediately. We review paid disputes and refunds manually. Refunded sales do not earn royalties. Downloaded copies cannot be recalled. For assistance, <a href={CONTACT}>contact us</a> with your licence ID.</p>
    <h2>The service</h2>
    <p>Vetella Voice is new. Features and limits may change, results can contain mistakes, and it may be unavailable at times. Keep your own copy of anything important.</p>
    <h2>If the rules are broken</h2>
    <p>We can remove a voice, pause an account or close it. To report misuse or ask a question, <a href={CONTACT}>contact us</a>.</p>
  </main><PublicFooter /></>);
}
