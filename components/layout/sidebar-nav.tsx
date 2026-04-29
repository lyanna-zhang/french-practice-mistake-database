"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  BookOpenText,
  Github,
  History as HistoryIcon,
  PenLine,
  RefreshCw,
  Settings2,
} from "lucide-react";

import { cn } from "@/lib/utils";

const links = [
  { href: "/", label: "Practice", icon: PenLine },
  { href: "/history", label: "History", icon: HistoryIcon },
  { href: "/review", label: "Review", icon: RefreshCw },
  { href: "/mistakes", label: "Mistakes", icon: BookOpenText },
  { href: "/progress", label: "Progress", icon: BarChart3 },
];

export function SidebarNav() {
  const pathname = usePathname();

  return (
    <>
      <div className="border-b border-rule pb-5">
        <h1 className="text-[1.25rem] font-semibold tracking-tight text-foreground">
          Fautes
        </h1>
        <p className="mt-1 text-[0.8rem] text-text-secondary leading-snug">
          AI practice. Mistakes catalogued.
        </p>
      </div>

      <nav className="mt-6 flex flex-1 flex-col gap-1">
        {links.map((link) => {
          const Icon = link.icon;
          const active =
            link.href === "/" ? pathname === "/" : pathname.startsWith(link.href.split("?")[0]);

          return (
            <Link
              key={link.href}
              href={link.href}
              className={cn(
                "flex items-center gap-3 rounded-xl border px-3 py-2.5 text-sm font-medium transition",
                active
                  ? "border-rule bg-surface text-foreground shadow-[0_1px_2px_rgba(20,24,33,0.05)]"
                  : "border-transparent text-text-secondary hover:border-rule/70 hover:bg-surface hover:text-foreground",
              )}
            >
              <Icon className={cn("h-4 w-4", active ? "text-accent" : "text-text-secondary")} />
              <span>{link.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-rule pt-5 space-y-1">
        <Link
          href="/settings"
          className="flex items-center gap-3 rounded-xl border border-transparent px-3 py-2.5 text-sm font-medium text-text-secondary transition hover:border-rule/70 hover:bg-surface hover:text-foreground"
        >
          <Settings2 className="h-4 w-4" />
          <span>Settings</span>
        </Link>

        <div className="flex items-center gap-1.5 px-3 py-2">
          <span className="text-[0.7rem] text-text-secondary">Built by Lyanna</span>
          <span className="text-rule">·</span>
          <a
            href="https://github.com/lyanna-zhang"
            target="_blank"
            rel="noopener noreferrer"
            className="text-text-secondary transition hover:text-foreground"
            aria-label="GitHub"
          >
            <Github className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </>
  );
}
