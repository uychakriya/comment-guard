"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { errorText, getInbox, type Inbox } from "@/lib/api";

const REFRESH_MS = 4000;

type Value = { inbox: Inbox | null; error: string; reload: () => Promise<void> };
const InboxContext = createContext<Value>({ inbox: null, error: "", reload: async () => {} });

export const useInbox = () => useContext(InboxContext);

/** Loads the inbox once for the whole app, so the menu and the inbox page always agree. */
export default function InboxProvider({ children }: { children: React.ReactNode }) {
  const [inbox, setInbox] = useState<Inbox | null>(null);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    try {
      setInbox(await getInbox());
      setError("");
    } catch (err) {
      setError(errorText(err));
    }
  }, []);

  useEffect(() => {
    let current = true;
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      await reload();
      if (current) timer = setTimeout(refresh, REFRESH_MS);
    }
    refresh();
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [reload]);

  return <InboxContext value={{ inbox, error, reload }}>{children}</InboxContext>;
}
