import { Office } from "@/components/office";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { activeAgency, readCatalog, visiblePromos, visitScope } from "@/lib/stage-store";
import { serviceLabels } from "@/lib/stage-data";
import { money } from "@/lib/tours";

const titles = {
  about: "О компании", contacts: "Контакты", promotions: "Акции и промокоды", reviews: "Отзывы", privacy: "Данные на стенде", consent: "Условия тестовой заявки",
};

function name(slug: string) { return Object.hasOwn(titles, slug) ? titles[slug as keyof typeof titles] : undefined; }

export async function generateMetadata({ params }: { params: Promise<{ section: string }> }): Promise<Metadata> {
  return { title: name((await params).section) ?? "Страница" };
}

export default async function Information({ params, searchParams }: { params: Promise<{ section: string }>; searchParams: Promise<{ agency?: string }> }) {
  const { section } = await params;
  const title = name(section);
  if (!title) notFound();
  const catalog = await readCatalog();
  const query = await searchParams;
  const agency = section === "promotions" ? await activeAgency(await visitScope(), typeof query.agency === "string" ? query.agency : undefined) : undefined;
  const promos = section === "promotions" ? await visiblePromos(catalog,agency?.id) : [];
  return <div className="container inner-page"><a className="back-link" href="/">Главная</a><h1>{title}</h1>
    <section className="panel section-content">
      {section === "about" && <><h2>VIP TOURS Travel</h2><p>{catalog.about}</p><a className="button button-primary" href="/custom-travel">Обсудить поездку</a></>}
      {section === "contacts" && <><h2>Связаться с нами</h2><Office catalog={catalog} /><a className="button button-primary" href="/contacts/feedback">Написать нам</a></>}
      {section === "promotions" && (promos.length ? <><div className="stage-fields">{promos.map((promo) => <div key={promo.code}><h2>{promo.mode === "percent" ? `Скидка ${promo.value}%` : `Скидка ${money(promo.value)}`}</h2><p>Промокод <strong>{promo.code}</strong> · {promo.audience === "agent" ? "для турагентов" : promo.audience === "public" ? "для туристов" : "для всех"}.</p><p>{promo.services.length ? promo.services.map((id) => serviceLabels[id]).filter(Boolean).join(", ") + ". " : ""}Минимальный заказ {money(promo.minimum)}. Код проверяется перед оформлением.</p></div>)}</div><a className="button button-primary" href={agency ? `/tours?agency=${agency.id}` : "/tours"}>Посмотреть поездки</a></> : <p>Действующих акций пока нет.</p>)}
      {section === "reviews" && <><h2>Отзывы о поездках</h2>{catalog.reviews?.length ? catalog.reviews.map(item => <article className="record-history" key={item.id}><strong>{item.author}</strong><p className="dialog-log">{item.message}</p></article>) : <p>Поделитесь впечатлениями о поездке. После согласования мы разместим ваш отзыв здесь.</p>}<a className="button button-primary" href="/contacts/feedback">Оставить отзыв</a></>}
      {(section === "privacy" || section === "consent") && <><h2>Только тестовые данные</h2><p>Указывайте вымышленные контакты и имена. Данные заявок и документов доступны уполномоченным сотрудникам. Ссылка статуса открывает сведения конкретной заявки или брони. Письма и SMS на указанные контакты не отправляются.</p></>}
    </section>
  </div>;
}
