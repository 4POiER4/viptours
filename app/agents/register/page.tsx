import { requireChatGPTUser } from "@/app/chatgpt-auth";
import { AgencyRegistration } from "@/components/agency-controls";

export const dynamic = "force-dynamic";
export default async function RegisterAgency() {
  await requireChatGPTUser("/agents/register");
  return <div className="container inner-page"><a className="back-link" href="/agents">Кабинет агентства</a><h1>Регистрация агентства</h1><p className="page-intro">После проверки договора агентство получит доступ к оформлению броней.</p><div className="form-narrow"><AgencyRegistration /></div></div>;
}
