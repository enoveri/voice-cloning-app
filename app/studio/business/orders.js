import { useState } from "react";
import { Sheet } from "@/components/sheet";
import {
  usd,
  expired,
  states,
  documentText,
  dataRules,
} from "@/lib/business.mjs";
import { deliveries } from "@/lib/cloud";
import { saveFile } from "@/lib/save";
import { date } from "@/lib/licensing.mjs";
import { Down, Shield } from "@/components/icons";

function archiveName(d) {
  return d.id + ".zip";
}
function Order({ d, corpus, admin, open, refresh }) {
  const [message, set] = useState(""),
    [busy, work] = useState(false);
  const staff = admin && !d.mine && !d.providing;
  const canAttach = d.corpus ? d.providing : staff;
  async function transfer(file) {
    work(true);
    set("");
    try {
      const path = archiveName(d);
      if (file) {
        if (
          !file.name.toLowerCase().endsWith(".zip") ||
          file.size > 41943040 ||
          file.size < 22
        )
          throw Error("Select a ZIP file up to 40 MB.");
        const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
        if (head.join(",") !== "80,75,3,4")
          throw Error("This is not a valid ZIP archive.");
        if (
          !confirm(
            "Submit this final archive for staff review? You cannot replace an uploaded file.",
          )
        )
          return;
        const { error } = await deliveries.upload(path, file, {
          contentType: "application/zip",
          upsert: false,
        });
        if (error) throw error;
        await refresh();
      } else {
        const { data, error } = await deliveries.download(path);
        if (error) throw error;
        saveFile(data, path);
      }
    } catch (e) {
      set(e.message || "Transfer failed. Check access and try again.");
    } finally {
      work(false);
    }
  }
  const action = (op, title, plain = false) => (
    <button
      className={"btn small" + (plain ? " plain" : "")}
      onClick={() => open(op, d)}
    >
      {title}
    </button>
  );
  const [documentType, preview] = useState(null);
  const doc = (type) => (
    <button
      className="btn small plain"
      key={type}
      onClick={() => preview(type)}
    >
      {type}
    </button>
  );
  const overdue = expired(d);
  return (
    <article className="biz-card">
      <div className="biz-row">
        <span className="biz-tag">
          {overdue ? "Quote expired" : states[d.state]}
        </span>
        <small>{date(d.created)}</small>
      </div>
      <div>
        <h3>{d.title}</h3>
        <p>
          {d.company} · {d.service}
        </p>
      </div>
      <p>{d.scope}</p>
      {corpus && (
        <div className="biz-info">
          <b>
            {corpus.title} · {d.purpose}
          </b>
          <p>{dataRules}</p>
          {d.authorised && (
            <small>Speaker approval · {date(d.authorised)}</small>
          )}
          {d.supplier_usd && (
            <p>
              Supplier fee · {usd(d.supplier_usd)}{" "}
              {d.payout && " · Paid " + d.payout}
            </p>
          )}
        </div>
      )}
      {d.quoted && (
        <>
          <h3>{usd(d.usd)} USD</h3>
          <p>{d.terms}</p>
          {d.state === "quoted" && (
            <small>
              Valid until {date(new Date(Date.parse(d.quoted) + 1209600000))}
            </small>
          )}
        </>
      )}
      {d.accepted && !d.providing && (
        <p>
          PO {d.po} · {d.signer} · {date(d.accepted)}
        </p>
      )}
      {d.state === "ordered" && (
        <p>
          Pay by arrangement with Vetella. We verify external transfers before
          release.
        </p>
      )}
      {d.paid && (
        <p>
          Payment recorded · {date(d.paid)} {d.receipt}
        </p>
      )}
      {d.delivered && (
        <p>
          Released · {date(d.delivered)}
          {d.corpus &&
            " · Ends " +
              date(new Date(Date.parse(d.delivered) + 90 * 86400000))}
        </p>
      )}
      {staff && (
        <p>
          Client · {d.buyer_email || "Account closed"}
          {d.seller_email && " · Speaker " + d.seller_email}
        </p>
      )}
      {d.state === "paid" &&
        !d.uploaded &&
        (canAttach ? (
          <label>
            Final files · ZIP up to 40 MB
            <input
              type="file"
              accept=".zip"
              disabled={busy}
              onChange={(e) => {
                const file = e.target.files[0];
                e.target.value = "";
                if (file) transfer(file);
              }}
            />
          </label>
        ) : (
          <p>Awaiting production files.</p>
        ))}
      {d.state === "paid" && d.uploaded && <p>Awaiting archive review.</p>}
      {message && (
        <p className="bad" role="alert">
          {message}
        </p>
      )}
      <div className="biz-actions">
        {d.providing &&
          d.state === "consent" &&
          action("authorise", "Review permission")}
        {staff && d.state === "requested" && action("quote", "Issue quote")}
        {d.mine &&
          d.state === "quoted" &&
          !overdue &&
          action("accept", "Accept & issue PO")}
        {staff && d.state === "ordered" && action("paid", "Record payment")}
        {staff &&
          d.state === "paid" &&
          d.uploaded &&
          action("deliver", "Approve release")}
        {staff &&
          d.corpus &&
          d.state === "delivered" &&
          !d.payout &&
          action("payout", "Record payout")}
        {((staff && d.state === "paid" && d.uploaded) ||
          (d.mine &&
            d.state === "delivered" &&
            (!d.corpus ||
              Date.parse(d.delivered) + 90 * 86400000 > Date.now()))) && (
          <button
            disabled={busy}
            className="btn small"
            onClick={() => transfer()}
          >
            <Down />
            {staff ? "Review ZIP" : "Download ZIP"}
          </button>
        )}
        {["requested", "consent", "quoted"].includes(d.state) &&
          action("close", "Close request", true)}
        {d.corpus &&
          ["ordered", "paid", "delivered"].includes(d.state) &&
          action("suspend", "Suspend use", true)}
      </div>
      <details>
        <summary>Order records</summary>
        <small>{d.id}</small>
        <div className="biz-actions">
          {d.quoted && !d.providing && doc("Quote")}
          {d.accepted &&
            !d.providing &&
            ["Agreement", "Purchase order", "Invoice"].map(doc)}
        </div>
      </details>
      {documentType && (
        <Sheet open title={documentType} onClose={() => preview(null)} wide>
          <div className="biz-paper">
            <header>
              <strong>Vetella Voice</strong>
              <small>Vetella AI Data Services · Kampala, Uganda</small>
            </header>
            <h2>{documentType}</h2>
            <small>{d.id}</small>
            <p>
              {d.company} · {d.title}
            </p>
            <small>
              {documentType === "Quote"
                ? "Quoted " + date(d.quoted) + " · Valid for 14 days"
                : "Ordered " + date(d.accepted) + " · PO " + d.po}
            </small>
            <h3>
              {d.service} · {d.purpose}
            </h3>
            <p>{d.scope}</p>
            {corpus && (
              <>
                <b>
                  {corpus.title} · {corpus.language} · {corpus.minutes} min
                </b>
                <p>{dataRules}</p>
                <small>Speaker approval · {date(d.authorised)}</small>
              </>
            )}
            <p>{d.terms}</p>
            <div className="biz-row">
              <strong>Total in USD</strong>
              <h2>{usd(d.usd)}</h2>
            </div>
            {d.accepted && (
              <p>
                Accepted by {d.signer} on {date(d.accepted)}
              </p>
            )}
            <p>
              {overdue ? "Quote expired" : states[d.state]}{" "}
              {d.receipt && " · " + d.receipt}
            </p>
            {d.delivered && <p>Delivery date · {date(d.delivered)}</p>}
            <small>
              voice.vetelladata.com/terms#business · {d.terms_version}
            </small>
          </div>
          <div className="biz-actions">
            <button className="btn small" onClick={() => window.print()}>
              Print or save PDF
            </button>
            <button
              className="btn small plain"
              onClick={() =>
                saveFile(
                  new Blob([documentText(d, corpus, documentType)], {
                    type: "text/plain",
                  }),
                  documentType + "-" + d.id + ".txt",
                )
              }
            >
              <Down />
              Text record
            </button>
          </div>
        </Sheet>
      )}
    </article>
  );
}
export default function Orders({ deals, catalog, admin, open, refresh }) {
  const [view, filter] = useState("");
  const rows = deals.filter(
    (d) =>
      !view ||
      (view === "staff" && !d.mine && !d.providing) ||
      (view === "mine" && d.mine) ||
      (view === "supply" && d.providing) ||
      view === d.state,
  );
  return (
    <>
      <div className="biz-row">
        <h2>Procurement</h2>
        <select
          aria-label="Order filter"
          value={view}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">All orders</option>
          <option value="mine">My purchases</option>
          <option value="supply">My supply</option>
          {admin && <option value="staff">Admin queue</option>}
          {Object.entries(states).map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </div>
      <div className="biz-grid">
        {rows.map((d) => (
          <Order
            key={d.id}
            {...{
              d,
              admin,
              open,
              refresh,
              corpus: catalog.find((c) => c.id === d.corpus),
            }}
          />
        ))}
        {!rows.length && (
          <div className="biz-card">
            <Shield />
            <h3>No orders in this view</h3>
            <p>
              Request a quote to agree on scope and pricing. Accepted quotes
              include a purchase order, contract and invoice.
            </p>
            <button className="btn small" onClick={() => open("request")}>
              Request quote
            </button>
          </div>
        )}
      </div>
    </>
  );
}
