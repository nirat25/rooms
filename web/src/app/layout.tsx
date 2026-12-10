import type { Metadata } from "next";
import Link from "next/link";
import { Figtree, Geist_Mono } from "next/font/google";
import "./globals.css";
import { SignOutButton } from "@/components/AuthForms";
import { currentPerson } from "@/server/access";

const figtree = Figtree({ subsets: ["latin"], variable: "--font-figtree", display: "swap" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono", display: "swap" });

function siteBase(): URL {
  try {
    return new URL(process.env.NEXTAUTH_URL || "http://localhost:3000");
  } catch {
    return new URL("http://localhost:3000");
  }
}

export const metadata: Metadata = {
  metadataBase: siteBase(),
  title: "Rooms: one room for your team and its AIs",
  description: "Stop pasting between your team's AIs. One room where everyone works and decides. Free and open source.",
  openGraph: {
    title: "Rooms: one room for your team and its AIs",
    description: "Stop pasting between your team's AIs. One room where everyone works and decides.",
    type: "website",
    siteName: "Rooms",
  },
  twitter: { card: "summary_large_image" },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const person = await currentPerson();
  return (
    <html lang="en" className={`${figtree.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-stone-300 px-4 py-3 dark:border-stone-700 sm:px-6">
          <Link href="/" className="text-lg font-semibold">
            Rooms
          </Link>
          {person ? (
            <div className="flex items-center gap-3 text-sm">
              <span>{person.name}</span>
              <SignOutButton />
            </div>
          ) : null}
        </header>
        {children}
      </body>
    </html>
  );
}
