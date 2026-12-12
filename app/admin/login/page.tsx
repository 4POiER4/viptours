/* eslint-disable @next/next/no-html-link-for-pages -- The Docker preview uses full-page navigation. */
import { redirect } from "next/navigation";
import { SiteLogin } from "@/components/site-login";
import { adminNeedsCode, getSiteUser, safeReturn } from "@/lib/site-auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Вход в управление сайтом" };

export default async function AdminLogin({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const query = await searchParams;
  const next = safeReturn(typeof query.next === "string" ? query.next : undefined, "admin");
  if ((await getSiteUser())?.role === "admin") redirect(next);
  return <div className="container inner-page">
    <a className="back-link" href="/">Вернуться на сайт</a>
    <h1>Вход в управление сайтом</h1>
    <p className="page-intro">Для сотрудников VIP TOURS</p>
    <div className="form-narrow"><SiteLogin role="admin" next={next} secondFactor={adminNeedsCode()} /></div>
  </div>;
}
