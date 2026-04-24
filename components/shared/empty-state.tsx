import type { LucideIcon } from "lucide-react";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-rule bg-surface-subtle/64 px-5 py-5">
      <div className="flex flex-col items-start gap-3.5">
        <div className="rounded-xl border border-rule/80 bg-surface px-3 py-3 text-text-secondary">
          <Icon className="h-[18px] w-[18px]" />
        </div>
        <div>
          <h3 className="text-base font-semibold text-foreground">{title}</h3>
          <p className="mt-1.5 max-w-xl text-sm leading-6 text-text-secondary">{description}</p>
        </div>
        {action}
      </div>
    </div>
  );
}
