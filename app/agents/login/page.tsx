/* eslint-disable @next/next/no-html-link-for-pages -- The Docker preview uses full-page navigation. */
import { redirect } from "next/navigation";
import { SiteLogin } from "@/components/site-login";
import { getSiteUser, safeReturn } from "@/lib/site-auth";
import { activeAgency } from "@/lib/stage-store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Вход для турагентств" };

export default async function AgentLogin({ searchParams }: { searchParams: Promise<{ next?: string; registered?: string; invited?: string }> }) {
  const query = await searchParams;
  const next = safeReturn(typeof query.next === "string" ? query.next : undefined, "agent");
  const user = await getSiteUser();
  if (user?.role === "agent" && await activeAgency(user.userId)) redirect(next);

  return <div className="container inner-page">
    <a className="back-link" href="/agents">Турагентствам</a>
    <h1>Вход для турагентств</h1>
    <p className="page-intro">Войдите с рабочим email после активации агентства сотрудником VIP TOURS.</p>
    <div className="form-narrow stage-fields">
      {query.registered === "1" && <p className="notice" role="status">Заявка на подключение принята. Доступ откроется после проверки реквизитов и договора.</p>}
      {query.invited === "1" && <p className="notice" role="status">Приглашение принято. Войдите с рабочим email и паролем.</p>}
      <SiteLogin role="agent" next={next} />
      <a className="text-link" href="/agents/register">Зарегистрировать агентство</a>
    </div>
  </div>;
}
