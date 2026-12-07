import type { Metadata } from "next";

import "./globals.css";

import { AuthProvider } from "@/lib/auth/auth-context";

export const metadata: Metadata = {
  title: "Cortexa",
  description: "Your AI-powered personal knowledge workspace",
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
