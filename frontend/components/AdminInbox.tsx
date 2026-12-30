"use client";

import Link from "next/link";
import { useState } from "react";
import Avatar from "@/components/Avatar";
import Hero from "@/components/Hero";
import Icon, { type IconName } from "@/components/Icon";
import { useInbox } from "@/components/InboxProvider";
import PostScanner from "@/components/PostScanner";
import Verdict from "@/components/Verdict";
import { decide, errorText, label, type Inbox, type Source } from "@/lib/api";

type Item = Inbox["comments"][number];
type Tab = "review" | "reply" | "hidden" | "all";

const TABS: {
  value: Tab;
  name: string;
  icon: IconName;
  tone: string;
  test: (c: Item) => boolean;
  empty: string;
}[] = [
  {
    value: "review",
    name: "Needs review",
    icon: "toxic",
    tone: "toxic",
    test: (c) => c.group === "review",
    empty: "Nothing to review. Comments the AI flags as toxic or spam will appear here.",
  },
  {
    value: "reply",
    name: "Needs a reply",
    icon: "comment",
    tone: "intent",
    test: (c) => c.group === "reply",
    empty: "No open questions, orders or complaints.",
  },
  {
    value: "hidden",
    name: "Hidden",
    icon: "hidden",
    tone: "spam",
    test: (c) => !!c.hidden,
    empty: "No comments are hidden.",
  },
  {
    value: "all",
    name: "All comments",
    icon: "comments",
    tone: "plain",
    test: () => true,
    empty: "No comments yet.",
  },
];
const PAGES = {
  facebook: {
    title: "Facebook inbox",
    intro: "Comments on your real Facebook Page. You decide on what the AI flagged, and answer customers.",
  },
  demo: {
    title: "Demo inbox",
    intro: "Test comments from the demo post. Nothing here is on Facebook.",
  },
};

const when = (iso: string) =>
  new Date(iso).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });

function Notice({ status }: { status: Inbox["facebook"] }) {
  if (status.error) {
    return (
      <p className="notice bad" role="alert">
        <strong>Facebook connection problem.</strong> {status.error}
      </p>
    );
  }
  if (!status.configured) {
    return (
      <p className="notice">
        <strong>No Facebook Page connected.</strong> Follow docs/CONNECT_FACEBOOK.md in the project
        folder. Until then, use the <Link href="/demo">demo post</Link>.
      </p>
    );
  }
  return null;
}

function FirstComment({ source, facebook }: { source: Source; facebook: Inbox["facebook"] }) {
  return (
    <div className="empty">
      <Icon name="inbox" />
      <h2>Waiting for the first comment</h2>
      <p>
        {source === "demo"
          ? "Write a comment on the demo post. It appears here in a few seconds."
          : facebook.post
            ? "Comment on the chosen post from another account. It appears here in about 15 seconds."
            : facebook.configured
              ? "Paste the caption of a Facebook post above to scan its comments."
              : "Comments appear here after a Facebook Page is connected."}
      </p>
      {source === "demo" && (
        <Link className="secondary" href="/demo">
          Open the demo post
        </Link>
      )}
    </div>
  );
}

/** One inbox page. Facebook comments and demo comments never mix. */
export default function AdminInbox({ source }: { source: Source }) {
  const { inbox, error, reload } = useInbox();
  const [tab, setTab] = useState<Tab>("review");
  const [actionError, setActionError] = useState("");
  const [saving, setSaving] = useState<number | null>(null);

  async function save(id: number, hidden: boolean) {
    setSaving(id);
    setActionError("");
    try {
      await decide(id, hidden);
      await reload();
    } catch (err) {
      setActionError(errorText(err));
    } finally {
      setSaving(null);
    }
  }

  const comments = inbox?.comments.filter((c) => c.source === source) ?? [];
  const active = TABS.find((t) => t.value === tab) ?? TABS[0];
  const shown = comments.filter(active.test);

  const action = (c: Item, name: string, hidden: boolean, style = "secondary") => (
    <button
      type="button"
      className={style}
      disabled={saving !== null}
      onClick={() => save(c.id, hidden)}
    >
      {name}
    </button>
  );

  return (
    <>
      <Hero title={PAGES[source].title}>{PAGES[source].intro}</Hero>
      <div className="content">
        {error && (
          <p className="notice bad" role="alert">
            {error}
          </p>
        )}
        {!inbox && !error && <p className="hint">Loading comments…</p>}
        {source === "facebook" && inbox && !error && <Notice status={inbox.facebook} />}
        {source === "facebook" && inbox?.facebook.configured && (
          <PostScanner post={inbox.facebook.post} />
        )}

        {inbox && (
          <>
            <div className="tiles" role="group" aria-label="Show">
              {TABS.map((t) => {
                const count = comments.filter(t.test).length;
                return (
                  <button
                    key={t.value}
                    type="button"
                    className={t.tone}
                    aria-pressed={tab === t.value}
                    onClick={() => setTab(t.value)}
                  >
                    <Icon name={t.icon} />
                    <strong key={count}>{count}</strong>
                    <span>{t.name}</span>
                    {/* How big a part of all comments this is */}
                    <span className="share" aria-hidden="true">
                      <i style={{ width: `${(count / (comments.length || 1)) * 100}%` }} />
                    </span>
                  </button>
                );
              })}
            </div>

            {actionError && (
              <p className="notice bad" role="alert">
                {actionError}
              </p>
            )}

            <section className="panel flush" aria-label={active.name}>
              {comments.length === 0 ? (
                <FirstComment source={source} facebook={inbox.facebook} />
              ) : shown.length === 0 ? (
                <div className="empty">
                  <Icon name="ok" />
                  <p>{active.empty}</p>
                </div>
              ) : (
                <ul className="queue">
                  {shown.map((c) => (
                    <li key={c.id}>
                      <Avatar name={c.author} />
                      <div className="queue-main">
                        <p className="byline">
                          <strong>{c.author}</strong>
                          <time dateTime={c.created_at}>{when(c.created_at)}</time>
                        </p>
                        <p className="said">{c.text}</p>
                        <p className="pills">
                          <Verdict result={c} />
                          {c.intent && !c.is_spam && (
                            <span className="tag">{label(c.intent)}</span>
                          )}
                          <span className="tag">
                            {c.hidden ? "Hidden from the public" : "Visible to everyone"}
                          </span>
                        </p>
                        {c.error && <p className="error">Could not hide it. {c.error}</p>}
                      </div>
                      <div className="actions">
                        {c.group === "reply" ? (
                          action(c, "Mark as answered", false, "primary")
                        ) : (
                          <>
                            {!(c.hidden && c.reviewed) &&
                              action(
                                c,
                                c.hidden ? "Keep hidden" : "Hide",
                                true,
                                c.group === "review" ? "primary" : "secondary",
                              )}
                            {(!!c.hidden || c.group === "review") &&
                              action(c, c.hidden ? "Show it again" : "Leave visible", false)}
                          </>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </>
  );
}
