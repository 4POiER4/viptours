import { useState } from "react";
import { office } from "./office";
import { finance, today, round, money } from "./model";
import { lost } from "./products";
import { getFlow } from "./rules";

const topics = [
  "Продажи",
  "Менеджеры",
  "Продукты",
  "Просрочка",
  "Прогноз",
  "Диалог",
  "Реклама",
];
function resolve(q: string) {
  const i = [
    /продаж|доход|выруч|оборот|прибыл/i,
    /менедж|сотрудни/i,
    /продукт|направлен/i,
    /просроч|пропущ|ответ/i,
    /прогноз|следующ/i,
    /диалог|жалоб|сообщени|недовол/i,
    /реклам|бюджет|креатив|аудитор/i,
  ]
    .map((r) => r.test(q))
    .lastIndexOf(true);
  return topics[i];
}
export function Assistant({ state, data, detail }: any) {
  const [query, set] = useState(""),
    [topic, choose] = useState(""),
    [message, show] = useState(""),
    [from, setFrom] = useState(""),
    [to, setTo] = useState("");
  const marketing = state.user.role === "Маркетолог",
    manager = state.user.role === "Менеджер";
  const allowed = marketing
    ? ["Реклама"]
    : manager
      ? ["Продажи", "Просрочка", "Диалог", "Продукты"]
      : topics;
  const user = (id: string) =>
    state.users.find((v: any) => v.id === id)?.name || "Бывший сотрудник";
  async function log(t: string, note = "") {
    await office({ action: "assistant", topic: t, note });
  }
  async function ask(input: string) {
    show("");
    choose("");
    const t = resolve(input);
    if (!allowed.includes(t))
      return show("Уточните вопрос или выберите доступную тему ниже.");
    try {
      await log(t);
      choose(t);
    } catch (e) {
      show(String(e));
    }
  }
  const period = (at: string) =>
    at.slice(0, 10) >= (from || "") && at.slice(0, 10) <= (to || "9999");
  const deals = state.records.filter(
    (v: any) => v.kind === "deal" && period(v.created),
  );
  const rows = deals
    .map((v: any) => {
      const bookings = state.records.filter(
        (r: any) =>
          r.kind === "booking" &&
          r.parent === v.id &&
          r.data.status === "Поездка завершена",
      );
      const web = v.web?.type === "booking",
        paid = web
          ? v.web.payment === "paid" && v.web.status === "confirmed"
          : !!bookings.length ||
            (v.data.serviceAccount?.balance === 0 &&
              v.data.status === "Успешно завершена");
      const gross = paid
        ? web
          ? v.web.amount
          : (v.data.serviceAccount?.gross ??
            bookings.reduce(
              (n: number, r: any) => n + finance(r.data).sales,
              0,
            ))
        : 0;
      const income =
        v.data.commission !== undefined && v.data.commission !== ""
          ? v.data.commission
          : web || v.data.serviceAccount
            ? null
            : bookings.reduce(
                (n: number, r: any) => n + finance(r.data).actual,
                0,
              );
      const late =
        ![...lost, "Успешно завершена"].includes(v.data.status) &&
        ((!v.data.firstReply &&
          v.data.status === "Новая заявка" &&
          Date.now() - Date.parse(v.created) >
            (getFlow(state.rules, v.data.product)?.minutes || 60) * 60000) ||
          (v.data.nextContact && Date.parse(v.data.nextContact) < Date.now()));
      return { v, paid, gross, income: paid ? income : 0, late };
    })
    .filter((x: any) => topic !== "Просрочка" || x.late);
  const groups = new Map<string, any>();
  for (const x of rows) {
    const group =
      topic === "Менеджеры"
        ? user(x.v.owner)
        : topic === "Продукты"
          ? x.v.data.product
          : "Итого";
    const t = groups.get(group) || {
      Группа: group,
      Заявки: 0,
      Продажи: 0,
      Оборот_BYN: 0,
      Доход_BYN: 0,
    };
    t.Заявки++;
    t.Продажи += Number(x.paid);
    t.Оборот_BYN = round(t.Оборот_BYN + x.gross);
    t.Доход_BYN =
      x.income === null || t.Доход_BYN === "—"
        ? "—"
        : round(t.Доход_BYN + x.income);
    groups.set(group, t);
  }
  const ads = data.ads.map((a: any) => {
    const t = data.totals.find((t: any) => t.ad === a.id);
    return {
      Кампания: a.campaign,
      Креатив: a.id,
      Аудитория: a.audience || "—",
      Источник: a.platform,
      Клиенты: t?.people || 0,
      Продажи: t?.sales || 0,
      Расход_BYN: a.spend,
      Прибыль_BYN: t?.missing ? "—" : round((t?.margin || 0) - a.spend),
    };
  });
  const output = topic === "Реклама" ? ads : [...groups.values()];
  const messages = data.messages.filter(
    (v: any) => ["new", "taken", "closed"].includes(v.state) && period(v.at),
  );
  const recent = rows.filter(
    (x: any) => Date.now() - Date.parse(x.v.created) < 90 * 86400000,
  );
  const paid = recent.filter((x: any) => x.paid);
  const estimate =
    paid.length >= 10 &&
    recent.some(
      (x: any) => Date.now() - Date.parse(x.v.created) > 60 * 86400000,
    )
      ? Math.round(paid.length / 3)
      : null;
  return (
    <article className="panel">
      <h2>
        {marketing
          ? "Помощник маркетолога"
          : manager
            ? "Помощник менеджера"
            : "Помощник руководителя"}
      </h2>
      <p>
        Локальный разбор вопросов по темам и данным CRM. Расчёты и черновики
        проверяет сотрудник. Обработка фиксируется в журнале без текста диалога.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(query);
        }}
      >
        <div className="crm-fields">
          <label>
            Вопрос
            <input
              value={query}
              onChange={(e) => set(e.target.value)}
              placeholder={
                marketing
                  ? "Сравни рекламные кампании"
                  : "Сколько продаж по продуктам?"
              }
            />
          </label>
          {!marketing && (
            <>
              <label>
                Заявки и сообщения с
                <input
                  type="date"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </label>
              <label>
                По дату
                <input
                  type="date"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                />
              </label>
            </>
          )}
          <button className="primary">Показать</button>
        </div>
      </form>
      <div className="inline-actions">
        {allowed.map((t) => (
          <button className="secondary" key={t} onClick={() => ask(t)}>
            {t}
          </button>
        ))}
      </div>
      {message && <strong role="status">{message}</strong>}
      {topic && (
        <>
          <h3>{topic}</h3>
          {topic === "Диалог" ? (
            <>
              {!messages.length && (
                <p>Нет доступных сообщений за этот период.</p>
              )}
              {messages.slice(0, 15).map((m: any) => {
                const complaint =
                  /жалоб|недовол|ужас|претензи|верните|обман|разочар/i.test(
                    m.body,
                  );
                const facts = m.body.match(
                  /\b\d{1,2}[./]\d{1,2}(?:[./]\d{2,4})?\b|\d+\s*(?:ноч|взросл|реб[её]н|турист|byn|usd|eur|руб)[а-я]*/gi,
                );
                const client = state.records.find(
                  (r: any) => r.id === m.client,
                );
                const options = client
                  ? state.records.filter(
                      (r: any) =>
                        r.client === m.client &&
                        r.kind === "option" &&
                        r.data.validUntil >= today(),
                    )
                  : [];
                return (
                  <div key={m.id} className="thread">
                    <strong>
                      {m.channel} · {m.at.slice(0, 10)} ·{" "}
                      {complaint
                        ? "Признаки жалобы. Передайте руководителю."
                        : "Сообщение клиента"}
                    </strong>
                    <p>
                      {m.body.slice(0, 180)}
                      {m.body.length > 180 ? "…" : ""}
                    </p>
                    <p>
                      Из текста ·{" "}
                      {facts?.join(", ") ||
                        "Нужны даты, состав группы или бюджет"}
                    </p>
                    <p>
                      Черновик ·{" "}
                      {complaint
                        ? "Спасибо, что сообщили о проблеме. Подскажите номер обращения, чтобы мы проверили ситуацию."
                        : "Здравствуйте! Уточните, пожалуйста, направление, удобные даты и состав группы. Какие пожелания важно учесть?"}
                    </p>
                    {client && (
                      <button className="link" onClick={() => detail(client)}>
                        Профиль клиента
                      </button>
                    )}
                    {options.map((r: any) => (
                      <button
                        key={r.id}
                        className="link"
                        onClick={() => detail(r)}
                      >
                        {r.data.hotel} · {money(r.data.price, r.data.currency)}{" "}
                        · сверить наличие
                      </button>
                    ))}
                  </div>
                );
              })}
            </>
          ) : (
            <>
              {topic === "Реклама" ? (
                <>
                  <p>
                    За весь период каждой кампании. Прибыль учитывает рекламу и
                    известные затраты.
                  </p>
                  {ads.map((v: any) => (
                    <div className="thread" key={v.Креатив}>
                      <strong>
                        {v.Кампания} · {v.Креатив} · {v.Аудитория}
                      </strong>
                      <p>
                        Уникальных клиентов {v.Клиенты} · продаж {v.Продажи} ·
                        прибыль {v.Прибыль_BYN} BYN
                      </p>
                      <p>
                        {v.Клиенты < 30 ||
                        v.Продажи < 5 ||
                        v.Прибыль_BYN === "—"
                          ? "Малая выборка или неполные затраты. Отложите изменение бюджета."
                          : v.Прибыль_BYN > 0
                            ? "Сравните с другими аудиториями перед пробным увеличением бюджета."
                            : "Проверьте расходы и предложите руководителю ограничить бюджет."}
                      </p>
                    </div>
                  ))}
                  <p>
                    Черновик для согласованного сегмента · Здравствуйте,{" "}
                    {"{имя}"}! Планируете поездку? Ответьте, какие даты и
                    направления вам интересны.
                  </p>
                </>
              ) : (
                <>
                  <p>
                    Выборка по дате поступления. Оборот включает завершённые
                    поездки CRM и оплаченные подтверждённые брони сайта.
                    Пропуски в доходах обозначены прочерком.
                  </p>
                  {output.map((g: any) => (
                    <p key={g.Группа}>
                      {g.Группа} · заявок {g.Заявки} · продаж {g.Продажи} ·
                      оборот {money(g.Оборот_BYN)} · доход {g.Доход_BYN} BYN
                    </p>
                  ))}
                  {topic === "Прогноз" && (
                    <strong>
                      {estimate === null || from || to
                        ? "Нужна выборка за 90 дней без фильтра и минимум 10 продаж."
                        : "Ориентир на 30 дней · " +
                          estimate +
                          " продаж по средней за 90 дней. Сезонность, отмены и изменение спроса не учтены."}
                    </strong>
                  )}
                  {rows.slice(0, 30).map(({ v }: any) => (
                    <div className="thread" key={v.id}>
                      <button className="link" onClick={() => detail(v)}>
                        {v.data.reference || v.data.product} ·{" "}
                        {v.data.destination} · {v.data.status}
                      </button>
                      {manager && (
                        <p>
                          {v.data.product === "Туры"
                            ? "Уточните потребность в страховке и визе."
                            : v.data.nextStep}{" "}
                          {v.client &&
                          deals.some(
                            (d: any) => d.client === v.client && d.id !== v.id,
                          )
                            ? "Есть другие обращения. Сверьте историю клиента."
                            : ""}
                        </p>
                      )}
                    </div>
                  ))}
                </>
              )}
              {output.length ? (
                <button
                  className="secondary"
                  onClick={async () => {
                    try {
                      await log("Экспорт", topic);
                      (await import("./report")).workbook(output);
                    } catch (e) {
                      show(String(e));
                    }
                  }}
                >
                  Скачать Excel
                </button>
              ) : (
                <p>Нет данных для расчёта.</p>
              )}
            </>
          )}
          <button
            className="link"
            onClick={async () => {
              const note = prompt("Опишите поправку без персональных данных");
              if (note)
                try {
                  await log("Коррекция", topic + " · " + note);
                  show("Поправка передана в журнал руководителя");
                } catch (e) {
                  show(String(e));
                }
            }}
          >
            Отметить неточность
          </button>
        </>
      )}
    </article>
  );
}
