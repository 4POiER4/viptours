"use client";
import { useEffect, useState, useMemo, useRef } from "react";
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
  TicketPercent,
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
import { Dashboard } from "./dashboard";
import { SettingsPanel } from "./office";
import { steps, reminders, getFlow } from "./rules";
import { lost } from "./products";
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
  "Промокоды",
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
  "coupons",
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
  TicketPercent,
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
    if (/^[\p{White_Space}\p{Cf}]*[=+@-]|^[\t\r\n]/u.test(s)) s = "'" + s;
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
      ? [
          "home",
          "ads",
          "outreach",
          "notes",
          "insights",
          "tasks",
          "coupons",
        ].includes(key)
      : state.user?.role === "Менеджер"
        ? !["import", "ads", "outreach", "settings", "coupons"].includes(key)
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
  const directory = useRef({ q: "", page: 0 }),
    latest = useRef(0);
  async function load() {
    const n = ++latest.current;
    const params = new URLSearchParams({
      q: directory.current.q,
      page: String(directory.current.page),
    });
    const res = await fetch("/api/crm?" + params, { cache: "no-store" });
    const data: any = await res.json();
    if (!res.ok) {
      setAuth(res.status);
      throw new Error(data.error);
    }
    if (n !== latest.current) return data;
    setAuth(0);
    setState(data);
    if (data.user.role === "Маркетолог")
      setTab((t) =>
        [
          "home",
          "ads",
          "outreach",
          "notes",
          "insights",
          "tasks",
          "coupons",
        ].includes(t)
          ? t
          : "ads",
      );
    return data;
  }
  useEffect(() => {
    load()
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
    const sync = () => load().catch(() => {});
    const timer = setInterval(() => {
      if (!document.hidden) void sync();
    }, 60000);
    window.addEventListener("focus", sync);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", sync);
    };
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
  function browse(q: string, page = 0) {
    directory.current = { q, page };
    load().catch((e) => setError(String(e)));
  }
  function go(t: string, s = "", p = "", manager = "") {
    if (directory.current.q || directory.current.page) browse("");
    setTab(t);
    setProduct(p);
    location.hash = t;
    setStatus(s);
    setSearch("");
    setOwner(manager);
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
    if (!find(r.id) && r.kind === "client") browse(r.name || r.data.name);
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
  const privileged = !marketing && state.user?.role !== "Менеджер",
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
  );
  const alerts = useMemo(() => {
    const list: any[] = [],
      now = today(),
      soon = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    for (const thread of state.waiting || [])
      list.push({
        inbox: true,
        text:
          (Date.now() - Date.parse(thread.at) >
          60000 * (getFlow(state.rules, "Обращения")?.minutes || 60)
            ? "Просрочен ответ в чате"
            : "Сообщение без ответа") +
          " · " +
          new Date(thread.at).toLocaleString("ru-RU"),
      });
    for (const v of state.dates || [])
      for (const text of reminders({ ...v, data: v }, state.rules, now))
        list.push({ r: v, text });
    for (const r of records) {
      if (r.kind !== "client")
        for (const text of reminders(r, state.rules, now))
          list.push({ r, text });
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
  }, [records, state.documents, state.rules, state.dates]);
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
        filtered(kind)
          .filter((r) => kind !== "client" || state.clientIds.includes(r.id))
          .map((r) => ({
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
          onClick={() => go("home")}
          aria-label="VIP TOURS — главная"
        >
          <i className="brand-logo" aria-hidden="true" />
          <span>
            VIP TOURS<small>travel / CRM</small>
          </span>
        </button>

        <nav>
          {[0, 9, 2, 1, 6, 10, 3, 4, 5, 12, 13, 15, 7, 14, 11, 8].map((i) => {
            const m = menus[i];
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
                  if (a.inbox) go("inbox");
                  else detail(a.r);
                  setNotify(false);
                }}
              >
                {a.text}
                <small>{a.inbox ? "Входящие" : clientName(a.r)}</small>
              </button>
            ))}
            {!alerts.length && (
              <div className="empty">Нет новых напоминаний</div>
            )}
          </div>
        )}
        <section className="page">
          {tab !== "home" && (
            <div className="heading heading-row">
              <div>
                <div className="eyebrow">
                  VIP TOURS /{" "}
                  {keys.indexOf(tab) === 0
                    ? "ОБЗОР"
                    : menus[keys.indexOf(tab)].toUpperCase()}
                </div>
                <h1>
                  {keys.indexOf(tab) === 0
                    ? "Рабочий стол"
                    : menus[keys.indexOf(tab)]}
                </h1>
                <p>
                  {keys.indexOf(tab) === 0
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
                {keys.indexOf(tab) === 0 ? (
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
                {[
                  "clients",
                  "options",
                  "bookings",
                  "payments",
                  "tasks",
                ].includes(tab) && (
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
          )}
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
                      {state.catalog.products.map((v: string) => (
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
                            ...steps(
                              product || "Туры",
                              state.stages,
                              state.rules,
                            ),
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
                <Dashboard
                  {...{
                    state,
                    go,
                    detail,
                    person,
                    active,
                    tasks,
                    bookings,
                    deals,
                    edit,
                  }}
                  calendar={() => {
                    go("tasks");
                    setView("calendar");
                  }}
                />
              )}
              {tab === "clients" && (
                <article className="panel">
                  <div className="panel-head">
                    <form
                      className="inline-actions"
                      onSubmit={(e) => {
                        e.preventDefault();
                        setSearch("");
                        browse(
                          String(new FormData(e.currentTarget).get("q") || ""),
                        );
                      }}
                    >
                      <input
                        name="q"
                        placeholder="Поиск по всей базе"
                        defaultValue={directory.current.q}
                      />
                      <button className="secondary">Найти</button>
                    </form>
                    <span>
                      Найдено {state.count} · стр. {state.page + 1}
                    </span>
                    <div className="inline-actions">
                      <button
                        className="link"
                        disabled={!state.page}
                        onClick={() =>
                          browse(directory.current.q, state.page - 1)
                        }
                      >
                        Назад
                      </button>
                      <button
                        className="link"
                        disabled={(state.page + 1) * 200 >= state.count}
                        onClick={() =>
                          browse(directory.current.q, state.page + 1)
                        }
                      >
                        Дальше
                      </button>
                    </div>
                  </div>
                  {table(
                    "client",
                    filtered("client").filter((r) =>
                      state.clientIds.includes(r.id),
                    ),
                  )}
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
                        ...steps(product || "Туры", state.stages, state.rules),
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
              {["payments", "reports"].includes(tab) &&
                deals.some((v) => v.data.serviceAccount) && (
                  <div className="crm-tools spaced">
                    <article className="panel">
                      <h2>Расчёты по услугам</h2>
                      {deals
                        .filter((v) => v.data.serviceAccount && matches(v))
                        .map((v) => (
                          <button
                            className="thread"
                            key={v.id}
                            onClick={() => detail(v)}
                          >
                            <strong>
                              {v.data.product} · {v.data.destination} ·{" "}
                              {clientName(v)}
                            </strong>
                            <span>
                              Получено{" "}
                              {money(
                                v.data.serviceAccount.paid *
                                  v.data.serviceAccount.rate,
                              )}{" "}
                              · остаток{" "}
                              {money(
                                v.data.serviceAccount.balance *
                                  v.data.serviceAccount.rate,
                              )}{" "}
                              · возвраты{" "}
                              {money(
                                v.data.serviceAccount.returned *
                                  v.data.serviceAccount.rate,
                              )}
                            </span>
                          </button>
                        ))}
                    </article>
                  </div>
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
              {tab === "tasks" && (
                <div className="crm-tools spaced">
                  <article className="panel">
                    <h2>Календарь компании</h2>
                    {state.calendar.length ? (
                      state.calendar
                        .filter((v: any) => !owner || owner === v.owner)
                        .map((v: any) => (
                          <p key={v.id}>
                            {v.due.replace("T", " ")} · {v.title} ·{" "}
                            {person(v.owner)}
                          </p>
                        ))
                    ) : (
                      <p>Общих событий пока нет.</p>
                    )}
                  </article>
                </div>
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
                              {state.calendar
                                .filter(
                                  (v: any) =>
                                    !find(v.id) &&
                                    v.due.startsWith(date) &&
                                    (!owner || owner === v.owner),
                                )
                                .map((v: any) => (
                                  <small key={v.id}>
                                    {v.due.slice(11, 16)} · {v.title}
                                  </small>
                                ))}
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
                    <SettingsPanel state={state} load={load} />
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
