import type { Metadata } from "next";

import "./globals.css";

import { AuthProvider } from "@/lib/auth/auth-context";

export const metadata: Metadata = {
  title: "Information OS",
  description: "Personal knowledge system",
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
