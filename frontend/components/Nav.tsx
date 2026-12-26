"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Icon, { type IconName } from "@/components/Icon";
import { useInbox } from "@/components/InboxProvider";

const PAGES: { href: string; name: string; icon: IconName }[] = [
  { href: "/inbox", name: "Inbox", icon: "inbox" },
  { href: "/demo", name: "Demo post", icon: "post" },
  { href: "/", name: "Check one", icon: "comment" },
  { href: "/many", name: "Check many", icon: "comments" },
  { href: "/results", name: "Results", icon: "chart" },
];

export default function Nav() {
  const path = usePathname();
  const { inbox } = useInbox();
  const waiting = inbox?.comments.filter((c) => c.group === "review").length ?? 0;
  return (
    <nav aria-label="Main">
      {PAGES.map((page) => (
        <Link
          key={page.href}
          href={page.href}
          aria-current={path === page.href ? "page" : undefined}
        >
          <Icon name={page.icon} />
          {page.name}
          {page.href === "/inbox" && waiting > 0 && (
            <span className="badge">
              {waiting}
              <span className="sr-only"> to review</span>
            </span>
          )}
        </Link>
      ))}
    </nav>
  );
}
