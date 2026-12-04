import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/site-shell";
import { TravelChat } from "@/components/travel-chat";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "VIP TOURS Travel — Подбор тура", template: "%s · VIP TOURS Travel" },
  description: "Подбор путешествия из Минска по формату отдыха, направлению, датам и бюджету.",
  robots: { index: false, follow: false },
  icons: { icon: { url: "/images/logo.webp", type: "image/webp" } },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru">
      <body>
        <a className="skip-link" href="#content">К содержанию</a>
        <SiteHeader />
        <main id="content">{children}</main>
        <TravelChat />
        <SiteFooter />
      </body>
    </html>
  );
}
