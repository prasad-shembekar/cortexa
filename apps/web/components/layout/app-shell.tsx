"use client";

import { Menu } from "lucide-react";
import { useCallback, useState } from "react";

import { Sidebar } from "./sidebar";

export function AppShell({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const openSidebar = useCallback(() => {
    setSidebarOpen(true);
  }, []);

  const closeSidebar = useCallback(() => {
    setSidebarOpen(false);
  }, []);

  return (
    <div className="min-h-screen overflow-x-hidden bg-[var(--background)]">
      <Sidebar open={sidebarOpen} onClose={closeSidebar} />

      {/* Mobile / tablet header */}
      <header className="sticky top-0 z-30 flex h-14 items-center border-b border-[var(--border)] bg-[var(--background)]/95 px-4 backdrop-blur lg:hidden">
        <button
          type="button"
          onClick={openSidebar}
          aria-label="Open navigation"
          aria-controls="application-navigation"
          className="flex h-9 w-9 items-center justify-center rounded-[7px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
        >
          <Menu size={19} strokeWidth={1.7} />
        </button>

        <div className="ml-3 min-w-0">
          <p className="truncate text-[13px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
            Information OS
          </p>

          <p className="truncate text-[9px] text-[var(--text-muted)]">
            Personal knowledge system
          </p>
        </div>
      </header>

      {/* Main content */}
      <main className="min-h-screen min-w-0 lg:ml-[var(--sidebar-width)]">
        {children}
      </main>
    </div>
  );
}
