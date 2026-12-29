import { HotelBrand } from "@/components/layout/HotelBrand";
import { HotelIcon } from "@/components/HotelIcon";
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
            <div className="wrap">
              <div className="foot-main">
                <HotelBrand />
                <nav aria-label="Footer">
                  <Link href="/#rooms">Rooms &amp; suites</Link>
                  <Link href="/#hotel-policies">Before you arrive</Link>
                </nav>
                <Link className="foot-book" href="/#room-search">
                  Book your stay <HotelIcon name="arrow" size={18} />
                </Link>
              </div>
              <div className="foot-credit">
                <span>© Pinecrest Boutique Hotel</span>
                <span>Powered by <strong>StayFlow AI</strong></span>
              </div>
            </div>
          </footer>
          <ConciergeWidget />
        </ConciergeProvider>
      </body>
    </html>
  );
}
