import Link from "next/link";
import type { Metadata } from "next";
import { DM_Sans, Lora } from "next/font/google";

import { ConciergeProvider } from "@/components/chat/ConciergeProvider";
import { ConciergeWidget } from "@/components/chat/ConciergeWidget";
import { Navbar } from "@/components/layout/Navbar";
import "./globals.css";

const bodyFont = DM_Sans({
  variable: "--font-body",
  subsets: ["latin"],
});

const displayFont = Lora({
  variable: "--font-display",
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
      className={`${bodyFont.variable} ${displayFont.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <ConciergeProvider>
          <Navbar />
          <div className="flex-1">{children}</div>
          <footer className="site-foot">
            <div className="wrap line">
              <span>Pinecrest Boutique Hotel</span>
              <Link href="/#rooms">Rooms &amp; suites</Link>
              <Link href="/#hotel-policies">Hotel policies</Link>
              <small>Powered by StayFlow AI</small>
            </div>
          </footer>
          <ConciergeWidget />
        </ConciergeProvider>
      </body>
    </html>
  );
}
