import Link from "next/link";

import { RegisterForm } from "@/components/auth/register-form";

export default function RegisterPage() {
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
                Your information, organized
              </p>

              <h1 className="mt-5 text-[52px] font-medium leading-[0.98] tracking-[-0.055em] text-[var(--text-primary)]">
                Build your own
                <br />
                <span className="text-[var(--text-muted)]">
                  information system.
                </span>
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
                Get started
              </p>

              <h2 className="mt-2 text-[28px] font-medium tracking-[-0.04em] text-[var(--text-primary)]">
                Create your account
              </h2>

              <p className="mt-2 text-[12px] leading-5 text-[var(--text-secondary)]">
                Start building your personal information system.
              </p>
            </div>

            <RegisterForm />
          </section>
        </div>
      </div>
    </main>
  );
}
