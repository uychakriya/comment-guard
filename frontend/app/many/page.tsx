"use client";

import { useState, type ChangeEvent, type SubmitEvent } from "react";
import Hero from "@/components/Hero";
import ModelPicker from "@/components/ModelPicker";
import ScoreList from "@/components/ScoreList";
import Verdict from "@/components/Verdict";
import {
  analyze,
  errorText,
  hasKhmer,
  label,
  readCsv,
  type ModelName,
  type Result,
} from "@/lib/api";

const BATCH = 8; // small batches, so the page can show progress
const MAX_COMMENTS = 500;
const SAMPLE = [
  "how much is this? does it ship to Cambodia?",
  "Check out my channel for free followers!!! 🔥🔥",
  "you are so stupid, nobody wants you here",
  "love this song, the singer did so well 😍",
  "My order #402 arrived broken, I need a refund.",
  "Win a free iPhone 17 now! Click link to claim.",
];

const FILTERS = {
  all: { name: "All", test: () => true },
  toxic: { name: "Toxic", test: (r: Result) => r.is_toxic && !r.is_accusation },
  scam: { name: "Scam", test: (r: Result) => r.is_accusation },
  spam: { name: "Spam", test: (r: Result) => r.is_spam },
  ok: { name: "Safe", test: (r: Result) => !r.is_toxic && !r.is_spam },
};
type Filter = keyof typeof FILTERS;

