import { useEffect, useState } from "react";
import {
  CalendarDays,
  ChartNoAxesCombined,
  Inbox,
  Users,
  Wallet,
  Clock3,
  ArrowUpRight,
  MessagesSquare,
  Target,
  ListChecks,
} from "lucide-react";
import { work } from "./panels";
import { money, today, finance, day } from "./model";

export function Dashboard({
  state,
  go,
  detail,
  active,
  tasks,
  bookings,
  deals,
  edit,
  calendar,
}: any) {
  const [workday, set] = useState<any>(),
    [segment, filter] = useState(""),
    [product, setProduct] = useState(""),
    [selected, select] = useState("");
  const [failed, error] = useState(false);
  useEffect(() => {
    let mounted = true;
    work()
      .then((d) => {
        if (mounted) {
          set(d);
          error(false);
        }
      })
      .catch(() => {
        if (mounted) error(true);
      });
    return () => {
      mounted = false;
    };
  }, [state]);
  const manager = state.user.role === "Менеджер",
    marketing = state.user.role === "Маркетолог";
  const now = today();
  const find = (id: string) => state.records.find((r: any) => r.id === id);
  const match = (v: any) => {
    const type = find(v.client)?.data.segment;
    return (
      (!segment || (!!type && (type === "B2C" ? "B2C" : "B2B") === segment)) &&
      (!product || product === v.data.product)
    );
  };
  const open = active.filter(match),
    newLeads = open.filter((v: any) => v.data.status === "Новая заявка");
  const unanswered = newLeads.filter((v: any) => !v.data.firstReply);
  const pending = tasks
    .filter((r: any) => r.data.status !== "Выполнена")
    .sort((a: any, b: any) => a.data.due.localeCompare(b.data.due));
  const late = pending.filter((r: any) => r.data.due.slice(0, 10) < now);
  const due = pending.filter((r: any) => r.data.due.startsWith(now));
  const manual = bookings.filter(
    (r: any) => r.data.status === "Поездка завершена",
  );
  const sold = deals.filter(
    (r: any) =>
      match(r) &&
      (r.web?.type === "booking"
        ? r.web.payment === "paid" && r.web.status === "confirmed"
        : r.data.serviceAccount
          ? r.data.serviceAccount.balance === 0 &&
            r.data.status === "Успешно завершена"
          : manual.some((b: any) => b.parent === r.id)),
  );
  const income = sold.map((r: any) => {
    if (r.data.commission !== undefined && r.data.commission !== "")
      return r.data.commission;
    const items = manual.filter((b: any) => b.parent === r.id);
    return items.length
      ? items.reduce((sum: number, b: any) => sum + finance(b.data).actual, 0)
      : null;
  });
  const unknown = income.filter((v: any) => v === null).length;
  const messages = Array.from(
    new Map<string, any>(
      (workday?.messages || [])
        .filter((m: any) => ["new", "taken"].includes(m.state))
        .reverse()
        .map((m: any) => [m.conversation, m]),
    ).values(),
  ).reverse();
  const ads = workday?.ads || [],
    totals = workday?.totals || [];
  const spend = ads.reduce((n: number, a: any) => n + a.spend, 0);
  const leads = workday?.people || 0,
    adSales = totals
      .filter((v: any) => v.ad)
      .reduce((n: number, v: any) => n + v.sales, 0);
  const waiting = state.waiting?.length || 0;
  const stats = marketing
    ? [
        [
          "Расходы",
          workday ? money(spend) : "—",
          "по объявлениям",
          Wallet,
          () => go("ads"),
        ],
        [
          "Лиды",
          workday ? leads : "—",
          "уникальные клиенты",
          Users,
          () => go("ads"),
        ],
        [
          "Цена лида",
          leads ? money(spend / leads) : "—",
          "расходы / лиды",
          Target,
          () => go("ads"),
        ],
        [
          "Продажи",
          workday ? adSales : "—",
          "из рекламы",
          ChartNoAxesCombined,
          () => go("insights"),
        ],
      ]
    : manager
      ? [
          [
            "Новые заявки",
            newLeads.length,
            "в моей очереди",
            Inbox,
            () => go("deals", "Новая заявка"),
          ],
          [
            "Активные сделки",
            open.length,
            "в работе",
            ChartNoAxesCombined,
            () => go("deals", "В работе (все)"),
          ],
          [
            "Задачи сегодня",
            due.length,
            "по календарю",
            ListChecks,
            () => go("tasks", "Сегодня"),
          ],
          [
            "Просрочено",
            late.length,
            "задач без отметки",
            Clock3,
            () => go("tasks", "Просрочены"),
          ],
        ]
      : [
          [
            "Новые заявки",
            newLeads.length,
            "в обработку",
            Inbox,
            () => go("deals", "Новая заявка"),
          ],
          [
            "Продажи",
            sold.length,
            deals.filter(match).length
              ? "конверсия " +
                Math.round((100 * sold.length) / deals.filter(match).length) +
                "%"
              : "завершённые сделки",
            ChartNoAxesCombined,
            () => go("reports"),
          ],
          [
            "Доход компании",
            unknown
              ? "—"
              : money(income.reduce((s: number, n: number) => s + n, 0)),
            unknown ? "уточнить по сделкам · " + unknown : "комиссии и сборы",
            Wallet,
            () => go("reports"),
          ],
          [
            "Без ответа",
            unanswered.length + waiting,
            "заявки и диалоги",
            MessagesSquare,
            () => go("inbox"),
          ],
        ];
  function row(
    k: string,
    a: string,
    b: string,
    click: () => void,
    more?: string,
    picked = false,
  ) {
    return (
      <button
        key={k}
        className={"dash-row" + (picked ? " current" : "")}
        onClick={click}
      >
        <span>
          {a}
          {more && <small>{more}</small>}
        </span>
        <b>{b}</b>
      </button>
    );
  }
  function side(k: string, a: string, b: string, click: () => void) {
    return (
      <button key={k} className="dash-side" onClick={click}>
        <span>
          {a}
          <small>{b}</small>
        </span>
        <ArrowUpRight size={15} />
      </button>
    );
  }
  const clients = messages.map((m: any) => find(m.client)).filter(Boolean);
  const client = find(selected) || clients[0] || find(open[0]?.client);
  const productNames = (product ? [product] : state.catalog.products)
    .filter(
      (n: string) =>
        !["Обращения"].includes(n) ||
        deals.some((r: any) => r.data.product === n),
    )
    .map((n: string) => ({
      n,
      count: sold.filter((v: any) => v.data.product === n).length,
      active: open.filter((v: any) => v.data.product === n).length,
    }))
    .sort((a: any, b: any) => b.count - a.count || b.active - a.active);
  const team = state.users.filter((v: any) => v.role === "Менеджер");
  const review = open.filter((v: any) => v.data.review);
  const events = [
    ...state.calendar.filter((v: any) => v.due.slice(0, 10) >= now),
    ...pending
      .filter((t: any) => !t.data.shared)
      .map((v: any) => ({ ...v.data, id: v.id, private: true })),
  ].sort((a: any, b: any) => a.due.localeCompare(b.due));
  return (
    <section className="dash">
      <div className="dash-heading">
        <div>
          <h1>
            {state.user.role} <span>/</span> Рабочая панель
          </h1>
          <p>
            {new Date().toLocaleDateString("ru-RU", {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })}{" "}
            · {marketing ? "Реклама за всё время" : "Обзор доступных записей"}
          </p>
        </div>
        {!marketing && (
          <div className="dash-filter">
            <select
              aria-label="Направление обзора"
              value={product}
              onChange={(e) => setProduct(e.target.value)}
            >
              <option value="">Все направления</option>
              {state.catalog.products.map((n: string) => (
                <option key={n}>{n}</option>
              ))}
            </select>
            <select
              value={segment}
              onChange={(e) => filter(e.target.value)}
              aria-label="Тип клиента"
            >
              <option value="">B2C / B2B</option>
              <option>B2C</option>
              <option>B2B</option>
            </select>
          </div>
        )}
      </div>
      {failed && (
        <p role="alert">Не удалось обновить переписку и данные рекламы.</p>
      )}
      <div className="stats">
        {stats.map(([a, b, c, Icon, click]: any) => (
          <button key={a} className="stat" onClick={click}>
            <div>
              {a}
              <Icon size={18} />
            </div>
            <strong>{b}</strong>
            <small>{c}</small>
          </button>
        ))}
      </div>
      <div className="dash-grid">
        <article className="panel">
          <div className="dash-title">
            <h2>
              {marketing
                ? "Кампании и креативы"
                : manager
                  ? "Входящие сообщения"
                  : "Продажи по продуктам"}
            </h2>
            <button
              className="link"
              onClick={() =>
                go(marketing ? "ads" : manager ? "inbox" : "reports")
              }
            >
              {marketing ? "Реклама" : manager ? "Входящие" : "Отчёты"} ↗
            </button>
          </div>
          {marketing ? (
            <>
              {ads
                .slice(0, 6)
                .map((a: any) =>
                  row(
                    a.id,
                    a.platform + " · " + a.campaign,
                    "Лиды · " +
                      (totals.find((t: any) => t.ad === a.id)?.people || 0),
                    () => go("ads"),
                    a.format,
                  ),
                )}
              {!ads.length && (
                <p className="dash-empty">
                  Добавьте объявление и закрепите за ним менеджера.
                </p>
              )}
            </>
          ) : manager ? (
            <>
              {messages
                .slice(0, 5)
                .map((m: any) =>
                  row(
                    m.id,
                    (find(m.client)?.data.name || "Посетитель") +
                      " · " +
                      (m.channel === "site" ? "Сайт" : m.channel),
                    m.state === "new" ? "Новое" : "В работе",
                    () =>
                      m.client && find(m.client)
                        ? select(m.client)
                        : go("inbox"),
                    m.body.slice(0, 70),
                    !!m.client && client?.id === m.client,
                  ),
                )}
              {!messages.length && (
                <p className="dash-empty">Нет открытых диалогов</p>
              )}
              {open
                .slice(0, Math.max(1, 5 - messages.length))
                .map((r: any) =>
                  row(
                    r.id,
                    r.data.customer ||
                      find(r.client)?.data.name ||
                      r.data.destination,
                    r.data.status,
                    () => detail(r),
                    r.data.product + " · " + r.data.destination,
                  ),
                )}
            </>
          ) : (
            <>
              {productNames
                .slice(0, 5)
                .map(({ n, count, active }: any) =>
                  row(
                    n,
                    n,
                    String(count) +
                      " " +
                      (count % 10 === 1 && count % 100 !== 11
                        ? "сделка"
                        : count % 10 >= 2 &&
                            count % 10 <= 4 &&
                            !(count % 100 >= 12 && count % 100 <= 14)
                          ? "сделки"
                          : "сделок"),
                    () => go("deals", "", n),
                    active ? "В работе · " + active : "",
                  ),
                )}
              {productNames.length > 5 && (
                <details>
                  <summary>Ещё направления · {productNames.length - 5}</summary>
                  {productNames
                    .slice(5)
                    .map(({ n, count }: any) =>
                      row(n, n, "Продажи · " + count, () => go("deals", "", n)),
                    )}
                </details>
              )}
            </>
          )}
        </article>
        <article className="panel">
          <h2>
            {marketing
              ? "Инструменты маркетинга"
              : manager
                ? "Карточка клиента" + (client ? " · " + client.data.name : "")
                : "Контроль команды"}
          </h2>
          {marketing ? (
            <>
              {side("a", "Соавторство", "Креатив и менеджер", () => go("ads"))}
              {side("b", "Сегменты", "B2C, B2B и интересы", () =>
                go("outreach"),
              )}
              {side("c", "Рассылки", "Согласия и расписание", () =>
                go("outreach"),
              )}
              {side("d", "Промокоды", "Реестр скидок", () => go("coupons"))}
              {side("e", "Помощник маркетолога", "Сравнить эффективность", () =>
                go("insights"),
              )}
            </>
          ) : manager ? (
            <>
              {client ? (
                <>
                  {side(
                    "a",
                    client.data.segment,
                    "Источник · " + client.data.source,
                    () => detail(client),
                  )}
                  {side(
                    "b",
                    "Предпочтения",
                    client.data.preferences || "Уточните у клиента",
                    () => detail(client),
                  )}
                  {side(
                    "c",
                    "История",
                    "Заявок · " +
                      deals.filter((v: any) => v.client === client.id).length,
                    () => detail(client),
                  )}
                </>
              ) : (
                <p className="dash-empty">
                  Выберите клиента в разделе «Входящие».
                </p>
              )}
              {side(
                "d",
                "Помощник менеджера",
                "Проверить пропущенные обращения",
                () => go("insights"),
              )}
            </>
          ) : (
            <>
              {team
                .slice(0, 4)
                .map((m: any) =>
                  side(
                    m.id,
                    m.name,
                    "Продажи · " +
                      sold.filter((v: any) => v.owner === m.id).length +
                      "   /   Задачи · " +
                      pending.filter((v: any) => v.owner === m.id).length,
                    () => go("deals", "", "", m.id),
                  ),
                )}
              {!team.length && (
                <p className="dash-empty">
                  Менеджеры появятся здесь после первого входа в CRM.
                </p>
              )}
              {side(
                "q",
                "Общая очередь",
                "На проверке · " +
                  review.length +
                  "   /   Чаты без ответа · " +
                  waiting,
                () => go("inbox"),
              )}
              {side("i", "Помощник руководителя", "Сформировать отчёт", () =>
                go("insights"),
              )}
            </>
          )}
        </article>
      </div>
      <article className="panel">
        <div className="dash-title">
          <h2>
            {marketing
              ? "План маркетинговых действий"
              : manager
                ? "Задачи, календарь и заметки"
                : "События и решения"}
          </h2>
          <button className="link" onClick={calendar}>
            <CalendarDays size={16} /> Календарь
          </button>
        </div>
        {marketing ? (
          <>
            {workday?.plans
              .filter((p: any) => p.active)
              .slice(0, 4)
              .map((p: any) =>
                row(
                  p.id,
                  p.trigger + " · " + p.segment,
                  p.channel,
                  () => go("outreach"),
                  day(p.when),
                ),
              )}
            {row("plan", "Запланировать рассылку", "Сценарии", () =>
              go("outreach"),
            )}
            {row("review", "Сверить расходы по объявлениям", "Кампании", () =>
              go("ads"),
            )}
          </>
        ) : (
          <>
            {events
              .slice(0, 3)
              .map((e: any) =>
                row(
                  e.id,
                  day(e.due) + " · " + e.due.slice(11, 16) + "   " + e.title,
                  e.private ? "Задача" : "Общий календарь",
                  () => (find(e.id) ? detail(find(e.id)) : calendar()),
                ),
              )}
            {review.length > 0 &&
              row(
                "queue",
                "Проверить источники и назначение заявок",
                "Входящие · " + review.length,
                () => go("inbox"),
              )}
            {row(
              "task",
              pending.length
                ? "Добавить задачу"
                : "Запланировать встречу или задачу",
              "Создать +",
              () => edit("task"),
            )}
            {manager
              ? row("notes", "Записать итоги дня", "Мои заметки", () =>
                  go("notes"),
                )
              : row(
                  "ads",
                  "Сопоставить доход и расходы на рекламу",
                  "Отчёт по кампаниям",
                  () => go("ads"),
                )}
          </>
        )}
      </article>
    </section>
  );
}
