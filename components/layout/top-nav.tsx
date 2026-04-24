"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Settings2 } from "lucide-react";

const routeMeta = [
  {
    match: (pathname: string) => pathname === "/",
    title: "Practice",
  },
  {
    match: (pathname: string) => pathname.startsWith("/history"),
    title: "History",
  },
  {
    match: (pathname: string) => pathname.startsWith("/review"),
    title: "Review",
  },
  {
    match: (pathname: string) => pathname.startsWith("/mistakes"),
    title: "Mistakes",
  },
  {
    match: (pathname: string) => pathname.startsWith("/progress"),
    title: "Progress",
  },
  {
    match: (pathname: string) => pathname.startsWith("/settings"),
    title: "Settings",
  },
  {
    match: (pathname: string) => pathname.startsWith("/debug"),
    title: "Debug",
  },
];

export function TopNav() {
  const pathname = usePathname();
  const meta = routeMeta.find((item) => item.match(pathname)) ?? routeMeta[0];

  return (
    <header className="sticky top-0 z-30 border-b border-rule bg-canvas/94 backdrop-blur">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-text-secondary lg:hidden">
            French Practice
          </p>
          <p className="mt-0.5 text-sm font-semibold text-foreground">{meta.title}</p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/settings"
            className="inline-flex items-center gap-2 rounded-xl border border-rule bg-surface px-3 py-2 text-sm font-medium text-foreground transition hover:border-accent/40 hover:text-accent"
          >
            <Settings2 className="h-4 w-4" />
            <span className="hidden sm:inline">Settings</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
