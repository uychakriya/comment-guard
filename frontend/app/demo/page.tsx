"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type SubmitEvent } from "react";
import Avatar from "@/components/Avatar";
import Hero from "@/components/Hero";
import Icon from "@/components/Icon";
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

const PHOTOS = [
  { src: "/demo/blue-check-shirt.jpg", alt: "Light blue checked short-sleeve shirt" },
  { src: "/demo/yellow-gingham-top.jpg", alt: "Yellow gingham top with a round collar" },
  { src: "/demo/blue-stripe-blouse.jpg", alt: "Blue striped blouse with a wide lace-edged collar" },
  { src: "/demo/grey-check-top.jpg", alt: "Grey and white checked top with puff sleeves" },
  { src: "/demo/floral-blouse.jpg", alt: "Blue-grey floral blouse with a ruffled collar" },
  { src: "/demo/brown-plaid-shirt.jpg", alt: "Dark brown plaid short-sleeve shirt" },
];

/** Short times, the way Facebook writes them: 5m, 2h, 3d. */
function ago(iso: string) {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)}h`;
  return `${Math.floor(minutes / (24 * 60))}d`;
}

export default function DemoPost() {
  const { inbox, reload } = useInbox();
  const [caption, setCaption] = useState("");
  const [comments, setComments] = useState<PublicComment[]>([]);
  const [author, setAuthor] = useState("Dara");
  const [text, setText] = useState("");
  const [liked, setLiked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [last, setLast] = useState<ModeratedComment | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  // Runs again each time the inbox refreshes, so the admin's decisions show up here too.
  useEffect(() => {
    let current = true;
    getDemo().then(
      (data) => {
        if (!current) return;
        setCaption(data.caption);
        setComments(data.comments);
      },
      (err) => current && setError(errorText(err)),
    );
    return () => {
      current = false;
    };
  }, [inbox]);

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
            {caption}
          </p>
          <ul className="photos">
            {PHOTOS.map((photo) => (
              <li key={photo.src}>
                <Image src={photo.src} alt={photo.alt} fill sizes="(max-width: 700px) 33vw, 240px" />
              </li>
            ))}
          </ul>
          <div className="post-counts">
            {liked && (
              <p>
                <span className="like-dot">
                  <Icon name="like" />
                </span>
                You
              </p>
            )}
            <h2>
              {comments.length} public {comments.length === 1 ? "comment" : "comments"}
            </h2>
          </div>
          <div className="post-actions">
            <button type="button" aria-pressed={liked} onClick={() => setLiked(!liked)}>
              <Icon name="like" />
              Like
            </button>
            <button type="button" onClick={() => box.current?.focus()}>
              <Icon name="comment" />
              Comment
            </button>
          </div>
          {(comments.length > 0 || busy) && (
            <ul className="thread">
              {busy && (
                <li className="pending">
                  <Avatar name={author} />
                  <div>
                    <div className="bubble">
                      <strong>{author}</strong>
                      <p>{text}</p>
                    </div>
                    <span className="when">The AI is checking…</span>
                  </div>
                </li>
              )}
              {comments.map((c) => (
                <li key={c.id}>
                  <Avatar name={c.author} />
                  <div>
                    <div className="bubble">
                      <strong>{c.author}</strong>
                      <p>{c.text}</p>
                    </div>
                    {c.created_at && (
                      <time className="when" dateTime={c.created_at}>
                        {ago(c.created_at)}
                      </time>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <form className="composer" onSubmit={submit}>
            <Avatar name={author} />
            <div className="composer-box">
              <textarea
                ref={box}
                rows={1}
                maxLength={5000}
                aria-label="Your comment"
                placeholder={`Comment as ${author.trim() || "…"}`}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  // Enter sends, Shift+Enter starts a new line, as on Facebook.
                  if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
                  e.preventDefault();
                  if (text.trim() && author.trim()) e.currentTarget.form?.requestSubmit();
                }}
                disabled={busy}
              />
              <button
                aria-label="Post comment"
                title="Post comment"
                disabled={busy || !text.trim() || !author.trim()}
              >
                <Icon name="send" />
              </button>
            </div>
            {(last || error) && !busy && (
              <p className="composer-note">
                {error || (last?.hidden ? "The AI hid your comment." : "Your comment is public.")}
              </p>
            )}
          </form>
        </article>

        <div className="stack">
          <section className="panel tools" aria-label="Test tools">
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
          </section>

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
                      ? "Hidden from the public. "
                      : `Shown to everyone. Intent: ${last.intent ? label(last.intent).toLowerCase() : "not checked"}. `}
                    {last.hidden ? "You can review it in the " : "It is also in the "}
                    <Link href="/inbox/demo">demo inbox</Link>.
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
