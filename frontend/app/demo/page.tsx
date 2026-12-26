"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type SubmitEvent } from "react";
import Avatar from "@/components/Avatar";
import Hero from "@/components/Hero";
import { useInbox } from "@/components/InboxProvider";
import Verdict from "@/components/Verdict";
import {
  errorText,
  getDemo,
  label,
  postDemo,
  type ModeratedComment,
  type PublicComment,
} from "@/lib/api";

const TRY = [
  { name: "A question", text: "how much is the white dress? do you have size M?" },
  { name: "Praise", text: "love this dress 😍" },
  { name: "Spam", text: "Check out my channel for free followers!!!" },
  { name: "An insult", text: "you are so stupid, nobody wants you here" },
];

export default function DemoPost() {
  const { reload } = useInbox();
  const [comments, setComments] = useState<PublicComment[]>([]);
  const [author, setAuthor] = useState("Dara");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [last, setLast] = useState<ModeratedComment | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    let current = true;
    getDemo().then(
      (data) => current && setComments(data.comments),
      (err) => current && setError(errorText(err)),
    );
    return () => {
      current = false;
    };
  }, []);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setLast(null);
    try {
      const saved = await postDemo(author.trim(), text.trim());
      setLast(saved);
      setText("");
      setComments((await getDemo()).comments);
      await reload();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Hero title="Demo post">
        Comment like a customer would. Toxic comments and spam never reach the public.
      </Hero>
      <div className="content split">
        <article className="panel flush post">
          <div className="post-head">
            <Avatar name="Daranikor" />
            <p>
              <strong>Daranikor Demo</strong>
              <span>Practice post, not on Facebook</span>
            </p>
          </div>
          <p className="post-text">
            New summer dresses just arrived! From $10, sizes S to XL. Comment to order. 👗
          </p>
          <div className="krama photo" aria-hidden="true">
            <svg viewBox="0 0 120 150">
              <path d="M42 6v20l-8 12 10 26L14 140q46 14 92 0L76 64l10-26-8-12V6h-6v18q-12 12-24 0V6z" />
              <path className="belt" d="M44 64h32l2.5 7h-37z" />
            </svg>
          </div>
          <h2>
            {comments.length} public {comments.length === 1 ? "comment" : "comments"}
          </h2>
          {comments.length > 0 && (
            <ul className="thread">
              {comments.map((c) => (
                <li key={c.id}>
                  <Avatar name={c.author} />
                  <div>
                    <strong>{c.author}</strong>
                    <p>{c.text}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </article>

        <div className="stack">
          <form className="panel" onSubmit={submit}>
            <div className="field">
              <label htmlFor="text">Your comment</label>
              <textarea
                id="text"
                ref={box}
                rows={3}
                maxLength={5000}
                value={text}
                onChange={(e) => setText(e.target.value)}
                disabled={busy}
              />
            </div>
            <div className="examples">
              <h3>Fill in an example</h3>
              <ul>
                {TRY.map((t) => (
                  <li key={t.name}>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setText(t.text);
                        box.current?.focus();
                      }}
                    >
                      {t.name}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            <div className="field">
              <label htmlFor="author">Name shown</label>
              <input
                id="author"
                maxLength={60}
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                disabled={busy}
              />
            </div>
            <button className="primary" disabled={busy || !text.trim() || !author.trim()}>
              {busy ? "Checking…" : "Post comment"}
            </button>
          </form>

          <section className="panel" aria-live="polite">
            <h2>What the AI did</h2>
            {busy && <p className="hint">The first comment can take a minute while the AI loads.</p>}
            {error && <p className="error">{error}</p>}
            {!busy && !error && !last && (
              <p className="hint">Post a comment to see if it is shown or hidden, and why.</p>
            )}
            {last && (
              <>
                <blockquote>{last.text}</blockquote>
                <div
                  className={`outcome ${last.is_toxic ? "toxic" : last.is_spam ? "spam" : "ok"}`}
                >
                  <p>
                    <Verdict result={last} />
                  </p>
                  <p>
                    {last.hidden
                      ? "Hidden from the public. You can review it in the "
                      : `Shown to everyone. Intent: ${last.intent ? label(last.intent).toLowerCase() : "not checked"}. It is also in the `}
                    <Link href="/inbox">inbox</Link>.
                  </p>
                </div>
              </>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
