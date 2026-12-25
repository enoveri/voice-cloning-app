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
    <h2>The service</h2>
    <p>Vetella Voice is new. Features and limits may change, results can contain mistakes, and it may be unavailable at times. Keep your own copy of anything important.</p>
    <h2>If the rules are broken</h2>
    <p>We can remove a voice, pause an account or close it. To report misuse or ask a question, <a href={CONTACT}>contact us</a>.</p>
  </main><PublicFooter /></>);
}
