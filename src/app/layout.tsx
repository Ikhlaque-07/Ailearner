import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Teach, Don't Tell — AI Learning Companion",
  description:
    "A Socratic AI tutor for the Binary Search concept card: it evaluates your attempt, finds the gap in your reasoning, and guides you with progressive hints instead of giving answers.",
};

export const viewport: Viewport = {
  themeColor: "#05070a",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen text-slate-200 antialiased">{children}</body>
    </html>
  );
}
