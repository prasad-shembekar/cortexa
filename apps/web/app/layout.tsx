import type { Metadata } from "next";

import "./globals.css";

import { AuthProvider } from "@/lib/auth/auth-context";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Cortexa",
  description: "Organize documents and notes, find cited answers and collaborate in team workspaces.",
  openGraph: {
    type: "website",
    title: "Cortexa",
    siteName: "Cortexa",
    description: "Organize documents and notes, find cited answers and collaborate in team workspaces.",
  },
  twitter: { card: "summary" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
