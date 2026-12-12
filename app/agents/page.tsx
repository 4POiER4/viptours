/* eslint-disable @next/next/no-html-link-for-pages -- The Docker preview uses full-page navigation. */
import { ArrowUpRight, ClipboardList, FolderOpen, UsersRound } from "lucide-react";
import { agencyContentLabels } from "@/lib/agency-content";
import { readAgencyContent } from "@/lib/agency-content-store";
import { getSiteUser } from "@/lib/site-auth";
import { activeAgency } from "@/lib/stage-store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Агентствам" };

const eventDate = new Intl.DateTimeFormat("ru-RU", { dateStyle: "long", timeZone: "UTC" });

export default async function Agents() {
  const [user, { content }] = await Promise.all([getSiteUser(), readAgencyContent()]);
  const active = user?.role === "agent" ? await activeAgency(user.userId) : undefined;
  const published = content.items.filter((item) => item.published);

  return <div className="container inner-page"><a className="back-link" href="/">Главная</a>
    <header className="panel agency-hero">
      <h1>{content.title}</h1>
      <p className="page-intro">{content.intro}</p>
      <div className="order-actions">
        <a className="button button-primary" href={active ? "/agents/cabinet" : "/agents/login"}>{active ? "Открыть кабинет" : "Войти в кабинет"}</a>
        <a className="button button-outline" href="/agents/register">Зарегистрировать агентство</a>
      </div>
      {published.length > 0 && <a className="text-link" href="#agency-materials">Материалы и мероприятия</a>}
    </header>
    <div className="tour-grid result-section">
      <section className="panel service-copy agency-material"><FolderOpen size={23} aria-hidden="true" /><h3>Подборки для клиентов</h3><p>Соберите несколько предложений и отправьте клиенту одну ссылку.</p></section>
      <section className="panel service-copy agency-material"><ClipboardList size={23} aria-hidden="true" /><h3>Заказы и документы</h3><p>Следите за заявками, бронированиями и сроками оплаты в кабинете.</p></section>
      <section className="panel service-copy agency-material"><UsersRound size={23} aria-hidden="true" /><h3>Доступ для команды</h3><p>Приглашайте коллег и назначайте им права на оформление или просмотр.</p></section>
    </div>
    {published.length > 0 && <section id="agency-materials" className="result-section">
      <div className="section-heading"><h2>Материалы и мероприятия</h2></div>
      <div className="tour-grid">{published.map((item) => <article className="panel service-copy agency-material" key={item.id}>
        <p>{agencyContentLabels[item.kind]}{item.date && <> · <time dateTime={item.date}>{eventDate.format(new Date(item.date))}</time></>}</p>
        <h3>{item.title}</h3>
        <p className="agency-description">{item.description}</p>
        {item.link && <a className="text-link" href={item.link}>Подробнее<span className="sr-only"> — {item.title}</span><ArrowUpRight size={16} aria-hidden="true" /></a>}
      </article>)}</div>
    </section>}
  </div>;
}
