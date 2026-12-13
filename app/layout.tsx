import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/site-shell";
import { readCatalog } from "@/lib/stage-store";
import { TravelChat } from "@/components/travel-chat";
import "./globals.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "VIP TOURS Travel — Подбор тура", template: "%s · VIP TOURS Travel" },
  description: "Подбор путешествия из Минска по формату отдыха, направлению, датам и бюджету.",

  icons: { icon: { url: "/images/logo.webp", type: "image/webp" } },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const { chatDelay = 18,packages,busTrips,articles } = await readCatalog();
  return (
    <html lang="ru">
      <body>
        <a className="skip-link" href="#content">К содержанию</a>
        <SiteHeader />
        <main id="content">{children}</main>
        <TravelChat packages={packages} busTrips={busTrips} delay={chatDelay} />
        <SiteFooter pages={(articles??[]).filter(p=>p.published).map(({title,slug})=>({title,slug}))} />
      </body>
    </html>
  );
}
