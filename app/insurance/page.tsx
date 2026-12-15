import { PublishedServices } from "@/components/published-services";
import { readCatalog } from "@/lib/stage-store";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Страхование",
  description: "Поможем подобрать туристическую страховку под направление, даты и планы поездки.",
};

export default async function InsurancePage() {
  const { insuranceTypes } = await readCatalog();
  return (
    <div className="container inner-page">
      <a className="back-link" href="/">Главная</a>
      <h1>Страхование</h1>
      <p className="page-intro">Поможем подобрать туристическую страховку под вашу поездку.</p>
      <div className="service-layout">
        <section className="panel service-copy">
          <h2>Что важно учесть</h2>
          <p>Направление, даты поездки и возраст путешественников влияют на выбор полиса. Если планируете активный отдых или едете в несколько стран, расскажите об этом менеджеру.</p>
        </section>
        <section className="panel service-copy">
          <h2>Подобрать страховку</h2>
          <p>Укажите страну, даты и количество путешественников. Перед оформлением уточним стоимость, покрытие и исключения по выбранному полису.</p>
          <p><a className="button button-primary" href="/contacts/feedback">Написать менеджеру</a></p>
        </section>
      </div>
      <PublishedServices title="Виды страховок" items={insuranceTypes} />
    </div>
  );
}
