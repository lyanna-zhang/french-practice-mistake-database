import { MobileNav } from "@/components/layout/mobile-nav";
import { SidebarNav } from "@/components/layout/sidebar-nav";

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-canvas text-foreground">
      <div className="mx-auto flex min-h-screen w-full max-w-[1560px]">
        <aside className="hidden min-h-screen w-[248px] shrink-0 border-r border-rule bg-surface-subtle/72 lg:flex">
          <div className="sticky top-0 flex h-screen w-full flex-col px-5 py-6">
            <SidebarNav />
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <main className="min-h-screen flex-1 px-4 pb-24 pt-6 sm:px-6 sm:pt-7 lg:px-8 lg:pb-10 lg:pt-8">
            <div className="mx-auto w-full max-w-6xl">{children}</div>
          </main>
        </div>
      </div>

      <MobileNav />
    </div>
  );
}
