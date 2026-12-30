"use client";

import { useInbox } from "@/components/InboxProvider";

/** One short line about the connection to the Facebook Page. */
export default function PageStatus() {
  const { inbox, error } = useInbox();
  const facebook = inbox?.facebook;
  let state = "wait";
  let title = "Connecting…";
  let detail = "";
  if (error) {
    state = "bad";
    title = "Backend is off";
    detail = "Start it in Terminal";
  } else if (facebook && !facebook.configured) {
    title = "No Page connected";
    detail = "Use the demo post";
  } else if (facebook?.error) {
    state = "bad";
    title = facebook.page ?? "Facebook Page";
    detail = "Connection problem";
  } else if (facebook?.page) {
    state = "good";
    title = facebook.page;
    detail = !facebook.post
      ? "No post chosen"
      : facebook.last_check
      ? `Checked at ${new Date(facebook.last_check).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`
      : "Connected";
  }
  return (
    <div className={`page-status ${state}`} title={`${title}. ${detail}`}>
      <i aria-hidden="true" />
      <p className="side-text">
        <strong>{title}</strong>
        <span>{detail}</span>
      </p>
    </div>
  );
}
