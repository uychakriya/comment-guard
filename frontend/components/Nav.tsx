"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import Icon, { type IconName } from "@/components/Icon";
import { useInbox } from "@/components/InboxProvider";
import type { Source } from "@/lib/api";

const INBOXES: { source: Source; href: string; name: string }[] = [
  { source: "facebook", href: "/inbox/facebook", name: "Facebook inbox" },
  { source: "demo", href: "/inbox/demo", name: "Demo inbox" },
];
const PAGES: { href: string; name: string; icon: IconName }[] = [
  { href: "/demo", name: "Demo post", icon: "post" },
  { href: "/", name: "Check one", icon: "comment" },
  { href: "/many", name: "Check many", icon: "comments" },
  { href: "/results", name: "Results", icon: "chart" },
];

function Badge({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <span key={count} className="badge">
      {count}
      <span className="sr-only"> to review</span>
    </span>
  );
}

type Props = { closed: boolean; onOpen: () => void };

/** With the side menu closed only the icons show, so each one gets its name as a tooltip. */
export default function Nav({ closed, onOpen }: Props) {
  const path = usePathname();
  const { inbox } = useInbox();
  const inInbox = path.startsWith("/inbox");
  // Until the first click, the two inboxes only show while one of them is open.
  const [clicked, setClicked] = useState<boolean | null>(null);
  const open = !closed && (clicked ?? inInbox);
  const waiting = (source: Source) =>
    inbox?.comments.filter((c) => c.source === source && c.group === "review").length ?? 0;
  return (
    <nav aria-label="Main">
      <div className={open ? "nav-group open" : "nav-group"}>
        <button
          type="button"
          className={inInbox && !open ? "current" : undefined}
          aria-expanded={open}
          title={closed ? "Inbox" : undefined}
          onClick={() => {
            if (closed) onOpen();
            setClicked(!open);
          }}
        >
          <Icon name="inbox" />
          <span className="side-text">Inbox</span>
          {!open && <Badge count={waiting("facebook") + waiting("demo")} />}
          <Icon name="chevron" />
        </button>
        {INBOXES.map(({ source, href, name }) => (
          <Link key={source} href={href} aria-current={path === href ? "page" : undefined}>
            <Icon name="inbox" />
            {name}
            <Badge count={waiting(source)} />
          </Link>
        ))}
      </div>
      {PAGES.map((page) => (
        <Link
          key={page.href}
          href={page.href}
          aria-current={path === page.href ? "page" : undefined}
          title={closed ? page.name : undefined}
        >
          <Icon name={page.icon} />
          <span className="side-text">{page.name}</span>
        </Link>
      ))}
    </nav>
  );
}
