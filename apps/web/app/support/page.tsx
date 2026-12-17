import type { Metadata } from "next";
import Link from "next/link";
import { PublicHeader } from "@/components/layout/public-header";

export const metadata: Metadata = {
  title: "Support | Cortexa",
  description: "Find Cortexa help or report a product issue.",
};

export default function SupportPage() {
  const email = process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim();
  const mail = email && /^[a-zA-Z0-9._+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email) ? email : null;
  return (
    <div className="min-h-screen bg-slate-50 text-slate-950">
      <PublicHeader />
      <main className="mx-auto max-w-4xl px-5 py-12 sm:px-8 sm:py-16">
        <h1 className="text-4xl font-semibold tracking-tight">Cortexa support</h1>
        <p className="mt-4 max-w-xl leading-7 text-slate-700">Find help with workspaces, files and your account in the product guide.</p>
        <Link href="/guides" className="mt-3 inline-block font-semibold text-teal-800 underline underline-offset-4">Read the product guide</Link>
        <section className="mt-9 border-t border-slate-200 pt-6">
          <h2 className="text-xl font-semibold">Report a problem</h2>
          <p className="mt-2 max-w-xl leading-7 text-slate-700">Include the page, the time and any request ID shown. Keep account credentials and workspace data private.</p>
          <a href={mail ? `mailto:${mail}` : "https://github.com/prasad-shembekar/cortexa/issues"} className="mt-3 inline-block font-semibold text-teal-800 underline underline-offset-4">
            {mail ? "Email support" : "Open the issue tracker"}
          </a>
        </section>
      </main>
    </div>
  );
}
