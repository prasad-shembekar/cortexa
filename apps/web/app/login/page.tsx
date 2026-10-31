import Link from "next/link";
import { Suspense } from "react";

import { LoginForm } from "@/components/auth/login-form";

function LoginFormFallback() {
  return (
    <div aria-label="Loading sign in form" className="space-y-4">
      <div className="h-10 w-full animate-pulse rounded-[6px] bg-[var(--surface-subtle)]" />

      <div className="h-10 w-full animate-pulse rounded-[6px] bg-[var(--surface-subtle)]" />

      <div className="h-10 w-full animate-pulse rounded-[6px] bg-[var(--surface-subtle)]" />
    </div>
  );
}

export default function LoginPage() {
  return (
    <main className="min-h-screen bg-[var(--background)]">
      <div className="mx-auto flex min-h-screen w-full max-w-[1120px] items-center px-6 py-12">
        <div className="grid w-full gap-16 lg:grid-cols-[1fr_400px] lg:items-center">
          <section className="hidden lg:block">
            <Link href="/" className="inline-flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-[var(--foreground)] text-[9px] font-medium text-[var(--background)]">
                IO
              </span>

              <span className="text-[13px] font-semibold tracking-[-0.02em]">
                Information OS
              </span>
            </Link>

            <div className="mt-20 max-w-[560px]">
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--text-muted)]">
                Personal knowledge system
              </p>

              <h1 className="mt-5 text-[52px] font-medium leading-[0.98] tracking-[-0.055em] text-[var(--text-primary)]">
                Everything you know,
                <br />
                <span className="text-[var(--text-muted)]">within reach.</span>
              </h1>
            </div>
          </section>

          <section className="w-full max-w-[400px] lg:ml-auto">
            <div className="mb-8 lg:hidden">
              <Link href="/" className="inline-flex items-center gap-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-[var(--foreground)] text-[9px] font-medium text-[var(--background)]">
                  IO
                </span>

                <span className="text-[13px] font-semibold tracking-[-0.02em]">
                  Information OS
                </span>
              </Link>
            </div>

            <div className="mb-8">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--text-muted)]">
                Welcome back
              </p>

              <h2 className="mt-2 text-[28px] font-medium tracking-[-0.04em] text-[var(--text-primary)]">
                Sign in
              </h2>

              <p className="mt-2 text-[12px] leading-5 text-[var(--text-secondary)]">
                Continue to your information workspace.
              </p>
            </div>

            <Suspense fallback={<LoginFormFallback />}>
              <LoginForm />
            </Suspense>
          </section>
        </div>
      </div>
    </main>
  );
}
