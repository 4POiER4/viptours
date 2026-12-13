"use client";
import { useState } from "react";
import { finance, money, today } from "./model";
import { lost } from "./products";

export function Insights({
  state,
  data,
  detail,
}: {
  state: any;
  data: any;
  detail: (r: any) => void;
}) {
  const [query, setQuery] = useState("");
  const sales = state.records.filter(
    (r: any) => r.kind === "booking" && r.data.status === "Поездка завершена",
  );
  const active = state.records.filter(
    (r: any) =>
      r.kind === "deal" &&
      ![...lost, "Успешно завершена"].includes(r.data.status),
  );
  const overdue = active.filter(
    (r: any) => r.data.nextContact && r.data.nextContact.slice(0, 10) < today(),
  );
  const newLeads = active.filter((r: any) => r.data.status === "Новая заявка");
  const marketing = state.user.role === "Маркетолог",
    manager = state.user.role === "Менеджер";
  const relevant = /просроч|срок/i.test(query)
    ? overdue
    : /новы|неотвеч/i.test(query)
      ? newLeads
      : /продаж|доход/i.test(query)
        ? sales
        : active;
  return (
    <>
      <article className="panel">
        <h2>Проверка по данным CRM</h2>
        <p>
          Локальные расчёты и шаблоны. Никакие данные не передаются внешним
          моделям. Используются только доступные вам записи.
        </p>
      </article>
      {!marketing && (
        <article className="panel">
          <h2>{manager ? "Следующие действия" : "Сводка отдела"}</h2>
          <p>
            Активных сделок {active.length} · новых {newLeads.length} ·
            пропущенных сроков {overdue.length}
          </p>
          {!manager && (
            <p>
              Завершённых поездок в CRM {sales.length} · фактический доход{" "}
              {money(
                sales.reduce(
                  (n: number, r: any) => n + finance(r.data).actual,
                  0,
                ),
              )}
              . Для прогноза нужны сопоставимые периоды.
            </p>
          )}
          <label>
            Выборка
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Новые, просроченные, продажи или все активные"
            />
          </label>
          {relevant.slice(0, 20).map((r: any) => (
            <div className="thread" key={r.id}>
              <button className="link" onClick={() => detail(r)}>
                {r.data.reference || r.data.number || r.data.product} ·{" "}
                {r.data.destination || r.data.country}
              </button>
              <p>
                {r.data.status} ·{" "}
                {r.data.nextStep || "Уточнить дальнейшие действия"}
              </p>
              {manager && (
                <p>
                  Черновик ответа · Здравствуйте! Получили ваш запрос.
                  Подскажите, когда удобно обсудить детали?
                </p>
              )}
            </div>
          ))}
          {!relevant.length && <p>Подходящих записей нет.</p>}
        </article>
      )}
      {!manager && (
        <article className="panel">
          <h2>Проверка рекламных расходов</h2>
          {data.ads.map((a: any) => {
            const count =
              data.totals.find((t: any) => t.ad === a.id)?.leads ?? 0;
            return (
              <div key={a.id} className="thread">
                <strong>
                  {a.campaign} · {a.platform}
                </strong>
                <p>
                  {count
                    ? money(a.spend / count) + " за обращение"
                    : "Атрибутированных обращений нет"}
                  . Для решения о бюджете проверьте затраты и прибыль по
                  сделкам.
                </p>
              </div>
            );
          })}
          {!data.ads.length && (
            <p>
              Сначала внесите объявления и загрузите результаты из кабинетов.
            </p>
          )}
        </article>
      )}
    </>
  );
}
