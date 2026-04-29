import { cn } from "@/lib/utils";

export function SectionCard({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      className={cn(
        "rounded-2xl border border-rule bg-surface p-4 shadow-[0_1px_3px_rgba(20,24,33,0.08)] sm:p-5",
        className,
      )}
    >
      {children}
    </section>
  );
}
