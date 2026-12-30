"use client";

import Image from "next/image";
import { useSyncExternalStore } from "react";
import Icon from "@/components/Icon";
import Nav from "@/components/Nav";
import PageStatus from "@/components/PageStatus";

const KEY = "sidebar-closed";

function subscribe(update: () => void) {
  window.addEventListener("storage", update);
  return () => window.removeEventListener("storage", update);
}

function setClosed(closed: boolean) {
  localStorage.setItem(KEY, String(closed));
  // The browser only tells other tabs about a change, so tell this one too.
  window.dispatchEvent(new Event("storage"));
}

/** The side menu. It closes to a strip of icons, and the browser remembers the choice. */
export default function Sidebar() {
  const closed = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(KEY) === "true",
    () => false,
  );
  const action = closed ? "Open the menu" : "Close the menu";
  return (
    <header className={closed ? "closed" : undefined}>
      <div className="brand">
        <Image src="/logo.png" alt="" width={36} height={36} loading="eager" />
        <p className="side-text">Comment checker</p>
        <button
          type="button"
          aria-label={action}
          title={action}
          aria-expanded={!closed}
          onClick={() => setClosed(!closed)}
        >
          <Icon name="sidebar" />
        </button>
      </div>
      <Nav closed={closed} onOpen={() => setClosed(false)} />
      <PageStatus />
    </header>
  );
}
