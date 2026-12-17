import Link from "next/link";

export function PublicHeader() {
  return (
    <header className="border-b border-slate-200 bg-white">
      <nav aria-label="Primary" className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8">
        <Link href="/" className="text-xl font-semibold tracking-tight text-slate-950">Cortexa</Link>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-medium text-slate-700">
          <Link href="/#plans" className="hover:text-teal-800">Plans</Link>
          <Link href="/guides" className="hover:text-teal-800">Getting started</Link>
          <Link href="/support" className="hover:text-teal-800">Support</Link>
          <Link href="/login" className="rounded-md border border-slate-300 px-3 py-2 hover:border-teal-700">Sign in</Link>
        </div>
      </nav>
    </header>
  );
}
