import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";

import { ConciergeWidget } from "@/components/chat/ConciergeWidget";
import { Navbar } from "@/components/layout/Navbar";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Pinecrest Boutique Hotel",
  description: "Search live boutique hotel room availability.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <Navbar />
        <div className="flex-1">{children}</div>
        <ConciergeWidget />
      </body>
    </html>
  );
}
