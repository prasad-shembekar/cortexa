import Link from "next/link";
import { ArrowRight, BookOpen, BrainCircuit, UsersRound } from "lucide-react";
import { PublicHeader } from "@/components/layout/public-header";

const capabilities = [
  { icon: BookOpen, title: "Organize your sources", detail: "Keep notes, files and links in searchable workspaces, with folders, tags and version history." },
  { icon: BrainCircuit, title: "Get answers with citations", detail: "Ask questions about your library, explore relationships and approve multi-step research in your workspace." },
  { icon: UsersRound, title: "Share knowledge with your team", detail: "Invite collaborators, discuss changes in context and follow activity across your organization." },
];

const plans = [
  { name: "Free", detail: "Personal and team workspaces with standard storage, processing and AI budgets.", action: "Create an account", href: "/register" },
  { name: "Pro", detail: "Higher storage, document processing and AI limits for organizations with a growing library.", action: "View subscription options", href: "/organizations" },
  { name: "Team", detail: "The largest storage, processing and AI budgets when the Team plan is available.", action: "View subscription options", href: "/organizations" },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-white text-slate-950">
      <PublicHeader />
      <main>
        <section className="bg-gradient-to-br from-teal-50 via-white to-slate-100">
          <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-24">
            <h1 className="max-w-3xl text-5xl font-semibold leading-[1.05] tracking-tight sm:text-7xl">
              A workspace for the knowledge your team uses
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-8 text-slate-700">
              Keep documents and notes together, find answers with sources you can check, and give collaborators a shared place to contribute.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link href="/register" className="inline-flex items-center gap-2 rounded-lg bg-teal-800 px-5 py-3 font-semibold text-white hover:bg-teal-900">
                Create an account <ArrowRight size={17} aria-hidden />
              </Link>
              <Link href="/dashboard" className="rounded-lg border border-slate-300 bg-white px-5 py-3 font-semibold hover:border-teal-700">Open dashboard</Link>
            </div>
          </div>
        </section>

        <section aria-labelledby="capabilities-heading" className="mx-auto max-w-6xl px-5 py-14 sm:px-8">
          <h2 id="capabilities-heading" className="text-3xl font-semibold tracking-tight">From source material to shared work</h2>
          <div className="mt-7 grid gap-6 md:grid-cols-3">
            {capabilities.map(({ icon: Icon, title, detail }) => (
              <article key={title} className="rounded-xl border border-slate-200 p-5">
                <Icon className="text-teal-800" size={23} aria-hidden />
                <h3 className="mt-4 text-lg font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-700">{detail}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="plans" aria-labelledby="plans-heading" className="border-y border-slate-200 bg-slate-50">
          <div className="mx-auto max-w-6xl px-5 py-14 sm:px-8">
            <h2 id="plans-heading" className="text-3xl font-semibold tracking-tight">Plans and pricing</h2>
            <p className="mt-2 text-sm text-slate-700">Current paid prices and billing intervals appear in your organization’s checkout.</p>
            <div className="mt-7 grid gap-4 md:grid-cols-3">
              {plans.map(({ name, detail, action, href }) => (
                <article key={name} className="flex flex-col rounded-xl border border-slate-200 bg-white p-5">
                  <h3 className="text-xl font-semibold">{name}</h3>
                  <p className="mt-2 flex-1 text-sm leading-6 text-slate-700">{detail}</p>
                  <Link href={href} className="mt-4 w-fit text-sm font-semibold text-teal-800 underline underline-offset-4">{action}</Link>
                </article>
              ))}
            </div>
          </div>
        </section>
      </main>
      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-6 text-sm text-slate-700 sm:px-8">
        <span>Cortexa</span>
        <Link href="/guides" className="font-semibold text-teal-800 underline underline-offset-4">Product guides</Link>
      </footer>
    </div>
  );
}
