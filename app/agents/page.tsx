import { chatGPTSignInPath, getChatGPTUser } from "@/app/chatgpt-auth";
import { StageAction } from "@/components/agency-controls";
import { activeAgency } from "@/lib/stage-store";
import { listOwnedAgencies } from "@/lib/agency";

export const dynamic = "force-dynamic";
export const metadata = { title: "Агентствам" };

export default async function Agents({ searchParams }: { searchParams: Promise<{ agency?: string }> }) {
  const user = await getChatGPTUser();
  const { agency } = await searchParams;
  const active = user ? await activeAgency(user.userId, typeof agency === "string" ? agency : undefined) : undefined;
  const own = user ? await listOwnedAgencies(user.userId) : [];
  const query = active ? `?agency=${active.id}` : "";
  return <div className="container inner-page"><a className="back-link" href="/">Главная</a>
    <h1>Кабинет турагента</h1><p className="page-intro">Подборки для клиентов, заявки, брони, документы и оплата в одном кабинете.</p>
    <div className="service-layout">
      <section className="panel service-copy">
        <h2>{active?.name ?? "Подключение агентства"}</h2>
        {active ? <div className="portal-links">
          <a href={`/tours?agency=${active.id}`}>Пакетные туры</a><a href={`/bus-tours?agency=${active.id}`}>Автобусные туры</a><a href={`/flights?agency=${active.id}`}>Авиабилеты</a><a href={`/excursions?agency=${active.id}`}>Экскурсии</a>
          <a href={`/hotels?agency=${active.id}`}>Отели для клиента</a>
          <a href={`/visas?agency=${active.id}`}>Визы для клиента</a><a href={`/translations?agency=${active.id}`}>Переводы для клиента</a><a href={`/custom-travel?agency=${active.id}`}>Индивидуальный маршрут</a><a href="/promotions">Акции и промокоды</a>
        </div> : <p>Для самостоятельной проверки откройте демо-агентство или пройдите полный путь регистрации с тестовым договором.</p>}
        <div className="order-actions">
          {!user ? <a className="button button-primary" href={chatGPTSignInPath("/agents")} target="_top">Войти на стенд</a> : <>
            {active && <a className="button button-primary" href={`/agents/orders${query}`}>Мои заказы</a>}
            {!own.some((item) => item.unp === "000000000") && <StageAction path="/api/agency" data={{ action: "demo" }} label="Открыть демо-агентство" />}
            <a className="button button-outline" href="/agents/register">Зарегистрировать агентство</a>
          </>}
        </div>
      </section>
      <section className="panel service-copy"><h2>Рабочий стол</h2>
        {active && <nav className="portal-links"><a href={`/agents/selections${query}`}>Подборки</a><a href={`/agents/finance${query}`}>Документы и финансы</a><a href={`/agents/team${query}`}>Сотрудники</a></nav>}
        {!!own.length && <ul className="quote-lines">{own.map((item) => <li key={item.id}>
          {item.status === "approved" && item.id !== active?.id ? <a className="text-link" href={`/agents?agency=${item.id}`}>{item.name}</a> : <span>{item.name}</span>}
          <strong>{item.id === active?.id ? "Открыто" : item.status === "approved" ? "Доступ открыт" : item.status === "declined" ? "Отклонено" : "На проверке"}</strong>
        </li>)}</ul>}
        <p>Уведомления о статусах и сроках оплаты доступны в заказах. Для проверки заявок на подключение откройте управление стендом.</p>
        {user && <a className="text-link" href="/admin">Управление стендом</a>}
      </section>
    </div>
  </div>;
}
