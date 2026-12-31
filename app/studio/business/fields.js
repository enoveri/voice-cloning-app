import { dataRules, usd } from "@/lib/business.mjs";
export const titles = {
  profile: "Business profile",
  offer: "List a speech dataset",
  request: "Request a quote",
  quote: "Issue a quote",
  accept: "Accept quote and issue PO",
  paid: "Record external payment",
  payout: "Record supplier payout",
  key: "Create API key",
  authorise: "Approve data use",
  deliver: "Release delivery",
  remove: "Delete job",
  close: "Close request",
  revoke: "Revoke key",
  retire: "Retire listing",
  suspend: "Suspend access",
  forget: "Delete inquiry",
};
export function Fields({ op, item, voices, brands, org, service }) {
  switch (op) {
    case "profile":
      return (
        <>
          <label>
            Company or agency
            <input
              name="company"
              required
              minLength={2}
              maxLength={80}
              defaultValue={org?.company}
              placeholder="Your trading name"
            />
          </label>
          <label>
            Client welcome message
            <textarea
              name="intro"
              minLength={5}
              maxLength={220}
              required
              defaultValue={
                org?.intro ||
                "Tell us about your audience, preferred languages and production timeline."
              }
            />
          </label>
          <label>
            Brand colour
            <input
              type="color"
              name="color"
              defaultValue={org?.color || "#ff7848"}
            />
          </label>
          <label className="biz-check">
            <input
              type="checkbox"
              name="live"
              value="true"
              defaultChecked={org?.live}
            />
            Publish my branded brief form. Anyone with the link can see the name
            and message and submit a project.
          </label>
          <Consent>I represent this business and can use its name.</Consent>
        </>
      );
    case "offer":
      return (
        <>
          <p>
            List a separate collection of your own speech. Only details are
            listed. Upload a ZIP after an approved order is paid.
          </p>
          <label>
            Eligible voice
            <select name="id" required>
              {voices
                .filter(
                  (v) =>
                    v.relationship === "self" && v.consent_method === "spoken",
                )
                .map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Dataset name
            <input name="title" required minLength={3} maxLength={90} />
          </label>
          <label>
            Language and accent
            <input name="language" required minLength={2} maxLength={55} />
          </label>
          <label>
            Recording conditions, file format and transcripts
            <textarea name="details" required minLength={12} maxLength={600} />
          </label>
          <label>
            Recorded minutes
            <input name="minutes" type="number" min="1" max="600" required />
          </label>
          <label>
            Your fee per approved project in USD
            <input name="price" type="number" min="1" max="100000" required />
          </label>
          <p>{dataRules}</p>
          <label className="biz-check">
            <input type="checkbox" name="training" value="true" />
            Also consider speech recognition training requests. Each requires my
            approval.
          </label>
          <Consent>
            I am an adult. Only my voice is in this dataset. I control these
            recordings and can deliver the files in one ZIP up to 40 MB. I agree
            to review evaluation requests.
          </Consent>
        </>
      );
    case "request":
      return (
        <>
          <p>{org.company} · Our team will quote in USD.</p>
          {item ? (
            <>
              <h3>{item.title}</h3>
              <label>
                Requested use
                <select name="purpose">
                  <option value="Evaluation">Evaluation only</option>
                  {item.training && (
                    <option value="ASR training">
                      Speech recognition training
                    </option>
                  )}
                </select>
              </label>
              <p>{dataRules}</p>
            </>
          ) : (
            <label>
              Service
              <select name="service" defaultValue={service || "Brand voice"}>
                {[
                  "Brand voice",
                  "Production",
                  "Agency partnership",
                  "API integration",
                  "Custom collection",
                ].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          )}
          <label>
            Project title
            <input name="title" required minLength={3} maxLength={100} />
          </label>
          <label>
            Scope and requirements
            <textarea
              name="scope"
              required
              minLength={15}
              maxLength={1600}
              rows={5}
              placeholder="Tell us the languages, volume, channels, territory, intended use, budget and deadline."
            />
          </label>
          <Consent>
            Share this request with Vetella
            {item ? " and the dataset owner" : ""}. I understand that no rights
            transfer at this stage.
          </Consent>
        </>
      );
    case "key":
      return (
        <>
          <label>
            Key name
            <input
              required
              name="label"
              minLength={2}
              maxLength={70}
              placeholder="Support line"
            />
          </label>
          <label>
            Permission
            <select name="id" defaultValue={item?.id || ""}>
              <option value="">Isolated script queue</option>
              {brands
                .filter((b) => b.registered > 0)
                .map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.project} · {b.alias} · {b.id.slice(0, 6)}
                  </option>
                ))}
            </select>
          </label>
          <p>
            Queue keys can submit scripts and retrieve their results. Clip keys
            fetch one approved recording for its registered use. Keys expire in
            30 days. Store them on your server.
          </p>
        </>
      );
    case "quote":
      return (
        <>
          <label>
            Total price in USD
            <input
              name="usd"
              type="number"
              min={item.supplier_usd || 1}
              max="10000000"
              required
            />
          </label>
          <label>
            Deliverables, agreed rights, timing and payment instructions
            <textarea required minLength={15} maxLength={1600} name="terms" />
          </label>
          <p>
            Valid for 14 days. Terms cannot expand the speaker’s permission.
          </p>
        </>
      );
    case "accept":
      return (
        <>
          <h3>
            {item.title} · {usd(item.usd)} USD
          </h3>
          <p>{item.scope}</p>
          <p>{item.terms}</p>
          {item.corpus && (
            <p>
              {item.purpose} · {dataRules}
            </p>
          )}
          <label>
            Purchase order number
            <input required name="po" minLength={2} maxLength={100} />
          </label>
          <label>
            Authorised signatory
            <input required name="signer" minLength={2} maxLength={100} />
          </label>
          <Consent>
            I accept the scope, price and terms on behalf of {item.company}.
            This creates a payment obligation.
          </Consent>
        </>
      );
    case "authorise":
      return (
        <>
          <h3>
            {item.company} · {item.purpose}
          </h3>
          <p>{item.scope}</p>
          <p>{dataRules}</p>
          <Consent>
            I grant this specific use of my separate dataset for{" "}
            {usd(item.supplier_usd)} USD, effective on release.
          </Consent>
        </>
      );
    case "paid":
    case "payout":
      return (
        <>
          <p>
            This records a completed external transfer. Verify{" "}
            {usd(op === "paid" ? item.usd : item.supplier_usd)} USD and the
            recipient before continuing.
          </p>
          <label>
            Verified transfer reference
            <input name={op} required minLength={5} maxLength={100} />
          </label>
        </>
      );
    default:
      return (
        <p>
          {
            {
              deliver:
                "I verified the archive, agreed scope and payment. Release it to the buyer.",
              revoke:
                "This permanently deletes this key, its queued scripts and results.",
              close: "Close this request and discard any outstanding quote?",
              retire:
                "Stop new requests and close all unaccepted requests for this dataset. Existing contracts continue.",
              suspend:
                "This blocks further downloads and processing. Copies already downloaded cannot be recalled. Contact Vetella to resolve existing obligations.",
              forget:
                "Permanently remove the client’s inquiry and contact details?",
              remove: "This permanently deletes the script and any API result.",
            }[op]
          }
        </p>
      );
  }
}
function Consent({ children }) {
  return (
    <label className="biz-check">
      <input type="checkbox" required />
      <span>
        {children}{" "}
        <a href="/terms#business" target="_blank" rel="noreferrer">
          Read terms
        </a>
      </span>
    </label>
  );
}
