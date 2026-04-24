import { AlertCircle, CheckCircle2, Info } from "lucide-react";

import { cn } from "@/lib/utils";

const toneClasses = {
  info: "border-l-accent bg-accent-soft/70 text-foreground",
  success: "border-l-success bg-success-soft text-foreground",
  warning: "border-l-warning bg-warning-soft text-foreground",
  danger: "border-l-danger bg-danger-soft text-foreground",
} as const;

const toneIcons = {
  info: Info,
  success: CheckCircle2,
  warning: AlertCircle,
  danger: AlertCircle,
} as const;

export function StatusBanner({
  tone,
  title,
  description,
}: {
  tone: keyof typeof toneClasses;
  title: string;
  description: string;
}) {
  const Icon = toneIcons[tone];

  return (
    <div
      className={cn(
        "flex gap-3 rounded-xl border border-rule border-l-[3px] px-4 py-3",
        toneClasses[tone],
      )}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-text-secondary" />
      <div>
        <p className="text-sm font-semibold text-foreground">{title}</p>
        <p className="mt-1 text-sm leading-6 text-text-secondary">{description}</p>
      </div>
    </div>
  );
}
