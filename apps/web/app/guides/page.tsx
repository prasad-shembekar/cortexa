import type { Metadata } from "next";
import Link from "next/link";
import { PublicHeader } from "@/components/layout/public-header";

export const metadata: Metadata = {
  title: "Getting started | Cortexa",
  description: "Set up a workspace, organize sources, and find answers in Cortexa.",
};

const sections = [
  {
    title: "Start a library",
    copy: "Create a note or upload a supported file from your library. Use folders and tags to organize related material. Uploads become available for download and analysis after the malware check clears.",
    href: "/information", action: "Open library",
  },
  {
    title: "Work together in a team",
    copy: "Create an organization and invite collaborators by email. Use the workspace selector to switch libraries. Use discussions, @mentions, activity and version history to review changes with the team.",
    href: "/organizations", action: "Manage organizations",
  },
  {
    title: "Ask a question about your sources",
    copy: "Search the selected workspace or ask the assistant a question. Open citations to review the underlying evidence. For a multi-step task, review and approve a research plan before it runs.",
    href: "/assistant", action: "Open assistant",
  },
  {
    title: "Move knowledge and protect your account",
    copy: "Export a portable library from the library page, or prepare a private archive from Account settings. Review active sessions in Security. Organization administrators can prepare a team archive from Organizations.",
    href: "/settings/account", action: "Open account settings",
  },
];

export default function GuidesPage() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-950">
      <PublicHeader />
      <main className="mx-auto max-w-4xl px-5 py-12 sm:px-8 sm:py-16">
        <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">Getting started with Cortexa</h1>
        <div className="mt-9 divide-y divide-slate-200 border-y border-slate-200">
          {sections.map(({ title, copy, href, action }) => (
            <section key={title} className="py-6">
              <h2 className="text-xl font-semibold">{title}</h2>
              <p className="mt-2 max-w-2xl text-base leading-7 text-slate-700">{copy}</p>
              <Link href={href} className="mt-3 inline-block text-sm font-semibold text-teal-800 underline underline-offset-4">{action}</Link>
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}
