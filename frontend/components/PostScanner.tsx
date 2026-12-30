"use client";

import { useState, type SubmitEvent } from "react";
import { useInbox } from "@/components/InboxProvider";
import { choosePost, errorText, stopScanning, type ChosenPost } from "@/lib/api";

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

/** The admin pastes a caption, and only that Facebook post is scanned. */
export default function PostScanner({ post }: { post: ChosenPost | null }) {
  const { reload } = useInbox();
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(task: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await task();
      setCaption("");
      await reload();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    run(() => choosePost(caption.trim()));
  }

  return (
    <section className="panel" aria-label="Facebook post to scan">
      {post ? (
        <div className="scanning">
          <div aria-live="polite">
            <h2>Scanning this post</h2>
            <p className="said">{post.caption}</p>
            <p className="hint">
              {post.found === null || !post.scanned_at
                ? "Reading the comments…"
                : `${post.found} ${post.found === 1 ? "comment" : "comments"} found. Last scan at ${time(post.scanned_at)}. New comments are checked every 15 seconds.`}
            </p>
          </div>
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={() => run(stopScanning)}
          >
            Stop scanning
          </button>
        </div>
      ) : (
        <form onSubmit={submit}>
          <div className="field">
            <label htmlFor="caption">Caption of the Facebook post to scan</label>
            <textarea
              id="caption"
              rows={3}
              placeholder="Copy the caption from your Page and paste it here"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              disabled={busy}
              aria-describedby="caption-help"
            />
            <p id="caption-help" className="hint">
              Only this post is scanned. Toxic comments and spam on it can be hidden on Facebook.
            </p>
          </div>
          <button className="primary" disabled={busy || !caption.trim()}>
            {busy ? "Finding the post…" : "Scan this post"}
          </button>
        </form>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
