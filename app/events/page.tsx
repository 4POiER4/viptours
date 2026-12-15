import { PublishedServices } from "@/components/published-services";
import { readCatalog } from "@/lib/stage-store";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Мероприятия",
  description: "Подбор и аренда площадки или организация мероприятия под ключ.",
};

export default async function EventsPage() {
  const { events, venues } = await readCatalog();
  return (
    <div className="container inner-page">
      <a className="back-link" href="/">Главная</a>
      <h1>Мероприятия</h1>
      <p className="page-intro">Найдём площадку или возьмём на себя организацию мероприятия целиком.</p>
      <div className="service-layout">
        <section className="panel service-copy">
          <h2>Подбор и аренда площадки</h2>
          <p>Подберём варианты под формат, дату, количество гостей и бюджет. Уточним доступность площадок и условия аренды.</p>
        </section>
        <section className="panel service-copy">
          <h2>Мероприятие под ключ</h2>
          <p>Согласуем программу, поможем выбрать площадку и подрядчиков, скоординируем подготовку и проведение.</p>
        </section>
      </div>
      <PublishedServices title="Площадки" items={venues} />
      <PublishedServices title="Мероприятия" items={events} />
      <p className="service-cta"><a className="button button-primary" href="/contacts/feedback">Обсудить мероприятие</a></p>
    </div>
  );
}
