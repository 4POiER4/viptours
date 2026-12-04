import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TourCard } from "@/components/tour-card";
import { tours } from "@/lib/tours";

const sections = {
  "bus-tours": { title: "Автобусные туры", intro: "Поездки из Беларуси с маршрутом и программой по дням.", detail: "На стенде можно посмотреть пример автобусного тура. Живая выдача появится после подключения поставщика.", tour: "mir-nesvizh" },
  flights: { title: "Авиабилеты", intro: "Поиск перелётов по маршруту и датам.", detail: "Бронирование, оплата и выписка билетов будут доступны после подключения билетного поставщика и эквайринга." },
  excursions: { title: "Экскурсии", intro: "Экскурсии по Минску и маршруты по Беларуси.", detail: "На стенде доступен демонстрационный пример поездки.", tour: "minsk-city" },
  "custom-travel": { title: "Индивидуальный тур", intro: "Маршрут по вашим датам, интересам и бюджету.", detail: "На стенде можно проверить подбор по параметрам и подачу тестовой заявки на выбранный тур." },
  visas: { title: "Визовое сопровождение", intro: "Консультация по подготовке документов для поездки.", detail: "Перечень стран, тарифы и форму консультации добавим после утверждения материалов." },
  translations: { title: "Перевод документов", intro: "Перевод документов для путешествий и виз.", detail: "Калькулятор и форму заказа добавим после утверждения перечня услуг и тарифов." },
  agents: { title: "Агентствам", intro: "Раздел для турагентств и их сотрудников.", detail: "Регистрация, подборки для клиентов, бронирования и документы появятся на этапе разработки кабинета агента." },
  about: { title: "О компании", intro: "VIP TOURS Travel — туры, экскурсии и индивидуальные поездки из Беларуси.", detail: "На стенде можно посмотреть, как будет работать подбор путешествия." },
  promotions: { title: "Акции", intro: "Подборки специальных предложений VIP TOURS.", detail: "Действующие акции появятся после наполнения сайта." },
  contacts: { title: "Контакты", intro: "В этом разделе будут контакты VIP TOURS Travel.", detail: "На стенде заявки сохраняются в тестовую базу. Для проверки используйте вымышленные контакты." },
  privacy: { title: "Данные на стенде", intro: "Используйте вымышленные данные, например demo@example.com.", detail: "Форма сохраняет заявку в тестовую базу. Ссылка статуса показывает тур, номер заявки и параметры поездки. Письма и SMS на указанный контакт не отправляются." },
};

function getSection(slug: string): (typeof sections)[keyof typeof sections] | undefined {
  return Object.hasOwn(sections, slug) ? sections[slug as keyof typeof sections] : undefined;
}

export async function generateMetadata({ params }: { params: Promise<{ section: string }> }): Promise<Metadata> {
  return { title: getSection((await params).section)?.title ?? "Страница" };
}

export default async function SectionPage({ params }: { params: Promise<{ section: string }> }) {
  const section = getSection((await params).section);
  if (!section) notFound();
  const tour = "tour" in section ? tours.find((item) => item.slug === section.tour) : undefined;

  return (
    <div className="container inner-page">
      <a href="/" className="back-link">Главная</a>
      <h1>{section.title}</h1>
      <p className="page-intro">{section.intro}</p>
      <section className="panel section-content">
        <h2>На тестовом стенде</h2>
        <p>{section.detail}</p>
        <a className="button button-primary" href="/">Перейти к подбору</a>
      </section>
      {tour && <section className="destination-section" aria-labelledby="sample">
        <div className="section-heading"><h2 id="sample">Пример поездки</h2></div>
        <div className="tour-grid"><TourCard tour={tour} adults={2} children={0} /></div>
      </section>}
    </div>
  );
}
