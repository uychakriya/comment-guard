"use client";

import { useEffect, useState } from "react";
import Hero from "@/components/Hero";
import Icon from "@/components/Icon";
import ScoreList from "@/components/ScoreList";
import { errorText, getMetrics, label, type Metric, type Metrics } from "@/lib/api";

const two = (n: number) => n.toFixed(2);

type HeadlineProps = {
  name: string;
  tone: "toxic" | "spam" | "intent";
  score: number;
  children: React.ReactNode;
};

/** One main score, with a ring that is full at 1.00. */
function Headline({ name, tone, score, children }: HeadlineProps) {
  return (
    <div className={`panel ${tone}`}>
      <div>
        <h2>{name}</h2>
        <strong>{two(score)}</strong>
      </div>
      <div className="ring" aria-hidden="true">
        <svg viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="43" />
          <circle cx="50" cy="50" r="43" pathLength={100} strokeDasharray={`${score * 100} 100`} />
        </svg>
        <Icon name={tone} />
      </div>
      <p>{children}</p>
    </div>
  );
}

function MetricTable({ first, rows }: { first: string; rows: [string, Metric][] }) {
  return (
    <div className="table-wrap">
      <table className="numbers">
        <thead>
          <tr>
            <th scope="col">{first}</th>
            <th scope="col">Precision</th>
            <th scope="col">Recall</th>
            <th scope="col">F1</th>
            <th scope="col">ROC AUC</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, m]) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td>{two(m.precision)}</td>
              <td>{two(m.recall)}</td>
              <td>
                <span className="f1">
                  <span className="bar" aria-hidden="true">
                    <span className="fill" style={{ width: `${m.f1 * 100}%` }} />
                  </span>
                  {two(m.f1)}
                </span>
              </td>
              <td>{m.roc_auc.toFixed(3)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function ModelResults() {
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    getMetrics().then(setMetrics, (err) => setError(errorText(err)));
  }, []);

  const toxic = Object.entries(metrics?.trained.toxic ?? {}).filter(
    (row): row is [string, Metric] => typeof row[1] === "object",
  );

  const youtube = metrics?.trained.spam.youtube_comments_test;
  const intent = metrics?.zero_shot.intent_zero_shot;
  const mainToxic = toxic.find(([name]) => name === "toxic")?.[1];

  return (
    <>
      <Hero title="Model results">
        How well the AI did on test comments the trained models never saw.
      </Hero>
      <div className="content">
        {error && (
          <p className="panel error" role="alert">
            {error}
          </p>
        )}
        {!metrics && !error && <p className="panel hint">Loading results…</p>}
        {metrics && youtube && intent && mainToxic && (
          <>
            <section className="headline" aria-label="Main scores">
              <Headline name="Toxic" tone="toxic" score={mainToxic.f1}>
                F1 on {mainToxic.test_size.toLocaleString("en-US")} Wikipedia comments
              </Headline>
              <Headline name="Spam" tone="spam" score={youtube.f1}>
                F1 on {youtube.test_size} YouTube comments
              </Headline>
              <Headline name="Intent" tone="intent" score={intent.accuracy}>
                Accuracy on {intent.n} hand-labeled comments
              </Headline>
            </section>

            <section className="panel">
              <h2>Toxic, by type</h2>
              <MetricTable first="Type" rows={toxic.map(([name, m]) => [label(name), m])} />
            </section>

            <section className="panel">
              <h2>Spam, by test set</h2>
              <MetricTable
                first="Test set"
                rows={[
                  ["YouTube comments", youtube],
                  ["SMS messages", metrics.trained.spam.sms_test],
                ]}
              />
            </section>

            <div className="split even">
              <section className="panel">
                <h2>Does training help?</h2>
                <p className="hint">
                  F1 on the same 300 test comments per task. Zero-shot means the model got no
                  training for the task.
                </p>
                {(
                  [
                    ["Toxic", metrics.zero_shot.toxic_balanced_sample],
                    ["Spam", metrics.zero_shot.spam_youtube_sample],
                  ] as const
                ).map(([name, m]) => (
                  <ScoreList
                    key={name}
                    title={name}
                    scores={{ trained: m.trained.f1, "zero-shot": m.zero_shot.f1 }}
                    format={two}
                  />
                ))}
              </section>
              <section className="panel">
                <h2>How to read the scores</h2>
                <dl>
                  <dt>Precision</dt>
                  <dd>Of the comments it flagged, how many were right</dd>
                  <dt>Recall</dt>
                  <dd>Of the bad comments, how many it caught</dd>
                  <dt>F1</dt>
                  <dd>Precision and recall combined, from 0 to 1</dd>
                  <dt>ROC AUC</dt>
                  <dd>How well it ranks bad comments above good ones</dd>
                </dl>
                <p className="hint">
                  The intent score (macro F1 {two(intent.macro_f1)}) is slightly optimistic, because
                  the label wording was chosen on the same {intent.n} comments.
                </p>
              </section>
            </div>
          </>
        )}
      </div>
    </>
  );
}
