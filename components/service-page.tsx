import { notFound } from "next/navigation";
import { ServiceApplication } from "@/components/service-application";
import { activeAgency, readCatalog, visitScope } from "@/lib/stage-store";
import { baseCatalog, catalogDocuments, catalogVisas } from "@/lib/stage-data";
import { money } from "@/lib/tours";

const pages = {
  visa: { title: "Визовое сопровождение", subtitle: "Выберите страну и тип визы. Менеджер уточнит требования и согласует время консультации." },
  translation: { title: "Перевод документов", subtitle: "Выберите языки, документы и вариант подготовки. Окончательную цену согласует менеджер." },
  custom: { title: "Индивидуальный маршрут", subtitle: "Расскажите о поездке, которую хотите организовать. Подберём маршрут под ваши даты и интересы." },
  feedback: { title: "Обратная связь", subtitle: "Отправьте вопрос о сайте или оставьте предложение." },
};

export async function ServicePage({ service, agency }: { service: keyof typeof pages; agency?: string }) {
  const scope = await visitScope();
  const catalog = await readCatalog();
  const selectedAgency = agency ? await activeAgency(scope, agency) : undefined;
  if (agency && !selectedAgency) notFound();
  const content = pages[service];
  return <div className="container inner-page">
    <a className="back-link" href={selectedAgency ? `/agents/cabinet?agency=${selectedAgency.id}` : "/"}>{selectedAgency ? "Кабинет агентства" : "Главная"}</a>
    <h1>{content.title}</h1><p className="page-intro">{content.subtitle}</p>
    <div className="service-layout">
      {service === "visa" ? <section className="panel service-copy">
        <h2>Страны и виды виз</h2>
        <ul className="quote-lines">{catalogVisas(catalog).map((option) => <li key={option.id}><span><strong>{option.country}</strong><br />{option.type}</span><strong>от {money(option.price)}</strong></li>)}</ul>
        <p>Стоимость указана за сопровождение. Консульские сборы и условия уточняются отдельно.</p>
      </section> : <section className="panel service-copy">
        {service === "custom" ? <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="service-photo" src="/images/custom.webp" alt="Карта, фотоаппарат и вещи для поездки" />
          <h2>Как оформляется поездка</h2><p>Укажите направление, состав группы и удобный период. Менеджер свяжется с вами для уточнения программы.</p>
        </> : service === "translation" ? <><h2>Что входит в расчёт</h2><p>Цена зависит от вида документа, количества, срока и заверения. Итог по каждой позиции появится в форме.</p></> : <><h2>Проверка на стенде</h2><p>Укажите тестовый контакт. Сохраните номер обращения после отправки.</p></>}
      </section>}
      <ServiceApplication service={service} catalog={{ ...baseCatalog, visaOptions: catalogVisas(catalog), translationDocuments: catalogDocuments(catalog) }} agencyId={selectedAgency?.id} />
    </div>
  </div>;
}
