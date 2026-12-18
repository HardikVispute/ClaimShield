import type { Metadata } from "next";
import { AppShell } from "@/components/AppShell";
import { AppProvider } from "@/context/AppContext";
import "./globals.css";

export const metadata: Metadata = {
  title: "ClaimShield — Hospital Bill Auditor, Medical Vault & Care Finder",
  description:
    "Check hospital bills against government limits, save your family medical profile, calculate fair prices, and find nearby hospitals on an interactive map.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#FAF9F7] font-sans text-zinc-900 antialiased selection:bg-zinc-900 selection:text-white">
        <AppProvider>
          <AppShell>{children}</AppShell>
        </AppProvider>
      </body>
    </html>
  );
}
