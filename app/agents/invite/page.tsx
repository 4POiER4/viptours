/* eslint-disable @next/next/no-html-link-for-pages -- The Docker preview uses full-page navigation. */
import { notFound } from "next/navigation";
import { AcceptAgencyInvitation } from "@/components/agency-controls";

export const dynamic = "force-dynamic";
export const metadata = { title: "Приглашение в агентство", referrer: "same-origin" } as const;

export default async function InvitePage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) notFound();

  return <div className="container inner-page">
    <a className="back-link" href="/agents">Турагентствам</a>
    <h1>Приглашение в агентство</h1>
    <p className="page-intro">Введите рабочий email, на который выписано приглашение. Если у вас уже есть кабинет, используйте его пароль.</p>
    <div className="form-narrow"><AcceptAgencyInvitation token={token} /></div>
  </div>;
}
