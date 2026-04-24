import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";

export function PlaceholderPage({
  eyebrow,
  title,
  description,
  bullets,
}: {
  eyebrow: string;
  title: string;
  description: string;
  bullets: string[];
}) {
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={eyebrow} title={title} description={description} />
      <SectionCard>
        <p className="text-xs uppercase tracking-[0.28em] text-muted">Planned next</p>
        <div className="mt-4 space-y-3">
          {bullets.map((bullet) => (
            <div key={bullet} className="rounded-3xl border border-border bg-panel px-4 py-4 text-sm leading-6 text-muted">
              {bullet}
            </div>
          ))}
        </div>
        <Link
          href="/practice?mode=writing"
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-accent px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90"
        >
          Back to practice
          <ArrowRight className="h-4 w-4" />
        </Link>
      </SectionCard>
    </div>
  );
}
