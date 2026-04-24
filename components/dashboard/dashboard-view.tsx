"use client";

import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowRight, BarChart3, BookOpenText, RefreshCw } from "lucide-react";

import { RecentSessions } from "@/components/dashboard/recent-sessions";
import { PageHeader } from "@/components/shared/page-header";
import { storageService } from "@/services/storage/storage-service";

const shortcuts = [
  {
    href: "/practice?mode=writing",
    title: "Writing Practice",
    description: "Paste or draft French text, split it by sentence, then review structured corrections.",
  },
  {
    href: "/practice?mode=speaking",
    title: "Speaking Practice",
    description: "Record in the browser, transcribe through the app proxy, then review sentence-level feedback.",
  },
];

const placeholders = [
  { href: "/review", title: "Review", icon: RefreshCw },
  { href: "/mistakes", title: "Mistakes", icon: BookOpenText },
  { href: "/progress", title: "Progress", icon: BarChart3 },
];

export function DashboardView() {
  const sessions = useLiveQuery(() => storageService.getRecentSessions(6), []);

  return (
    <div className="space-y-10">
      <PageHeader
        eyebrow="Dashboard"
        title="Choose the next rep."
        description="The app stays quiet by default: start writing, start speaking, or reopen a recent session."
      />

      <section className="content-rule pt-6">
        <p className="text-xs uppercase tracking-[0.28em] text-muted">Start</p>
        <div className="mt-4 divide-y divide-border border-y border-border">
          {shortcuts.map((shortcut) => (
            <Link
              key={shortcut.href}
              href={shortcut.href}
              className="flex items-start justify-between gap-4 py-4 transition hover:text-accent"
            >
              <div>
                <h2 className="text-lg font-semibold">{shortcut.title}</h2>
                <p className="mt-1 text-sm leading-6 text-muted">{shortcut.description}</p>
              </div>
              <ArrowRight className="mt-1 h-4 w-4 shrink-0" />
            </Link>
          ))}
        </div>
      </section>

      <RecentSessions sessions={sessions} />

      <section className="content-rule pt-6">
        <p className="text-xs uppercase tracking-[0.28em] text-muted">More</p>
        <div className="mt-4 divide-y divide-border border-y border-border">
          {placeholders.map((item) => {
            const Icon = item.icon;

            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center justify-between gap-4 py-4 transition hover:text-accent"
              >
                <div className="flex items-center gap-3">
                  <Icon className="h-4 w-4 text-muted" />
                  <span className="font-medium">{item.title}</span>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-muted" />
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
