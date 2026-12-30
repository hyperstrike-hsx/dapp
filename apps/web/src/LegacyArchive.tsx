import { useState } from "react";
const keys = [
  ["hyperstrike.paperPredictions.v1", "Historical skin paper predictions"],
  ["hyperstrike.demoWorldCupPredictions.v1", "World Cup demo predictions"],
  [
    "hyperstrike.liveWorldCupPredictions.v1",
    "Legacy World Cup records — onchain status unverified",
  ],
] as const;
export function LegacyArchive() {
  const [open, setOpen] = useState(false);
  const records = keys
    .map(([key, label]) => {
      try {
        const data = JSON.parse(localStorage.getItem(key) ?? "null");
        return { key, label, data };
      } catch {
        return { key, label, data: null };
      }
    })
    .filter((r) => r.data);
  const download = () => {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(records, null, 2)], {
        type: "application/json",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "hyperstrike-historical-portfolio.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <section className="activity-feed onchain-portfolio">
      <header className="ledger-heading">
        <div>
          <span className="desk-label">Local records</span>
          <h3>Trade archive</h3>
          <p>
            {records.length
              ? "Older skin and World Cup records are stored separately from your index positions."
              : "No historical trades are saved in this browser."}
          </p>
        </div>
      </header>
      {records.length > 0 && (
        <>
          <button className="secondary" onClick={() => setOpen(!open)}>
            {open ? "HIDE" : "VIEW"} HISTORICAL RECORDS
          </button>{" "}
          <button className="secondary" onClick={download}>
            EXPORT JSON
          </button>
          {open &&
            records.map((r) => (
              <details key={r.key}>
                <summary>
                  {r.label} · {Array.isArray(r.data) ? r.data.length : "saved"}{" "}
                  records
                </summary>
                <pre className="archive-records">
                  {JSON.stringify(r.data, null, 2)}
                </pre>
              </details>
            ))}
        </>
      )}
    </section>
  );
}
