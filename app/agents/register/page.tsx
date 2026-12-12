/* eslint-disable @next/next/no-html-link-for-pages -- The Docker preview uses full-page navigation. */
import { env } from "cloudflare:workers";
import { AgencyRegistration } from "@/components/agency-controls";

export const dynamic = "force-dynamic";
export default function RegisterAgency() {
  return <div className="container inner-page"><a className="back-link" href="/agents">Турагентствам</a><h1>Регистрация агентства</h1><p className="page-intro">Заполните реквизиты и приложите договор. Сотрудник VIP TOURS проверит заявку и активирует доступ.</p><div className="form-narrow"><AgencyRegistration preview={env.VIPTOURS_LOCAL_PREVIEW === "1"} /></div></div>;
}
