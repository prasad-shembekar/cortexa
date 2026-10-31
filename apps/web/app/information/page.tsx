import { Suspense } from "react";

import { InformationLibrary } from "@/components/content/information-library";
import { AuthGuard } from "@/components/auth/auth-guard";
import { AppShell } from "@/components/layout/app-shell";

function InformationLibraryFallback() {
  return (
    <div className="mx-auto min-h-screen max-w-[1280px] px-5 py-7 sm:px-8 lg:px-12">
      <div className="animate-pulse">
        <div className="h-3 w-20 rounded bg-[var(--surface-subtle)]" />
        <div className="mt-3 h-9 w-64 rounded bg-[var(--surface-subtle)]" />
        <div className="mt-2 h-3 w-72 rounded bg-[var(--surface-subtle)]" />
        <div className="mt-10 h-14 rounded border-y border-[var(--border)] bg-[var(--surface-subtle)]/40" />
      </div>
    </div>
  );
}

export default function InformationPage() {
  return (
    <AuthGuard>
      <AppShell>
        <Suspense fallback={<InformationLibraryFallback />}>
          <InformationLibrary />
        </Suspense>
      </AppShell>
    </AuthGuard>
  );
}
