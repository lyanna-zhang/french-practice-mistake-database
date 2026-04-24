import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { MobileNav } from "@/components/layout/mobile-nav";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { TopNav } from "@/components/layout/top-nav";

const { mockUsePathname } = vi.hoisted(() => ({
  mockUsePathname: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: mockUsePathname,
}));

describe("history navigation", () => {
  beforeEach(() => {
    mockUsePathname.mockReset();
  });

  it("shows History in the sidebar and mobile navigation", () => {
    mockUsePathname.mockReturnValue("/");

    render(
      <div>
        <SidebarNav />
        <MobileNav />
      </div>,
    );

    expect(screen.getAllByRole("link", { name: "History" })).toHaveLength(2);
  });

  it("shows History in the top navigation title", () => {
    mockUsePathname.mockReturnValue("/history");

    render(<TopNav />);

    expect(screen.getAllByText("History").length).toBeGreaterThan(0);
  });
});
