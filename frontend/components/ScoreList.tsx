import { label, type Scores } from "@/lib/api";

type Props = {
  title: string;
  scores: Scores;
  cutoffs?: Scores;
  format?: (score: number) => string;
};

const percent = (n: number) => `${Math.round(n * 100)}%`;

/** Score bars. With cut-offs, a line on each bar marks where a comment gets flagged. */
export default function ScoreList({ title, scores, cutoffs, format = percent }: Props) {
  const rows = Object.entries(scores);
  if (!cutoffs) rows.sort((a, b) => b[1] - a[1]);
  return (
    <section className="scores">
      <h3>{title}</h3>
      <ul>
        {rows.map(([name, score]) => {
          const cutoff = cutoffs?.[name];
          const over = cutoff !== undefined && score >= cutoff;
          return (
            <li key={name} className={over ? "over" : undefined}>
              <span>{label(name)}</span>
              <span className="bar" aria-hidden="true">
                <span className="fill" style={{ width: percent(score) }} />
                {cutoff !== undefined && (
                  <span className="cutoff" style={{ left: percent(cutoff) }} />
                )}
              </span>
              <span className="value">
                {format(score)}
                {over && <span className="sr-only">, over the cut-off</span>}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
