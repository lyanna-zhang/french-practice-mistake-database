"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  BookOpenText,
  History as HistoryIcon,
  PenLine,
  RefreshCw,
} from "lucide-react";

import { cn } from "@/lib/utils";

const links = [
  { href: "/", label: "Practice", icon: PenLine },
  { href: "/history", label: "History", icon: HistoryIcon },
  { href: "/review", label: "Review", icon: RefreshCw },
  { href: "/mistakes", label: "Mistakes", icon: BookOpenText },
  { href: "/progress", label: "Progress", icon: BarChart3 },
];

export function MobileNav() {
  const pathname = usePathname();

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-rule bg-canvas/96 backdrop-blur lg:hidden">
      <div className="mx-auto grid max-w-md grid-cols-5 gap-1 px-3 py-2.5">
        {links.map((link) => {
          const Icon = link.icon;
          const active =
            link.href === "/" ? pathname === "/" : pathname.startsWith(link.href.split("?")[0]);

          return (
            <Link
              key={link.href}
              href={link.href}
              className={cn(
                "flex flex-col items-center gap-1 rounded-xl border px-2 py-2 text-[11px] font-medium transition",
                active
                  ? "border-rule bg-surface text-foreground shadow-[0_1px_2px_rgba(20,24,33,0.04)]"
                  : "border-transparent text-text-secondary",
              )}
            >
              <Icon className={cn("h-4 w-4", active ? "text-accent" : "text-text-secondary")} />
              <span>{link.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
