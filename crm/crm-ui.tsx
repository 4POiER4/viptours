"use client";
import { useEffect, useState, useMemo } from "react";
import {
  LayoutDashboard,
  BriefcaseBusiness,
  Users,
  Compass,
  Plane,
  Wallet,
  ListChecks,
  ChartNoAxesCombined,
  Settings,
  Search,
  Bell,
  Plus,
  ArrowUpRight,
  ChevronRight,
  CalendarDays,
  Download,
  X,
  Check,
  SlidersHorizontal,
  RefreshCw,
} from "lucide-react";
import { money, day, today, finance, STAGES } from "@/crm/model";
import { defaults } from "@/crm/fields";
import { Panels } from "./panels";
import { products, routeStages, lost } from "./products";
import {
  Inbox,
  NotebookPen,
  Upload,
  Target,
  Send,
  Lightbulb,
} from "lucide-react";
import RecordDialog from "./record-dialog";
const menus = [
  "Главная",
  "Заявки и сделки",
  "Клиенты",
  "Подборки туров",
  "Бронирования",
  "Оплаты",
  "Задачи",
  "Отчёты",
  "Настройки",
  "Входящие",
  "Мои заметки",
  "Импорт",
  "Реклама",
  "Рассылки",
  "Подсказки",
];
const keys = [
  "home",
  "deals",
  "clients",
  "options",
  "bookings",
  "payments",
  "tasks",
  "reports",
  "settings",
  "inbox",
  "notes",
  "import",
  "ads",
  "outreach",
  "insights",
];
const icons = [
  LayoutDashboard,
  BriefcaseBusiness,
  Users,
  Compass,
  Plane,
  Wallet,
  ListChecks,
  ChartNoAxesCombined,
  Settings,
  Inbox,
  NotebookPen,
  Upload,
  Target,
  Send,
  Lightbulb,
];
export const names: any = {
  client: "Клиент",
  deal: "Заявка",
  option: "Вариант тура",
  booking: "Бронирование",
  task: "Задача",
  payment: "Платёж",
  user: "Сотрудник",
};
export function Badge({ children }: { children: any }) {
  return (
    <span
      className={
        "badge " +
        (/Отказ|Отмен|Просроч|Высокий/.test(String(children))
          ? "red"
          : /Новая|Черновик|Запрошено|Подбор/.test(String(children))
            ? "gold"
            : "")
      }
    >
      {children}
    </span>
  );
}
export function csv(rows: any[], filename: string) {
  if (!rows.length) return;
  const esc = (v: any) => {
    let s = String(v ?? "");
    if (/^[=+@-]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  };
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(
      [
        "\ufeff" +
          [Object.keys(rows[0]), ...rows.map(Object.values)]
            .map((r) => r.map(esc).join(";"))
            .join("\r\n"),
      ],
      { type: "text/csv;charset=utf-8;" },
    ),
  );
  a.download = filename + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export default function CRM() {
  const [state, setState] = useState<any>({
      user: null,
      records: [],
      users: [],
      audit: [],
      documents: [],
      stages: STAGES,
    }),
    [tab, setTab] = useState("home"),
    [search, setSearch] = useState(""),
    [status, setStatus] = useState(""),
    [owner, setOwner] = useState(""),
    [direction, setDirection] = useState(""),
    [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [view, setView] = useState("board"),
    [modal, setModal] = useState<any>(null),
    [error, setError] = useState(""),
    [toast, setToast] = useState(""),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [auth, setAuth] = useState(0),
    [selected, setSelected] = useState<string[]>([]),
    [notify, setNotify] = useState(false),
    [sort, setSort] = useState("new"),
    [month, setMonth] = useState(today().slice(0, 7));
  const [product, setProduct] = useState("");
  const marketing = state.user?.role === "Маркетолог";
  const allowed = (key: string) =>
    marketing
      ? ["ads", "outreach", "notes", "insights"].includes(key)
      : state.user?.role === "Менеджер"
        ? !["import", "ads", "outreach", "settings"].includes(key)
        : true;
  const records: any[] = state.records,
    find = (id: string) => records.find((r) => r.id === id),
    person = (id: string) =>
      state.users.find((u: any) => u.id === id)?.name || "Сотрудник",
    clientName = (r: any) =>
      r?.kind === "client"
        ? r.data.name
        : find(r?.client)?.data.name || "Без клиента",
    title = (r: any) =>
      r.kind === "client"
        ? r.data.name
        : r.kind === "deal"
          ? r.data.destination
          : r.kind === "option"
            ? r.data.hotel
            : r.kind === "booking"
              ? r.data.number
              : r.data.title;
  async function load() {
    const res = await fetch("/api/crm", { cache: "no-store" });
    const data: any = await res.json();
    if (!res.ok) {
      setAuth(res.status);
      throw new Error(data.error);
    }
    setAuth(0);
    setState(data);
    if (data.user.role === "Маркетолог")
      setTab((t) =>
        ["ads", "outreach", "notes", "insights"].includes(t) ? t : "ads",
      );
    return data;
  }
  useEffect(() => {
    load()
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
    const sync = () => load().catch(() => {});
    window.addEventListener("focus", sync);
    return () => window.removeEventListener("focus", sync);
  }, []);
  useEffect(() => {
    const update = () => {
      const k = location.hash.slice(1);
      if (keys.includes(k)) setTab(k);
    };
    update();
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => setToast(""), 4500);
      return () => clearTimeout(t);
    }
  }, [toast]);
  function go(t: string, s = "") {
    setTab(t);
    setProduct("");
    location.hash = t;
    setStatus(s);
    setSearch("");
    setOwner("");
    setDirection("");
    setFrom("");
    setTo("");
    setModal(null);
    setNotify(false);
  }
  async function act(payload: any, message = "Изменения сохранены") {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/crm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data: any = await res.json();
      if (!res.ok) throw new Error(data.error);
      await load();
      setToast(message);
      return data;
    } catch (e: any) {
      setError(e.message);
      return null;
    } finally {
      setBusy(false);
    }
  }
  function detail(r: any) {
    if (!r) return;
    setError("");
    setModal({ type: "detail", id: r.id });
    setSearch("");
  }
  function edit(kind: string, r?: any, parent?: any, client?: string) {
    setError("");
    let data = { ...defaults(kind), ...(r?.data || {}) };
    if (kind === "user" && r) data = { ...r, active: !!r.active };
    if (kind === "payment" && r)
      data = {
        ...defaults("payment"),
        currency: r.data.currency,
        rate: r.data.rate,
        amount: Math.max(0, finance(r.data).balance),
      };
    if (kind === "option" && parent)
      data = {
        ...data,
        country: parent.data.destination,
        start: parent.data.start,
        end: parent.data.end,
        nights: parent.data.nights,
        price: parent.data.budget,
        currency: parent.data.currency,
      };
    setModal({
      type: "form",
      kind,
      record: r,
      parent,
      data,
      owner: r?.owner || parent?.owner || state.user.id,
      client: client || r?.client || parent?.client || "",
      parentId: parent?.id || r?.parent || "",
    });
  }
  const privileged = state.user?.role !== "Менеджер",
    base = (kind: string) => records.filter((r) => r.kind === kind),
    deals = base("deal"),
    bookings = base("booking"),
    tasks = base("task");
  const matches = (r: any) => {
    const dest =
      r.data.destination ||
      r.data.country ||
      find(r.parent)?.data.destination ||
      "";
    return (
      (!search ||
        (clientName(r) + " " + title(r) + " " + JSON.stringify(r.data))
          .toLowerCase()
          .includes(search.toLowerCase())) &&
      (!owner || r.owner === owner) &&
      (!direction || dest === direction) &&
      (!from || r.created.slice(0, 10) >= from) &&
      (!to || r.created.slice(0, 10) <= to)
    );
  };
  const filtered = (kind: string) =>
    base(kind)
      .filter((r) => kind !== "deal" || !product || r.data.product === product)
      .filter(matches)
      .filter(
        (r) =>
          !status ||
          (status === "В работе (все)"
            ? r.kind === "deal" &&
              ![...lost, "Успешно завершена"].includes(r.data.status)
            : status === "Ожидают оплаты"
              ? r.kind === "booking" && finance(r.data).balance > 0
              : status === "Просрочены"
                ? r.kind === "task" &&
                  r.data.status !== "Выполнена" &&
                  r.data.due.slice(0, 10) < today()
                : status === "Сегодня"
                  ? r.kind === "task" &&
                    r.data.status !== "Выполнена" &&
                    r.data.due.slice(0, 10) === today()
                  : status === "Ближайшие вылеты"
                    ? r.kind === "booking" &&
                      ["Подтверждено", "Поездка завершена"].includes(
                        r.data.status,
                      ) &&
                      r.data.start >= today()
                    : status === "Возвращения"
                      ? r.kind === "booking" &&
                        r.data.status === "Подтверждено" &&
                        r.data.end >= today()
                      : r.data.status === status),
      )
      .sort((a, b) =>
        sort === "name"
          ? clientName(a).localeCompare(clientName(b), "ru")
          : sort === "amount"
            ? (b.data.price || b.data.budget || 0) -
              (a.data.price || a.data.budget || 0)
            : b.created.localeCompare(a.created),
      );
  const rb = bookings.filter(matches),
    rd = deals.filter(matches),
    totals = rb.reduce(
      (a: any, r: any) => {
        const f = finance(r.data);
        return {
          sales: a.sales + f.sales,
          planned: a.planned + f.planned,
          actual: a.actual + f.actual,
          balance: a.balance + f.balance * r.data.rate,
        };
      },
      { sales: 0, planned: 0, actual: 0, balance: 0 },
    );
  const stagesShown = [
    ...new Set<string>([...state.stages, ...deals.map((r) => r.data.status)]),
  ];
  const siteBookings = deals.filter(
    (r) =>
      r.web?.type === "booking" &&
      matches(r) &&
      (!status ||
        (
          {
            pending: "Запрошено",
            confirmed: "Подтверждено",
            cancelled: "Отменено",
            rejected: "Отменено",
          } as Record<string, string>
        )[r.web.status] === status),
  );
  const active = deals.filter(
      (r) => !["Успешно завершена", ...lost].includes(r.data.status),
    ),
    upcoming = bookings
      .filter((r) => r.data.status === "Подтверждено" && r.data.end >= today())
      .sort((a, b) => a.data.start.localeCompare(b.data.start)),
    focus = tasks
      .filter(
        (r) =>
          r.data.status !== "Выполнена" && r.data.due.slice(0, 10) <= today(),
      )
      .sort((a, b) => a.data.due.localeCompare(b.data.due));
  const alerts = useMemo(() => {
    const list: any[] = [],
      now = today(),
      soon = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    for (const r of records) {
      if (
        r.kind === "deal" &&
        ![...lost, "Успешно завершена"].includes(r.data.status) &&
        r.data.nextContact &&
        r.data.nextContact.slice(0, 10) <= now
      )
        list.push({ r, text: "Следующий контакт · " + r.data.destination });
      if (r.kind === "booking" && r.data.status === "Подтверждено") {
        const f = finance(r.data);
        if (
          (f.balance > 0 && r.data.finalDue < now) ||
          (f.paid < r.data.prepayAmount && r.data.prepayDue < now)
        )
          list.push({ r, text: "Просрочена оплата · " + r.data.number });
        if (r.data.start >= now && r.data.start <= soon) {
          list.push({ r, text: "Предстоящий вылет · " + day(r.data.start) });
          if (!state.documents.some((x: any) => x.booking === r.id))
            list.push({ r, text: "Подготовьте документы · " + r.data.number });
        }
        if (
          r.data.end < now &&
          r.data.end >=
            new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10)
        )
          list.push({
            r,
            text: "Связаться после возвращения · " + r.data.number,
          });
      }
    }
    return list;
  }, [records, state.documents]);
  const payments = rb
    .flatMap((r) =>
      (r.data.payments || []).map((p: any) => ({ ...p, booking: r })),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
  function table(kind: string, list: any[]) {
    return (
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>
                {kind === "client"
                  ? "КЛИЕНТ"
                  : kind === "task"
                    ? "ЗАДАЧА"
                    : "КЛИЕНТ / ЗАЯВКА"}
              </th>
              <th>
                {kind === "client"
                  ? "КОНТАКТЫ"
                  : kind === "task"
                    ? "СРОК"
                    : "ПУТЕШЕСТВИЕ"}
              </th>
              <th>{kind === "client" ? "ПРЕДПОЧТЕНИЯ" : "СТАТУС"}</th>
              <th>МЕНЕДЖЕР</th>
              <th>
                {kind === "client"
                  ? "ИСТОЧНИК"
                  : kind === "task"
                    ? "ПРИОРИТЕТ"
                    : "СУММА"}
              </th>
              <th />
            </tr>
          </thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.id}>
                <td>
                  <button className="cell-link" onClick={() => detail(r)}>
                    <b>{kind === "task" ? r.data.title : clientName(r)}</b>
                    <small>
                      {kind === "booking"
                        ? r.data.number
                        : kind === "deal"
                          ? (r.data.product || "Туры") +
                            " · " +
                            (r.data.reference || day(r.created)) +
                            (r.data.review ? " · На проверку" : "")
                          : kind === "client"
                            ? deals.filter((d) => d.client === r.id).length +
                              " заявок"
                            : ""}
                    </small>
                  </button>
                </td>
                <td>
                  {kind === "client" ? (
                    <>
                      {r.data.phone}
                      <small>{r.data.email}</small>
                    </>
                  ) : kind === "task" ? (
                    <>
                      {day(r.data.due)} · {r.data.due.slice(11, 16)}
                      <small>{clientName(r)}</small>
                    </>
                  ) : (
                    <>
                      {r.data.destination || r.data.country}
                      {r.data.hotel && (
                        <small>
                          {r.data.hotel} {r.data.category}★
                        </small>
                      )}
                      <small>
                        {day(r.data.start)} — {day(r.data.end)}
                      </small>
                    </>
                  )}
                </td>
                <td>
                  {kind === "client" ? (
                    <span className="truncate">
                      {r.data.preferences || "—"}
                    </span>
                  ) : (
                    <Badge>
                      {r.data.status ||
                        (r.data.validUntil < today()
                          ? "Срок истёк"
                          : "Актуально")}
                    </Badge>
                  )}
                </td>
                <td>
                  <span className="manager">
                    <span className="mini-avatar">
                      {person(r.owner)
                        .split(" ")
                        .map((x: string) => x[0])
                        .slice(0, 2)
                        .join("")}
                    </span>
                    {person(r.owner)}
                  </span>
                </td>
                <td>
                  {kind === "client" ? (
                    r.data.source
                  ) : kind === "task" ? (
                    <Badge>{r.data.priority}</Badge>
                  ) : (
                    <>
                      {money(r.data.price || r.data.budget, r.data.currency)}
                      {kind === "booking" && (
                        <small>
                          Остаток{" "}
                          {money(finance(r.data).balance, r.data.currency)}
                        </small>
                      )}
                    </>
                  )}
                </td>
                <td>
                  <button
                    aria-label="Открыть карточку"
                    onClick={() => detail(r)}
                  >
                    <ChevronRight size={17} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!list.length && (
          <div className="empty">
            Записей пока нет. Измените фильтры или добавьте новую запись.
          </div>
        )}
      </div>
    );
  }
  function perf(bs: any[], ds: any[]) {
    return state.users
      .filter(
        (u: any) =>
          u.role === "Менеджер" ||
          bs.some((r) => r.owner === u.id) ||
          ds.some((r) => r.owner === u.id),
      )
      .map((u: any) => {
        const b = bs.filter((r) => r.owner === u.id),
          d = ds.filter((r) => r.owner === u.id);
        return {
          Менеджер: u.name,
          Заявок: d.length,
          "В работе": d.filter(
            (r) => ![...lost, "Успешно завершена"].includes(r.data.status),
          ).length,
          "Продажи, BYN": Math.round(
            b.reduce((s, r) => s + finance(r.data).sales, 0),
          ),
          "Плановый доход, BYN": Math.round(
            b.reduce((s, r) => s + finance(r.data).planned, 0),
          ),
          "Фактический доход, BYN": Math.round(
            b.reduce((s, r) => s + finance(r.data).actual, 0),
          ),
        };
      });
  }
  function rt(rows: any[]) {
    return rows.length ? (
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              {Object.keys(rows[0]).map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                {Object.values(r).map((v: any, j) => (
                  <td key={j}>
                    {typeof v === "number" ? v.toLocaleString("ru-RU") : v}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ) : (
      <div className="empty">Нет данных за выбранный период</div>
    );
  }
  function exportCurrent() {
    const kind = (
      {
        deals: "deal",
        clients: "client",
        options: "option",
        bookings: "booking",
        tasks: "task",
      } as any
    )[tab];
    if (kind)
      csv(
        filtered(kind).map((r) => ({
          Название: title(r),
          Клиент: clientName(r),
          Ответственный: person(r.owner),
          Статус: r.data.status || "",
          Сумма: r.data.price || r.data.budget || "",
          Валюта: r.data.currency || "",
          Дата: r.created.slice(0, 10),
        })),
        "VIP-TOURS-" + tab,
      );
    else if (tab === "payments")
      csv(
        payments.map((p) => ({
          Дата: p.date,
          Клиент: clientName(p.booking),
          Бронирование: p.booking.data.number,
          Операция: p.type,
          Сумма: p.amount,
          Валюта: p.currency,
          Курс: p.rate,
          "Сумма в BYN": p.amount * p.rate,
        })),
        "VIP-TOURS-оплаты",
      );
    else csv(perf(rb, rd), "VIP-TOURS-отчёт");
  }
  return (
    <div className="app">
      <aside>
        <button
          className="brand"
          onClick={() => go(marketing ? "ads" : "home")}
          aria-label="VIP TOURS — главная"
        >
          V
          <span>
            VIP TOURS<small>УПРАВЛЕНИЕ ПУТЕШЕСТВИЯМИ</small>
          </span>
        </button>
        <div className="workspace-label">РАБОЧЕЕ ПРОСТРАНСТВО</div>
        <nav>
          {menus.map((m, i) => {
            if (!allowed(keys[i])) return null;
            const Icon = icons[i];
            return (
              <button
                title={m}
                aria-label={m}
                key={m}
                className={tab === keys[i] ? "active" : ""}
                onClick={() => go(keys[i])}
              >
                <Icon size={19} />
                {m}
                {i === 1 && !!active.length && <b>{active.length}</b>}
              </button>
            );
          })}
        </nav>
        <div className="sidebar-bottom">
          <form method="post" action="/api/auth/logout?area=admin">
            <button title="Выйти" type="submit">
              Выйти
            </button>
          </form>
          {state.user?.role === "Администратор" && <a href="/admin">Админка</a>}
        </div>
      </aside>
      <main>
        <header>
          <div className="search">
            <Search size={19} />
            <input
              aria-label="Глобальный поиск"
              placeholder="Поиск клиентов, заявок и бронирований"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <>
                <button
                  aria-label="Очистить поиск"
                  onClick={() => setSearch("")}
                >
                  <X size={16} />
                </button>
                <div className="search-results">
                  {records
                    .filter((r) =>
                      (
                        clientName(r) +
                        " " +
                        title(r) +
                        " " +
                        JSON.stringify(r.data)
                      )
                        .toLowerCase()
                        .includes(search.toLowerCase()),
                    )
                    .slice(0, 8)
                    .map((r) => (
                      <button key={r.id} onClick={() => detail(r)}>
                        <b>{title(r)}</b>
                        <small>
                          {names[r.kind]} · {clientName(r)}
                        </small>
                      </button>
                    ))}
                </div>
              </>
            )}
          </div>
          <button
            className="notification-button"
            onClick={() => setNotify(!notify)}
            aria-label="Уведомления"
          >
            <Bell size={21} />
            {alerts.length > 0 && <i />}
          </button>
          <button
            className="profile"
            onClick={() => setModal({ type: "profile" })}
          >
            <span className="avatar">ВТ</span>
            <div>
              {state.user?.name || "VIP TOURS"}
              <small>{state.user?.role || "Рабочее пространство"}</small>
            </div>
          </button>
          {!marketing && (
            <button
              className="primary"
              onClick={() => edit("deal")}
              disabled={!state.user}
            >
              <Plus size={17} />
              Новая заявка
            </button>
          )}
        </header>
        {notify && (
          <div className="notifications">
            <div className="panel-head">
              <h2>Уведомления</h2>
              <button onClick={() => setNotify(false)} aria-label="Закрыть">
                <X size={18} />
              </button>
            </div>
            {alerts.map((a, i) => (
              <button
                key={i}
                onClick={() => {
                  detail(a.r);
                  setNotify(false);
                }}
              >
                {a.text}
                <small>{clientName(a.r)}</small>
              </button>
            ))}
            {!alerts.length && (
              <div className="empty">Нет новых напоминаний</div>
            )}
          </div>
        )}
        <section className="page">
          <div className="heading heading-row">
            <div>
              <div className="eyebrow">
                VIP TOURS /{" "}
                {tab === "home"
                  ? "ОБЗОР"
                  : menus[keys.indexOf(tab)].toUpperCase()}
              </div>
              <h1>
                {tab === "home" ? "Рабочий стол" : menus[keys.indexOf(tab)]}
              </h1>
              <p>
                {tab === "home"
                  ? "Все путешествия под контролем. Хорошего рабочего дня!"
                  : tab === "reports"
                    ? "Продажи и доход по данным CRM. Базовая валюта — белорусский рубль (BYN)."
                    : tab === "settings"
                      ? "Команда, воронка и подключения"
                      : tab === "options"
                        ? "Подберите путешествие, которое захочется забронировать."
                        : "Рабочее пространство VIP TOURS"}
              </p>
            </div>
            <div className="heading-actions">
              {tab === "home" ? (
                <span className="date-pill">
                  <CalendarDays size={16} />
                  {new Date().toLocaleDateString("ru-RU", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                </span>
              ) : (
                keys.indexOf(tab) < 8 && (
                  <button className="secondary" onClick={exportCurrent}>
                    <Download size={16} />
                    Экспорт CSV
                  </button>
                )
              )}
              {["clients", "options", "bookings", "payments", "tasks"].includes(
                tab,
              ) && (
                <button
                  className="primary"
                  disabled={!state.user}
                  onClick={() =>
                    tab === "bookings"
                      ? go("options")
                      : tab === "payments"
                        ? setModal({ type: "choosePayment" })
                        : edit(
                            (
                              {
                                clients: "client",
                                options: "option",
                                tasks: "task",
                              } as any
                            )[tab],
                          )
                  }
                >
                  <Plus size={16} />
                  {
                    (
                      {
                        clients: "Добавить клиента",
                        options: "Добавить вариант",
                        bookings: "Выбрать тур",
                        payments: "Добавить платёж",
                        tasks: "Новая задача",
                      } as any
                    )[tab]
                  }
                </button>
              )}
            </div>
          </div>
          {loading && (
            <div className="loading">
              <RefreshCw size={19} />
              Загружаем рабочее пространство…
            </div>
          )}
          {error && !modal && (
            <div className="error" role="alert">
              {error}
              {auth === 401 ? (
                <a
                  className="primary"
                  href="/admin/login?next=/admin/crm"
                  target="_top"
                >
                  Войти в CRM
                </a>
              ) : (
                <button
                  className="secondary"
                  onClick={() => {
                    setError("");
                    load().catch((e) => setError(e.message));
                  }}
                >
                  Повторить
                </button>
              )}
            </div>
          )}
          {state.user && allowed(tab) && (
            <>
              {keys.indexOf(tab) > 8 && (
                <Panels key={tab} {...{ tab, state, load, detail }} />
              )}
              {tab !== "home" && keys.indexOf(tab) < 8 && (
                <div className="toolbar">
                  {tab === "deals" && (
                    <select
                      aria-label="Продукт"
                      value={product}
                      onChange={(e) => {
                        setProduct(e.target.value);
                        setStatus("");
                      }}
                    >
                      <option value="">Все продукты</option>
                      {products.map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  )}
                  <div className="filter-label">
                    <SlidersHorizontal size={16} />
                    Фильтры
                  </div>
                  {privileged && (
                    <select
                      aria-label="Ответственный"
                      value={owner}
                      onChange={(e) => setOwner(e.target.value)}
                    >
                      <option value="">Все менеджеры</option>
                      {state.users.map((u: any) => (
                        <option key={u.id} value={u.id}>
                          {u.name}
                        </option>
                      ))}
                    </select>
                  )}
                  {tab !== "clients" && (
                    <select
                      aria-label="Направление"
                      value={direction}
                      onChange={(e) => setDirection(e.target.value)}
                    >
                      <option value="">Все направления</option>
                      {[
                        ...new Set(
                          records
                            .map((r) => r.data.destination || r.data.country)
                            .filter(Boolean),
                        ),
                      ].map((d: any) => (
                        <option key={d}>{d}</option>
                      ))}
                    </select>
                  )}
                  {["deals", "bookings", "tasks"].includes(tab) && (
                    <select
                      aria-label="Статус"
                      value={status}
                      onChange={(e) => setStatus(e.target.value)}
                    >
                      <option value="">Все статусы</option>
                      {(tab === "deals"
                        ? [
                            ...routeStages(product || "Туры", state.stages),
                            "В работе (все)",
                          ]
                        : tab === "bookings"
                          ? [
                              "Черновик",
                              "Запрошено",
                              "Подтверждено",
                              "Отменено",
                              "Поездка завершена",
                              "Ожидают оплаты",
                              "Ближайшие вылеты",
                              "Возвращения",
                            ]
                          : ["Открыта", "Выполнена", "Сегодня", "Просрочены"]
                      ).map((s: string) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  )}
                  {["reports", "payments"].includes(tab) && (
                    <>
                      <label className="date-filter">
                        С{" "}
                        <input
                          aria-label="Начало периода"
                          type="date"
                          value={from}
                          onChange={(e) => setFrom(e.target.value)}
                        />
                      </label>
                      <label className="date-filter">
                        По{" "}
                        <input
                          aria-label="Конец периода"
                          type="date"
                          value={to}
                          onChange={(e) => setTo(e.target.value)}
                        />
                      </label>
                    </>
                  )}
                  <select
                    aria-label="Сортировка"
                    value={sort}
                    onChange={(e) => setSort(e.target.value)}
                  >
                    <option value="new">Сначала новые</option>
                    <option value="name">По имени клиента</option>
                    <option value="amount">По сумме ↓</option>
                  </select>
                  {(status || owner || direction || from || to) && (
                    <button
                      className="link"
                      onClick={() => {
                        setStatus("");
                        setOwner("");
                        setDirection("");
                        setFrom("");
                        setTo("");
                      }}
                    >
                      Сбросить
                    </button>
                  )}
                  {["deals", "tasks"].includes(tab) && (
                    <div className="segments">
                      <button
                        className={view === "board" ? "selected" : ""}
                        onClick={() => setView("board")}
                      >
                        {tab === "deals" ? "Доска" : "Список"}
                      </button>
                      <button
                        className={view !== "board" ? "selected" : ""}
                        onClick={() =>
                          setView(tab === "deals" ? "table" : "calendar")
                        }
                      >
                        {tab === "deals" ? "Таблица" : "Календарь"}
                      </button>
                    </div>
                  )}
                </div>
              )}
              {tab === "home" && (
                <>
                  <div className="stats">
                    {[
                      [
                        "Заявки в работе",
                        String(active.length),
                        "Новых: " +
                          deals.filter((r) => r.data.status === "Новая заявка")
                            .length,
                        "deals",
                        "В работе (все)",
                      ],
                      [
                        "Объём продаж",
                        money(totals.sales),
                        "Стоимость туров · в BYN",
                        "reports",
                        "",
                      ],
                      [
                        "Доход агентства",
                        money(totals.planned),
                        "Плановый · фактический " + money(totals.actual),
                        "reports",
                        "",
                      ],
                      [
                        "Ожидаемые оплаты",
                        money(totals.balance),
                        "Остаток по бронированиям",
                        "bookings",
                        "Ожидают оплаты",
                      ],
                    ].map(([a, b, c, t, s]) => (
                      <button className="stat" key={a} onClick={() => go(t, s)}>
                        <div>
                          {a}
                          <ArrowUpRight size={17} />
                        </div>
                        <strong>{b}</strong>
                        <small>{c}</small>
                      </button>
                    ))}
                  </div>
                  <div className="dashboard-grid">
                    <article className="panel">
                      <div className="panel-head">
                        <h2>Воронка продаж</h2>
                        <button className="link" onClick={() => go("deals")}>
                          Все заявки ↗
                        </button>
                      </div>
                      <div className="funnel">
                        {stagesShown.map((s: string) => {
                          const count = deals.filter(
                            (r) => r.data.status === s,
                          ).length;
                          return (
                            <div key={s}>
                              <button onClick={() => go("deals", s)}>
                                {s}
                              </button>
                              <button
                                className="track"
                                aria-label={s + ": " + count}
                                onClick={() => go("deals", s)}
                              >
                                <div
                                  style={{
                                    width:
                                      Math.max(
                                        2,
                                        (count /
                                          Math.max(
                                            1,
                                            ...stagesShown.map(
                                              (v: string) =>
                                                deals.filter(
                                                  (r) => r.data.status === v,
                                                ).length,
                                            ),
                                          )) *
                                          100,
                                      ) + "%",
                                  }}
                                />
                              </button>
                              <b>{count}</b>
                            </div>
                          );
                        })}
                      </div>
                      <div className="panel-foot">
                        Конверсия в завершённые сделки{" "}
                        <strong>
                          {deals.length
                            ? Math.round(
                                (deals.filter(
                                  (r) => r.data.status === "Успешно завершена",
                                ).length /
                                  deals.length) *
                                  100,
                              )
                            : 0}
                          %
                        </strong>
                      </div>
                    </article>
                    <article className="panel">
                      <div className="panel-head">
                        <h2>
                          Фокус на сегодня{" "}
                          <span className="count">{focus.length}</span>
                        </h2>
                        <button
                          className="link"
                          onClick={() => go("tasks", "Сегодня")}
                        >
                          Все задачи
                        </button>
                      </div>
                      {focus.slice(0, 4).map((r) => (
                        <div className="task-row" key={r.id}>
                          <button
                            aria-label="Выполнить задачу"
                            className="check"
                            onClick={() =>
                              act({
                                action: "update",
                                id: r.id,
                                version: r.version,
                                data: { ...r.data, status: "Выполнена" },
                              })
                            }
                          />
                          <button
                            className="task-text"
                            onClick={() => detail(r)}
                          >
                            {r.data.title}
                            <small
                              className={
                                r.data.due.slice(0, 10) < today()
                                  ? "overdue"
                                  : ""
                              }
                            >
                              {day(r.data.due)} · {r.data.due.slice(11, 16)} ·{" "}
                              {clientName(r)}
                            </small>
                          </button>
                        </div>
                      ))}
                      {!focus.length && (
                        <div className="empty">Все задачи выполнены</div>
                      )}
                      <div className="panel-foot">
                        <button
                          className="link"
                          onClick={() => go("tasks", "Просрочены")}
                        >
                          Просрочено:{" "}
                          {
                            focus.filter(
                              (r) => r.data.due.slice(0, 10) < today(),
                            ).length
                          }
                        </button>
                        <button className="link" onClick={() => edit("task")}>
                          + Добавить задачу
                        </button>
                      </div>
                    </article>
                  </div>
                  <article className="panel">
                    <div className="panel-head">
                      <h2>Ближайшие путешествия</h2>
                      <div className="inline-actions">
                        <button
                          className="link"
                          onClick={() => go("bookings", "Ближайшие вылеты")}
                        >
                          Вылеты
                        </button>
                        <button
                          className="link"
                          onClick={() => go("bookings", "Возвращения")}
                        >
                          Возвращения →
                        </button>
                      </div>
                    </div>
                    {table("booking", upcoming.slice(0, 4))}
                  </article>
                  <article className="panel spaced">
                    <div className="panel-head">
                      <h2>Результаты менеджеров</h2>
                      <button className="link" onClick={() => go("reports")}>
                        Подробный отчёт →
                      </button>
                    </div>
                    {rt(perf(bookings, deals))}
                  </article>
                </>
              )}
              {tab === "clients" && (
                <article className="panel">
                  {table("client", filtered("client"))}
                </article>
              )}
              {tab === "deals" &&
                (view === "table" ? (
                  <article className="panel">
                    {table("deal", filtered("deal"))}
                  </article>
                ) : (
                  <div className="board">
                    {[
                      ...new Set([
                        ...routeStages(product || "Туры", state.stages),
                        ...filtered("deal").map((r) => r.data.status),
                      ]),
                    ].map((s: string, i: number) => (
                      <section
                        className="kanban-column"
                        key={s}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          const r = find(e.dataTransfer.getData("text/plain"));
                          if (r) {
                            if (lost.includes(s)) {
                              setModal({
                                type: "reject",
                                record: r,
                                status: s,
                              });
                              return;
                            }
                            act({
                              action: "stage",
                              id: r.id,
                              version: r.version,
                              status: s,
                            });
                          }
                        }}
                      >
                        <div className="column-title">
                          <span
                            style={{
                              background: [
                                "#8396b0",
                                "#668fb0",
                                "#b69a60",
                                "#8c85aa",
                                "#5f9295",
                                "#40648c",
                                "#779782",
                                "#c98787",
                              ][i % 8],
                            }}
                          />
                          {s}
                          <b>
                            {
                              filtered("deal").filter(
                                (r) => r.data.status === s,
                              ).length
                            }
                          </b>
                        </div>
                        {filtered("deal")
                          .filter((r) => r.data.status === s)
                          .map((r) => (
                            <article
                              draggable
                              onDragStart={(e) =>
                                e.dataTransfer.setData("text/plain", r.id)
                              }
                              className="deal-card"
                              key={r.id}
                            >
                              <button onClick={() => detail(r)}>
                                <span className="card-country">
                                  {r.data.destination}
                                </span>
                                <h3>{clientName(r)}</h3>
                                <p>
                                  {day(r.data.start)} — {day(r.data.end)} ·{" "}
                                  {r.data.nights} ночей
                                </p>
                                <strong>
                                  {money(r.data.budget, r.data.currency)}
                                </strong>
                                <div className="card-bottom">
                                  <span>{person(r.owner).split(" ")[0]}</span>
                                  <small
                                    className={
                                      r.data.nextContact?.slice(0, 10) < today()
                                        ? "overdue"
                                        : ""
                                    }
                                  >
                                    {r.data.nextContact
                                      ? day(r.data.nextContact)
                                      : "Нет контакта"}
                                  </small>
                                </div>
                              </button>
                            </article>
                          ))}
                        <button
                          className="add-card"
                          onClick={() => edit("deal")}
                        >
                          + Новая заявка
                        </button>
                      </section>
                    ))}
                  </div>
                ))}
              {tab === "options" && (
                <>
                  <div className="selection-bar">
                    <span>
                      {filtered("option").length} вариантов · выбрано{" "}
                      {selected.length}
                    </span>
                    <button
                      className="secondary"
                      disabled={!selected.length}
                      onClick={() => setModal({ type: "compare" })}
                    >
                      Сравнить и распечатать
                    </button>
                  </div>
                  <div className="tour-grid">
                    {filtered("option").map((r) => (
                      <article className="tour-card" key={r.id}>
                        <div className="tour-cover">
                          <Compass size={38} />
                          <span>
                            {r.data.country}
                            <small>{r.data.resort}</small>
                          </span>
                          <label className="tour-select">
                            <input
                              aria-label={"Сравнить " + r.data.hotel}
                              type="checkbox"
                              checked={selected.includes(r.id)}
                              onChange={(e) =>
                                setSelected(
                                  e.target.checked
                                    ? [...selected, r.id]
                                    : selected.filter((id) => id !== r.id),
                                )
                              }
                            />
                          </label>
                        </div>
                        <div className="tour-body">
                          <span className="stars">
                            {"★".repeat(Number(r.data.category))}
                          </span>
                          <button onClick={() => detail(r)}>
                            <h2>{r.data.hotel}</h2>
                          </button>
                          <p>{clientName(r)}</p>
                          <div className="tour-meta">
                            <span>
                              {day(r.data.start)} — {day(r.data.end)}
                            </span>
                            <span>
                              {r.data.nights} ночей · {r.data.meal}
                            </span>
                            <span>{r.data.flight}</span>
                          </div>
                          <div className="tour-price">
                            <strong>
                              {money(r.data.price, r.data.currency)}
                            </strong>
                            <small>за всех туристов</small>
                          </div>
                          <div className="inline-actions">
                            <button
                              className="primary"
                              disabled={busy}
                              onClick={async () => {
                                const b = await act(
                                  {
                                    action: "book",
                                    id: r.id,
                                    version: r.version,
                                  },
                                  "Бронирование создано",
                                );
                                if (b) detail(b);
                              }}
                            >
                              Выбрать тур
                            </button>
                            <button
                              className="link"
                              onClick={() => edit("option", r)}
                            >
                              Изменить
                            </button>
                          </div>
                          <small
                            className={
                              r.data.validUntil < today() ? "overdue" : ""
                            }
                          >
                            Актуально до {day(r.data.validUntil)}
                          </small>
                        </div>
                      </article>
                    ))}
                  </div>
                  {!filtered("option").length && (
                    <div className="empty">Добавьте первый вариант тура</div>
                  )}
                </>
              )}
              {["bookings", "payments", "reports"].includes(tab) &&
                siteBookings.length > 0 && (
                  <article className="panel spaced">
                    <div className="panel-head">
                      <h2>Заказы сайта · {siteBookings.length}</h2>
                    </div>
                    <p className="inset-note">
                      Подтверждено и оплачено на стенде ·{" "}
                      {money(
                        siteBookings
                          .filter(
                            (r) =>
                              r.web.payment === "paid" &&
                              r.web.status === "confirmed",
                          )
                          .reduce((n, r) => n + r.web.amount, 0),
                      )}
                      . Учитываются отдельно от ручных бронирований CRM.
                    </p>
                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>ЗАКАЗ</th>
                            <th>БРОНЬ</th>
                            <th>ОПЛАТА</th>
                            <th>ИТОГ</th>
                          </tr>
                        </thead>
                        <tbody>
                          {siteBookings.map((r) => (
                            <tr key={r.id}>
                              <td>
                                <button
                                  className="cell-link"
                                  onClick={() => detail(r)}
                                >
                                  <b>{r.data.reference}</b>
                                  <small>
                                    {r.data.customer} · {r.data.product}
                                  </small>
                                </button>
                              </td>
                              <td>
                                {
                                  (
                                    {
                                      pending: "Ожидает",
                                      confirmed: "Подтверждена",
                                      cancelled: "Отменена",
                                      rejected: "Отказ",
                                      price_changed: "Согласование цены",
                                    } as Record<string, string>
                                  )[r.web.status]
                                }
                              </td>
                              <td>
                                {
                                  (
                                    {
                                      none: "Не оплачено",
                                      paid: "Оплачено",
                                      unpaid: "Ожидается",
                                      processing: "Обработка",
                                      declined: "Отклонена",
                                      refund_requested: "Запрошен возврат",
                                      refunded: "Возвращено",
                                    } as Record<string, string>
                                  )[r.web.payment]
                                }
                              </td>
                              <td>{money(r.web.amount)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </article>
                )}
              {tab === "bookings" && (
                <article className="panel">
                  {table("booking", filtered("booking"))}
                </article>
              )}
              {tab === "payments" && (
                <>
                  <div className="stats">
                    {[
                      ["Ожидаем от клиентов", totals.balance],
                      ["Плановый доход", totals.planned],
                      ["Фактический доход", totals.actual],
                      [
                        "Оплата поставщикам",
                        rb.reduce(
                          (s, r) =>
                            s + finance(r.data).supplierBalance * r.data.rate,
                          0,
                        ),
                      ],
                    ].map(([label, value]) => (
                      <article className="stat" key={String(label)}>
                        <div>{label}</div>
                        <strong>{money(Number(value))}</strong>
                        <small>В базовой валюте · BYN</small>
                      </article>
                    ))}
                  </div>
                  <p className="period-note">
                    Период — дата создания бронирования. Фактический доход
                    признаётся по завершённым поездкам с учётом неоплаченной
                    стоимости поставщика.
                  </p>
                  <article className="panel">
                    <div className="panel-head">
                      <h2>Ожидаемые оплаты</h2>
                    </div>
                    {table(
                      "booking",
                      rb.filter((r) => finance(r.data).balance > 0),
                    )}
                  </article>
                  <article className="panel spaced">
                    <div className="panel-head">
                      <h2>История платежей</h2>
                      <span>{payments.length} операций</span>
                    </div>
                    {rt(
                      payments.map((p) => ({
                        Дата: day(p.date),
                        Клиент: clientName(p.booking),
                        Бронирование: p.booking.data.number,
                        Операция: p.type,
                        Сумма: money(p.amount, p.currency),
                        Курс: p.rate,
                        Статус: p.status,
                      })),
                    )}
                  </article>
                </>
              )}
              {tab === "tasks" &&
                (view === "calendar" ? (
                  <article className="panel">
                    <div className="panel-head">
                      <h2>Календарь задач</h2>
                      <input
                        aria-label="Месяц"
                        type="month"
                        value={month}
                        onChange={(e) => setMonth(e.target.value)}
                      />
                    </div>
                    <div className="calendar">
                      {Array.from(
                        {
                          length: new Date(
                            Number(month.slice(0, 4)),
                            Number(month.slice(5)),
                            0,
                          ).getDate(),
                        },
                        (_, i) => {
                          const date =
                            month + "-" + String(i + 1).padStart(2, "0");
                          return (
                            <div
                              className={
                                "calendar-day " +
                                (date === today() ? "today" : "")
                              }
                              key={date}
                            >
                              <b>{i + 1}</b>
                              <small>
                                {new Date(
                                  date + "T12:00:00",
                                ).toLocaleDateString("ru-RU", {
                                  weekday: "short",
                                })}
                              </small>
                              {filtered("task")
                                .filter((r) => r.data.due.slice(0, 10) === date)
                                .map((r) => (
                                  <button key={r.id} onClick={() => detail(r)}>
                                    {r.data.due.slice(11, 16)} {r.data.title}
                                  </button>
                                ))}
                            </div>
                          );
                        },
                      )}
                    </div>
                  </article>
                ) : (
                  <article className="panel">
                    {table("task", filtered("task"))}
                  </article>
                ))}
              {tab === "reports" && (
                <>
                  <p className="period-note">
                    Период — дата создания заявки / бронирования. Отмены
                    исключены из продаж и дохода. Фактический доход — по
                    завершённым поездкам: поступления минус стоимость поставщика
                    с учётом валютных платежей. Курсы зафиксированы.
                  </p>
                  <div className="stats">
                    {[
                      ["Объём продаж", money(totals.sales)],
                      ["Плановый доход", money(totals.planned)],
                      [
                        "Конверсия заявок",
                        (rd.length
                          ? Math.round(
                              (rd.filter(
                                (r) => r.data.status === "Успешно завершена",
                              ).length /
                                rd.length) *
                                100,
                            )
                          : 0) + "%",
                      ],
                      [
                        "Средний чек",
                        money(
                          totals.sales /
                            Math.max(
                              1,
                              rb.filter((r) => r.data.status !== "Отменено")
                                .length,
                            ),
                        ),
                      ],
                    ].map(([a, b]) => (
                      <article className="stat" key={a}>
                        <div>{a}</div>
                        <strong>{b}</strong>
                      </article>
                    ))}
                  </div>
                  <article className="panel">
                    <div className="panel-head">
                      <h2>Результаты команды</h2>
                      <span>Фактический доход: {money(totals.actual)}</span>
                    </div>
                    {rt(perf(rb, rd))}
                  </article>
                  <div className="dashboard-grid spaced">
                    <article className="panel">
                      <div className="panel-head">
                        <h2>Источники обращений</h2>
                        <button
                          className="link"
                          onClick={() =>
                            csv(
                              [...new Set(rd.map((r) => r.data.source))].map(
                                (s) => ({
                                  Источник: s,
                                  Заявок: rd.filter((r) => r.data.source === s)
                                    .length,
                                  Успешных: rd.filter(
                                    (r) =>
                                      r.data.source === s &&
                                      r.data.status === "Успешно завершена",
                                  ).length,
                                }),
                              ),
                              "Источники",
                            )
                          }
                        >
                          CSV
                        </button>
                      </div>
                      {rt(
                        [...new Set(rd.map((r) => r.data.source))].map((s) => ({
                          Источник: s,
                          Заявок: rd.filter((r) => r.data.source === s).length,
                          Успешных: rd.filter(
                            (r) =>
                              r.data.source === s &&
                              r.data.status === "Успешно завершена",
                          ).length,
                        })),
                      )}
                    </article>
                    <article className="panel">
                      <div className="panel-head">
                        <h2>Причины отказов</h2>
                      </div>
                      {rt(
                        [
                          ...new Set(
                            rd
                              .filter((r) => r.data.status === "Отказ")
                              .map((r) => r.data.reason),
                          ),
                        ].map((s) => ({
                          Причина: s,
                          Количество: rd.filter(
                            (r) =>
                              r.data.status === "Отказ" && r.data.reason === s,
                          ).length,
                        })),
                      )}
                    </article>
                  </div>
                </>
              )}
              {tab === "settings" && (
                <>
                  <article className="panel">
                    <div className="panel-head">
                      <h2>Команда и доступ</h2>
                      {state.user.role === "Администратор" && (
                        <a className="primary" href="/admin/staff">
                          Доступ сотрудников
                        </a>
                      )}
                    </div>
                    {state.user.role === "Администратор" && (
                      <p className="inset-note">
                        Назначайте роли CRM в разделе «Доступ сотрудников».
                        После первого входа сотрудник появится здесь.
                      </p>
                    )}
                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>СОТРУДНИК</th>
                            <th>РОЛЬ</th>
                            <th>ДОСТУП</th>
                            <th />
                          </tr>
                        </thead>
                        <tbody>
                          {state.users.map((u: any) => (
                            <tr key={u.id}>
                              <td>
                                {u.name}
                                <small>{u.email}</small>
                              </td>
                              <td>{u.role}</td>
                              <td>
                                <Badge>
                                  {u.active ? "Активен" : "Отключён"}
                                </Badge>
                              </td>
                              <td></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </article>
                  <div className="dashboard-grid spaced">
                    <article className="panel">
                      <div className="panel-head">
                        <h2>Этапы воронки</h2>
                        {privileged && (
                          <button
                            className="link"
                            onClick={() => setModal({ type: "stages" })}
                          >
                            Настроить
                          </button>
                        )}
                      </div>
                      <div className="inset-note">
                        {state.stages.map((s: string, i: number) => (
                          <div className="stage-setting" key={s}>
                            <span>{i + 1}</span>
                            {s}
                          </div>
                        ))}
                      </div>
                    </article>
                    <article className="panel">
                      <div className="panel-head">
                        <h2>Интеграции</h2>
                      </div>
                      {[
                        "Сайт агентства",
                        "Электронная почта",
                        "Мессенджеры",
                      ].map((x) => (
                        <div className="integration" key={x}>
                          <span>{x}</span>
                          <Badge>
                            {x === "Сайт агентства"
                              ? "Подключено"
                              : "По настройкам сайта"}
                          </Badge>
                        </div>
                      ))}
                      <p className="inset-note">
                        Новые заявки и брони сайта поступают автоматически.
                        Внешние каналы требуют проверки доступа.
                      </p>
                    </article>
                  </div>
                  <article className="panel">
                    <div className="panel-head">
                      <h2>Журнал изменений</h2>
                      <button
                        className="link"
                        onClick={() =>
                          csv(
                            state.audit.map((a: any) => ({
                              Дата: a.date,
                              Сотрудник: a.actor,
                              Действие: a.action,
                              Подробности: a.details,
                            })),
                            "Журнал",
                          )
                        }
                      >
                        Экспорт CSV
                      </button>
                    </div>
                    {rt(
                      state.audit.map((a: any) => ({
                        Дата: new Date(a.date).toLocaleString("ru-RU"),
                        Сотрудник: a.actor,
                        Действие: a.action,
                        Подробности: a.details,
                      })),
                    )}
                  </article>
                </>
              )}
            </>
          )}
        </section>
      </main>
      {toast && (
        <div className="toast" role="status">
          <Check size={17} />
          {toast}
        </div>
      )}
      <RecordDialog
        {...{
          state,
          modal,
          setModal,
          error,
          setError,
          busy,
          setBusy,
          act,
          load,
          detail,
          edit,
          find,
          person,
          clientName,
          title,
          selected,
          setSelected,
          setToast,
        }}
      />
    </div>
  );
}
