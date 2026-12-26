"use client";

import Link from "next/link";
import { useState } from "react";
import Avatar from "@/components/Avatar";
import Hero from "@/components/Hero";
import Icon, { type IconName } from "@/components/Icon";
import { useInbox } from "@/components/InboxProvider";
import Verdict from "@/components/Verdict";
import { decide, errorText, label, type Inbox } from "@/lib/api";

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
const SOURCES = { facebook: "Facebook Page", demo: "Demo post" };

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

function FirstComment({ page }: { page: string | null }) {
  return (
    <div className="empty">
      <Icon name="inbox" />
      <h2>Waiting for the first comment</h2>
      <p>
        {page
          ? `Comment on a ${page} post from your personal account. It appears here in about 15 seconds.`
          : "Comments appear here after the AI checks them."}
      </p>
      <Link className="secondary" href="/demo">
        Try the demo post
      </Link>
    </div>
  );
}

export default function AdminInbox() {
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

  const comments = inbox?.comments ?? [];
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
      <Hero title="Inbox">
        The AI checks every new comment. You decide on what it flagged, and answer customers.
      </Hero>
      <div className="content">
        {error && (
          <p className="notice bad" role="alert">
            {error}
          </p>
        )}
        {!inbox && !error && <p className="hint">Loading comments…</p>}
        {inbox && !error && <Notice status={inbox.facebook} />}

        {inbox && (
          <>
            <div className="tiles" role="group" aria-label="Show">
              {TABS.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  className={t.tone}
                  aria-pressed={tab === t.value}
                  onClick={() => setTab(t.value)}
                >
                  <Icon name={t.icon} />
                  <strong>{comments.filter(t.test).length}</strong>
                  <span>{t.name}</span>
                </button>
              ))}
            </div>

            {actionError && (
              <p className="notice bad" role="alert">
                {actionError}
              </p>
            )}

            <section className="panel flush" aria-label={active.name}>
              {comments.length === 0 ? (
                <FirstComment page={inbox.facebook.page} />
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
                          <span>{SOURCES[c.source]}</span>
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
