import { Office } from "@/components/office";
import { BedDouble, BusFront, CalendarDays, Camera, MapPinned, Plane, ShieldCheck, Sparkles } from "lucide-react";
import { TripWizard } from "@/components/trip-wizard";
import { TourCard } from "@/components/tour-card";
import { money, tours } from "@/lib/tours";
import { readCatalog, visiblePromos } from "@/lib/stage-store";

export const dynamic = "force-dynamic";

const quickLinks = [
  { label: "Автобусные туры", href: "/bus-tours", Icon: BusFront },
  { label: "Авиабилеты", href: "/flights", Icon: Plane },
  { label: "Отели", href: "/hotels", Icon: BedDouble },
  { label: "Экскурсии", href: "/excursions", Icon: Camera },
  { label: "Индивидуальный тур", href: "/custom-travel", Icon: MapPinned },
  { label: "Страхование", href: "/insurance", Icon: ShieldCheck },
  { label: "Мероприятия", href: "/events", Icon: CalendarDays },
];

export default async function Home() {
  const catalog = await readCatalog();
  const [promo] = await visiblePromos(catalog);
  return (
    <div className="container home">
      {catalog.banner && <div className="notice stage-banner">{catalog.banner}</div>}
      <section className="hero-layout" aria-label="Подбор тура">
        <div className="hero-visual">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/hero.webp" alt="Светлые дома на склоне у синего моря" width={730} height={1040} fetchPriority="high" />
          <div className="hero-copy">
            <p className="hero-kicker"><span /> Туры из Минска</p>
            <h1>Подберём тур<br />под ваши планы</h1>
            <p>Сравните предложения по датам, программе и стоимости.</p>
          </div>
        </div>
        <TripWizard items={catalog.packages ?? tours} />
      </section>
      <section className="site-line" aria-label="Об агентстве"><a href="/promotions">Акции и промокоды</a><a href="/reviews">Отзывы</a><a href="/contacts">Контакты</a></section>
      <nav className="quick-links" aria-label="Другие услуги">
        {quickLinks.map(({ Icon, href, label }) => <a key={href} href={href}><Icon size={20} />{label}</a>)}
      </nav>
      <section className="destination-section" aria-labelledby="destinations">
        <div className="section-heading">
          <div>
            <p className="section-kicker"><Sparkles size={15} /> Идеи для поездки</p>
            <h2 id="destinations">Куда можно поехать</h2>
          </div>
          <a className="text-link" href="/tours">Все параметры поиска</a>
        </div>
        <div className="tour-grid">
          {(catalog.packages?.slice(0,3) ?? [tours[0], tours[3], tours[4]]).map((tour) => <TourCard key={tour.slug} tour={tour} adults={2} childCount={0} />)}
        </div>
      </section>
      <section className="home-info" aria-label="Полезная информация">
        <article className="panel service-copy">
          <p className="section-kicker">Акции</p>
          <h2>{promo ? `Скидка ${promo.mode === "percent" ? promo.value+"%" : money(promo.value)}` : "Предложения сезона"}</h2>
          {promo && <p>Промокод <strong>{promo.code}</strong> при заказе от {money(promo.minimum)}. Действует до {promo.ends.split("-").reverse().join(".")}.</p>}
          <a className="text-link" href="/promotions">Условия акций</a>
        </article>
        <article className="panel service-copy">
          <p className="section-kicker">Контакты</p><h2>Связаться с нами</h2>
          <Office catalog={catalog} /><a className="text-link" href="/contacts/feedback">Написать менеджеру</a>
        </article>
      </section>
      <section className="destination-section">
        <div className="section-heading"><h2>Отзывы о поездках</h2><a className="text-link" href="/reviews">Все отзывы</a></div>
        {catalog.reviews?.length ? <div className="tour-grid">{catalog.reviews.slice(0,3).map(item =>
          <article className="panel service-copy" key={item.id}><strong>{item.author}</strong><p className="dialog-log">{item.message}</p></article>)}</div>
          : <p>Уже путешествовали с нами? <a className="text-link" href="/contacts/feedback">Поделитесь впечатлениями</a></p>}
      </section>
    </div>
  );
}
