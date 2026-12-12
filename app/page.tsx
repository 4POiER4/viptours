import { BedDouble, BusFront, Camera, MapPinned, Plane, Sparkles } from "lucide-react";
import { TripWizard } from "@/components/trip-wizard";
import { TourCard } from "@/components/tour-card";
import { tours } from "@/lib/tours";
import { readCatalog } from "@/lib/stage-store";

export const dynamic = "force-dynamic";

const quickLinks = [
  { label: "Автобусные туры", href: "/bus-tours", Icon: BusFront },
  { label: "Авиабилеты", href: "/flights", Icon: Plane },
  { label: "Отели", href: "/hotels", Icon: BedDouble },
  { label: "Экскурсии", href: "/excursions", Icon: Camera },
  { label: "Индивидуальный тур", href: "/custom-travel", Icon: MapPinned },
];

export default async function Home() {
  const catalog = await readCatalog();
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
        <TripWizard />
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
          {[tours[0], tours[3], tours[4]].map((tour) => <TourCard key={tour.slug} tour={tour} adults={2} childCount={0} />)}
        </div>
      </section>
    </div>
  );
}