function csvCell(value: string | number) {
  let text = String(value);
  // Stops Excel from running a comment that starts like a formula.
  if (typeof value === "string" && /^[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

function download(results: Result[]) {
  const rows = [
    ["comment", "toxic", "toxic score", "scam", "spam", "spam score", "intent"],
    ...results.map((r) => [
      r.text,
      FILTERS.toxic.test(r) ? "yes" : "no",
      Number(Math.max(...Object.values(r.toxic)).toFixed(3)),
      r.is_accusation ? "yes" : "no",
      r.is_spam ? "yes" : "no",
      Number(r.spam.toFixed(3)),
      r.top_intent ?? "",
    ]),
  ];
  // The first character tells Excel the file is UTF-8, so Khmer shows correctly.
  const csv = "\ufeff" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "comments_scored.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function ManyComments() {
  const [text, setText] = useState("");
  const [model, setModel] = useState<ModelName>("english");
  const [withIntent, setWithIntent] = useState(true);
  const [busy, setBusy] = useState(false);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [filter, setFilter] = useState<Filter>("all");

  const comments = text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const tooMany = comments.length > MAX_COMMENTS;

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    setError("");
    try {
      const found = (await readCsv(file)).comments;
      if (found.length === 0) setError("This file has no comments in it.");
      else setText(found.join("\n"));
    } catch (err) {
      setError(errorText(err));
    } finally {
      input.value = "";
    }
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setResults([]);
    setFilter("all");
    setTotal(comments.length);
    try {
      for (let i = 0; i < comments.length; i += BATCH) {
        const { results: batch } = await analyze(comments.slice(i, i + BATCH), model, withIntent);
        setResults((done) => [...done, ...batch]);
      }
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  const count = (name: Filter) => results.filter(FILTERS[name].test).length;
  const toxic = count("toxic");
  const scam = count("scam");
  const spam = count("spam");
  const ok = count("ok");
  const both = toxic + scam + spam + ok - results.length;
  const visible = results.filter(FILTERS[filter].test);

  const intents: Record<string, number> = {};
  // Spam is left out: its intent says nothing about real people.
  const real = results.filter((r) => !r.is_spam);
  for (const { top_intent } of real) {
    if (top_intent) intents[top_intent] = (intents[top_intent] ?? 0) + 1 / real.length;
  }

  return (
    <>
      <Hero title="Check many comments">
        Paste a comment section or upload a file to check it all at once.
      </Hero>
      <div className="content">
        <div className="split">
          <form className="panel" onSubmit={submit}>
            <label htmlFor="comments">Comments, one per line</label>
            <textarea
              id="comments"
              rows={7}
              value={text}
              onChange={(e) => setText(e.target.value)}
              disabled={busy}
            />
            <div className="upload">
              <label className="secondary">
                <input
                  id="csv"
                  className="sr-only"
                  type="file"
                  accept=".csv"
                  onChange={upload}
                  disabled={busy}
                  aria-describedby="csv-help"
                />
                Upload CSV
              </label>
              <button
                type="button"
                className="secondary"
                onClick={() => setText(SAMPLE.join("\n"))}
                disabled={busy}
              >
                Use sample comments
              </button>
              <span id="csv-help" className="hint">
                The CSV needs a “text” or “comment” column.
              </span>
            </div>
            <ModelPicker
              value={model}
              onChange={setModel}
              khmerText={hasKhmer(text)}
              disabled={busy}
            />
            <label className="check">
              <input
                type="checkbox"
                checked={withIntent}
                onChange={(e) => setWithIntent(e.target.checked)}
                disabled={busy}
              />
              Detect intent (slower, and needed to check Khmer comments)
            </label>
            {tooMany && (
              <p className="error">
                Analyze up to {MAX_COMMENTS} comments at a time. You have {comments.length}.
              </p>
            )}
            <button className="primary" disabled={busy || comments.length === 0 || tooMany}>
              {busy
                ? "Analyzing…"
                : comments.length > 1
                  ? `Analyze ${comments.length} comments`
                  : "Analyze"}
            </button>
          </form>

          <section className="panel result">
            <h2>Summary</h2>
            <div aria-live="polite">
              {busy && (
                <>
                  <progress value={results.length} max={total} aria-label="Comments checked" />
                  <p className="hint">
                    {results.length} of {total} checked.
                    {results.length === 0 &&
                      " The first ones can take a minute while the AI loads."}
                  </p>
                </>
              )}
              {error && <p className="error">{error}</p>}
              {!busy && !error && results.length === 0 && (
                <p className="hint">
                  Add some comments and analyze them. You will see how many are toxic, scam or spam, and
                  what people are asking for.
                </p>
              )}
            </div>
            {results.length > 0 && (
              <>
                <div className="mix" aria-hidden="true">
                  <span className="toxic" style={{ flexGrow: toxic + scam }} />
                  <span className="spam" style={{ flexGrow: spam - both }} />
                  <span className="ok" style={{ flexGrow: ok }} />
                </div>
                <ul className="totals">
                  <li className="toxic">
                    <strong>{toxic}</strong> Toxic
                  </li>
                  <li className="toxic">
                    <strong>{scam}</strong> Scam
                  </li>
                  <li className="spam">
                    <strong>{spam}</strong> Spam
                  </li>
                  <li className="ok">
                    <strong>{ok}</strong> Safe
                  </li>
                </ul>
                {both > 0 && <p className="hint">{both} counted twice, because they are also spam.</p>}
                {Object.keys(intents).length > 0 && (
                  <ScoreList title="What people want (without spam)" scores={intents} />
                )}
              </>
            )}
          </section>
        </div>

        {results.length > 0 && (
          <section className="panel">
            <div className="table-tools">
              <div className="segments" role="group" aria-label="Show">
                {(Object.keys(FILTERS) as Filter[]).map((name) => (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={filter === name}
                    onClick={() => setFilter(name)}
                  >
                    {FILTERS[name].name} ({count(name)})
                  </button>
                ))}
              </div>
              {!busy && (
                <button type="button" className="secondary" onClick={() => download(results)}>
                  Download CSV
                </button>
              )}
            </div>
            {visible.length === 0 ? (
              <p className="hint">No comments in this group.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Comment</th>
                      <th scope="col">Verdict</th>
                      <th scope="col">Intent</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((result, i) => (
                      <tr key={i}>
                        <td className="comment-cell">{result.text}</td>
                        <td className="pills">
                          <Verdict result={result} />
                        </td>
                        <td>{result.top_intent ? label(result.top_intent) : "Not checked"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </div>
    </>
  );
}
