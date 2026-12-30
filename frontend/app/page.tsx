"use client";

import { useRef, useState, type SubmitEvent } from "react";
import Hero from "@/components/Hero";
import Icon from "@/components/Icon";
import ModelPicker from "@/components/ModelPicker";
import ScoreList from "@/components/ScoreList";
import Verdict from "@/components/Verdict";
import { analyze, errorText, hasKhmer, label, type Analysis, type ModelName } from "@/lib/api";

const EXAMPLES = [
  "My order #402 arrived broken, I need a refund.",
  "Check out my channel for free followers!!! 🔥🔥",
  "you are so stupid, nobody wants you here",
  "love this song, the singer did so well 😍",
  "ឯងជាមនុស្សល្ងង់ មិនគួរនៅទីនេះទេ។",
];
const MAX_RECENT = 6;

type Check = { id: number; analysis: Analysis };

/** Says in one or two sentences why the comment got its verdict. */
function explain({ cutoffs, results: [result] }: Analysis) {
  const reasons: string[] = [];
  const types = Object.keys(result.toxic).filter((k) => result.toxic[k] >= cutoffs.toxic[k]);
  if (types.length > 0) {
    reasons.push(`Passed the cut-off for ${types.map((t) => label(t).toLowerCase()).join(", ")}.`);
  } else if (result.is_accusation) {
    reasons.push("A fixed rule flags short comments that only call the shop a scam or a fake.");
  } else if (result.is_toxic) {
    reasons.push("The multilingual check reads it as toxic.");
  }
  if (result.spam >= cutoffs.spam) {
    reasons.push(`The spam score is ${Math.round(result.spam * 100)}%.`);
  } else if (result.is_spam) {
    reasons.push("The multilingual check reads it as spam.");
  }
  return reasons.join(" ") || "Nothing passed the cut-off for toxic or spam.";
}

export default function OneComment() {
  const [text, setText] = useState("");
  const [model, setModel] = useState<ModelName>("english");
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const [recent, setRecent] = useState<Check[]>([]);
  const [shownId, setShownId] = useState<number | null>(null);
  const nextId = useRef(1);
  const resultRef = useRef<HTMLElement>(null);

  const busy = pending !== "";
  const shown = recent.find((check) => check.id === shownId);
  const analysis = shown?.analysis;
  const result = analysis?.results[0];

  function showResultPanel() {
    // On small screens the result sits below the form, so bring it into view.
    if (window.matchMedia("(max-width: 60rem)").matches) {
      resultRef.current?.scrollIntoView({ block: "start" });
    }
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const comment = text.trim();
    setPending(comment);
    setError("");
    setShownId(null);
    showResultPanel();
    try {
      const check = { id: nextId.current++, analysis: await analyze([comment], model) };
      setRecent((all) => [check, ...all].slice(0, MAX_RECENT));
      setShownId(check.id);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setPending("");
    }
  }

  function pickExample(example: string) {
    setText(example);
    setModel(hasKhmer(example) ? "multilingual" : "english");
  }

  return (
    <>
      <Hero title="Check a comment">
        Find out if it is toxic or spam, and what the person wants.
      </Hero>
      <div className="content">
        <div className="split">
          <div className="panel">
            <form onSubmit={submit}>
              <label htmlFor="comment">Facebook comment</label>
              <textarea
                id="comment"
                rows={4}
                maxLength={5000}
                placeholder="Paste or type a comment"
                value={text}
                onChange={(e) => setText(e.target.value)}
                disabled={busy}
              />
              <ModelPicker
                value={model}
                onChange={setModel}
                khmerText={hasKhmer(text)}
                disabled={busy}
              />
              <button className="primary" disabled={busy || !text.trim()}>
                {busy ? "Analyzing…" : "Analyze"}
              </button>
            </form>
            <section className="examples">
              <h3>Or try an example</h3>
              <ul>
                {EXAMPLES.map((example) => (
                  <li key={example}>
                    <button type="button" onClick={() => pickExample(example)} disabled={busy}>
                      {example}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <section className="panel result" aria-live="polite" ref={resultRef}>
            <h2>Result</h2>
            {busy && (
              <>
                <blockquote>{pending}</blockquote>
                <p className="typing">
                  <span aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                  Reading the comment
                </p>
                <p className="hint">The first comment can take a minute while the AI loads.</p>
              </>
            )}
            {error && <p className="error">{error}</p>}
            {!busy && !error && !result && (
              <>
                <p>Your comment gets three checks:</p>
                <ul className="checks">
                  <li className="toxic">
                    <Icon name="toxic" />
                    <div>
                      <h3>Toxic</h3>
                      <p>Insults, threats, obscene words and hate</p>
                    </div>
                  </li>
                  <li className="spam">
                    <Icon name="spam" />
                    <div>
                      <h3>Spam</h3>
                      <p>Scam links, fake prizes and channel promotion</p>
                    </div>
                  </li>
                  <li className="intent">
                    <Icon name="intent" />
                    <div>
                      <h3>Intent</h3>
                      <p>A question, a complaint, praise, an order problem and more</p>
                    </div>
                  </li>
                </ul>
              </>
            )}
            {result && analysis && (
              <>
                <blockquote>{result.text}</blockquote>
                <div
                  className={`outcome ${result.is_toxic ? "toxic" : result.is_spam ? "spam" : "ok"}`}
                >
                  <p>
                    <Verdict result={result} />
                  </p>
                  <p>{explain(analysis)}</p>
                </div>
                {result.top_intent && result.intent && (
                  <div className="outcome intent">
                    <p>
                      <span className="verdict">
                        <Icon name="intent" />
                        {label(result.top_intent)}
                      </span>
                    </p>
                    <p>
                      The most likely intent, at{" "}
                      {Math.round(result.intent[result.top_intent] * 100)}%.
                    </p>
                  </div>
                )}
              </>
            )}
          </section>
        </div>

        {result && analysis && (
          <section className="panel">
            <h2>All scores</h2>
            <p className="hint">
              A comment is flagged when a toxic or spam bar passes its line.
              {result.has_khmer &&
                " Those two read English only, so for Khmer the verdict also uses the overall type."}
            </p>
            <div className="score-grid">
              <ScoreList title="Toxic" scores={result.toxic} cutoffs={analysis.cutoffs.toxic} />
              {result.intent && <ScoreList title="Intent" scores={result.intent} />}
              <div>
                <ScoreList
                  title="Spam"
                  scores={{ spam: result.spam }}
                  cutoffs={{ spam: analysis.cutoffs.spam }}
                />
                {result.general && <ScoreList title="Overall type" scores={result.general} />}
              </div>
            </div>
          </section>
        )}

        {recent.length > 1 && (
          <section className="panel">
            <h2>Recent checks</h2>
            <ul className="recent">
              {recent.map((check) => (
                <li key={check.id}>
                  <button
                    type="button"
                    aria-pressed={check.id === shownId}
                    onClick={() => {
                      setError("");
                      setShownId(check.id);
                      resultRef.current?.scrollIntoView({ block: "center" });
                    }}
                    disabled={busy}
                  >
                    <span className="recent-text">{check.analysis.results[0].text}</span>
                    <span className="pills">
                      <Verdict result={check.analysis.results[0]} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
