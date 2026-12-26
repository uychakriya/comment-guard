import type { Metadata } from "next";
import { Kantumruy_Pro } from "next/font/google";
import InboxProvider from "@/components/InboxProvider";
import Nav from "@/components/Nav";
import PageStatus from "@/components/PageStatus";
import "./globals.css";

// One typeface that covers both Khmer and Latin letters.
const kantumruy = Kantumruy_Pro({ subsets: ["khmer", "latin"], variable: "--font-main" });

export const metadata: Metadata = {
  title: "Comment checker",
  description: "Check Facebook comments for toxic language, spam and intent.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={kantumruy.variable}>
      <body>
        <InboxProvider>
          <header>
            <p className="brand">
              <span className="krama" aria-hidden="true" />
              Comment checker
            </p>
            <Nav />
            <PageStatus />
          </header>
          <main>{children}</main>
        </InboxProvider>
      </body>
    </html>
  );
}
