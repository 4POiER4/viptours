"use client";
import { useEffect, useState, type FormEvent } from "react";
import { Outreach } from "./office";
import { channels } from "./products";
import { Insights } from "./insights";
import { money } from "./model";

type Props = {
  state: any;
  tab: string;
  detail: (r: any) => void;
  load: () => Promise<unknown>;
};
export async function work(body?: object, path = "/api/crm/work") {
  const response = await fetch(path, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const value = (await response.json()) as any;
  if (!response.ok || value.error)
    throw new Error(value.error || "Ошибка сохранения");
  return value;
}
export function csvRows(text: string) {
  const delim = text.split(/\r?\n/)[0].includes(";") ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [],
    field = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && c === delim) {
      row.push(field);
      field = "";
    } else if (!quoted && c === "\n") {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = "";
    } else if (c !== "\r") field += c;
  }
  if (quoted) throw new Error("Проверьте кавычки CSV");
  if (field || row.length) rows.push([...row, field]);
  return rows;
}
import { Importer } from "./importer";
export function Panels({ state, tab, detail, load }: Props) {
  const { products, sources }: { products: string[]; sources: string[] } =
    state.catalog;
  const [data, setData] = useState<any>();
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [ok, setOk] = useState("");
  const [selected, setSelected] = useState("");
  const [ad, setAd] = useState<any>({});
  const [metrics, setMetrics] = useState<any[]>([]);
  const [draft, setDraft] = useState("");
  const [criteria, choose] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState("");
  const head = ["Администратор", "Руководитель"].includes(state.user.role);
  const managers = state.users.filter((s: any) => s.role === "Менеджер");
  useEffect(() => {
    let cancel = false;
    async function fetchState() {
      try {
        const res = await work();
        if (!cancel) {
          setData(res);
          setNote(res.note);
          setDraft(res.draft?.message ?? "");
        }
      } catch (e) {
        if (!cancel) setError(String(e));
      }
    }
    void fetchState();
    const t =
      tab === "inbox"
        ? setInterval(() => {
            if (!document.hidden) void fetchState();
          }, 10000)
        : null;
    return () => {
      cancel = true;
      if (t) clearInterval(t);
    };
  }, [tab]);
  async function run(fn: () => Promise<unknown>, message = "Сохранено") {
    setBusy(true);
    setError("");
    setOk("");
    try {
      await fn();
      setData(await work());
      await load();
      setOk(message);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось сохранить");
    } finally {
      setBusy(false);
    }
  }
  const form = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    return Object.fromEntries(new FormData(e.currentTarget));
  };
  if (!data) return <p role="status">{error || "Загрузка…"}</p>;
  const groups = new Map<string, any[]>();
  for (const m of data.messages) {
    if (!groups.has(m.conversation)) groups.set(m.conversation, []);
    groups.get(m.conversation)!.push(m);
  }
  const messages = groups.get(selected) ?? Array.from(groups.values())[0] ?? [];
  const first = messages[0];
  return (
    <div className="crm-tools">
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {ok && (
        <p className="crm-success" role="status">
          {ok}
        </p>
      )}
      {tab === "insights" && (
        <Insights state={state} data={data} detail={detail} />
      )}
      {tab === "notes" && (
        <article className="panel">
          <h2>Личные заметки</h2>
          <p>
            Доступны только вам. Для общих записей используйте карточку клиента.
          </p>
          <textarea
            rows={12}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={10000}
          />
          <button
            className="primary"
            disabled={busy}
            onClick={() => run(() => work({ action: "note", body: note }))}
          >
            Сохранить заметки
          </button>
        </article>
      )}
      {tab === "inbox" && (
        <>
          <div className="crm-columns">
            <article className="panel">
              <h2>Переписка · {groups.size}</h2>
              {!first && <p>Пока нет доступных диалогов.</p>}
              {Array.from(groups).map(([k, list]) => (
                <button
                  key={k}
                  className={
                    "thread " + (k === first?.conversation ? "picked" : "")
                  }
                  onClick={() => setSelected(k)}
                >
                  <strong>
                    {list[0].channel === "site" ? "Сайт" : list[0].channel} ·{" "}
                    {new Date(list[0].at).toLocaleString("ru-RU")}
                  </strong>
                  <span>{list[0].body.slice(0, 85)}</span>
                </button>
              ))}
            </article>
            {first && (
              <article className="panel" key={first.conversation}>
                <h2>Диалог</h2>
                {head && (
                  <form
                    className="crm-fields"
                    onSubmit={(e) => {
                      const values = form(e);
                      void run(() =>
                        work({ action: "assign", thread: first.id, ...values }),
                      );
                    }}
                  >
                    <label>
                      Ответственный
                      <select
                        name="owner"
                        defaultValue={first.owner || "owner"}
                      >
                        {state.users
                          .filter((u: any) => u.role !== "Маркетолог")
                          .map((u: any) => (
                            <option value={u.id} key={u.id}>
                              {u.name}
                            </option>
                          ))}
                      </select>
                    </label>
                    <label>
                      Клиент
                      <select name="client" defaultValue={first.client || ""}>
                        <option value="">Не связан</option>
                        {state.records
                          .filter((r: any) => r.kind === "client")
                          .map((r: any) => (
                            <option value={r.id} key={r.id}>
                              {r.data.name}
                            </option>
                          ))}
                      </select>
                    </label>
                    <button className="secondary" disabled={busy}>
                      Назначить
                    </button>
                  </form>
                )}
                {first.firstReply && (
                  <small>
                    Первый ответ ·{" "}
                    {new Date(first.firstReply).toLocaleString("ru-RU")}
                  </small>
                )}
                {messages
                  .slice()
                  .reverse()
                  .map((m: any) => (
                    <div className="thread" key={m.id}>
                      <strong>
                        {m.state === "reply"
                          ? "Менеджер"
                          : m.state === "bot"
                            ? "Помощник"
                            : m.state === "end"
                              ? "Система"
                              : "Посетитель"}
                      </strong>
                      <p>{m.body}</p>
                    </div>
                  ))}
                {first.state !== "end" && (
                  <form
                    onSubmit={(e) => {
                      const f = e.currentTarget,
                        values = form(e),
                        action = (
                          (e.nativeEvent as SubmitEvent)
                            .submitter as HTMLButtonElement
                        )?.value;
                      void run(async () => {
                        await work(
                          { action, id: first.id, ...values },
                          "/api/admin/messages",
                        );
                        f.reset();
                      });
                    }}
                  >
                    {state.rules.templates.length > 0 && (
                      <select
                        aria-label="Шаблон ответа"
                        onChange={(e) => {
                          const el = e.target.form?.querySelector("textarea");
                          if (el) el.value = e.target.value;
                        }}
                      >
                        <option value="">Шаблон ответа</option>
                        {state.rules.templates.map((t: string) => (
                          <option key={t}>{t}</option>
                        ))}
                      </select>
                    )}
                    {first.channel !== "comment" && (
                      <textarea
                        rows={3}
                        name="body"
                        placeholder="Ответ сотрудника"
                        maxLength={900}
                      />
                    )}
                    <div className="inline-actions">
                      {first.channel !== "comment" && (
                        <button
                          value="reply"
                          className="primary"
                          disabled={busy}
                        >
                          Ответить
                        </button>
                      )}
                      <button
                        value="close"
                        className="secondary"
                        disabled={busy}
                      >
                        Завершить диалог
                      </button>
                    </div>
                  </form>
                )}
              </article>
            )}
          </div>
          <article className="panel">
            <h2>Обращения с сайта</h2>
            {state.records
              .filter((r: any) => r.data.reference)
              .map((r: any) => (
                <button className="thread" key={r.id} onClick={() => detail(r)}>
                  <strong>
                    {r.data.reference} · {r.data.product} · {r.data.customer}
                  </strong>
                  <span>
                    {r.data.destination} ·{" "}
                    {r.data.review ? "На проверку" : r.data.status}
                  </span>
                </button>
              ))}
          </article>
        </>
      )}
      {tab === "import" && (
        <>
          <Importer load={load} />
          {data.batches.length > 0 && (
            <>
              <article className="panel">
                <h2>Партии загрузки</h2>
                {data.batches.map((r: any) => (
                  <div className="thread" key={r.batch + r.result}>
                    <span>
                      {r.source} · {r.result} · {r.count}
                    </span>
                    {r.result === "Добавлено" && (
                      <button
                        disabled={busy}
                        className="secondary"
                        onClick={() => {
                          if (
                            confirm(
                              "Отменить партию? Изменённые и связанные карточки сохранятся.",
                            )
                          )
                            void run(() =>
                              work({ action: "undo", batch: r.batch }),
                            );
                        }}
                      >
                        Отменить партию
                      </button>
                    )}
                  </div>
                ))}
              </article>
            </>
          )}
        </>
      )}
      {tab === "ads" && (
        <>
          {head && (
            <article className="panel">
              <h2>Распределение заявок</h2>
              <p>
                Снимите все направления для временной паузы. Неизвестные метки
                остаются у администратора.
              </p>
              {managers.map((m: any) => (
                <form
                  key={m.id}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const p = new FormData(e.currentTarget).getAll("product");
                    void run(() =>
                      work({ action: "routing", manager: m.id, products: p }),
                    );
                  }}
                >
                  <strong>{m.name}</strong>
                  <div className="inline-actions">
                    {products.map((p) => (
                      <label key={p}>
                        <input
                          type="checkbox"
                          name="product"
                          value={p}
                          defaultChecked={
                            !data.routing[m.id] ||
                            data.routing[m.id].includes(p)
                          }
                        />{" "}
                        {p}
                      </label>
                    ))}
                    <button className="secondary" disabled={busy}>
                      Обновить
                    </button>
                  </div>
                </form>
              ))}
            </article>
          )}
          <article className="panel">
            <h2>{ad.id ? "Изменить объявление" : "Новое объявление"}</h2>
            {!managers.length && (
              <p>
                Для распределения нужен активный менеджер CRM. После приглашения
                сотрудник должен войти в CRM.
              </p>
            )}
            <form
              className="crm-fields"
              key={ad.id || "new"}
              onSubmit={(e) => {
                const values = form(e);
                void run(async () => {
                  await work({
                    action: "ad",
                    data: {
                      ...Object.fromEntries(
                        Object.entries(values).filter(
                          ([k, v]) =>
                            v !== "" ||
                            !["reach", "plays", "completed", "budget"].includes(
                              k,
                            ),
                        ),
                      ),
                      active: !!values.active,
                    },
                  });
                  setAd({});
                });
              }}
            >
              <label>
                Сегмент
                <select name="segment" defaultValue={ad.segment || ""}>
                  <option value="">Все</option>
                  <option>B2B</option>
                  <option>B2C</option>
                </select>
              </label>
              <label>
                Площадка
                <select
                  name="platform"
                  defaultValue={ad.platform || "Instagram"}
                >
                  {sources.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label>
                Продукт
                <select name="product" defaultValue={ad.product || ""}>
                  <option value="">Любой</option>
                  {products.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label>
                Менеджер
                <select name="manager" required defaultValue={ad.manager}>
                  {managers.map((u: any) => (
                    <option value={u.id} key={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </label>
              {[
                ["id", "ID объявления", "text"],
                ["campaign", "Кампания", "text"],
                ["promo", "Промокод", "text"],
                ["format", "Формат", "text"],
                ["copy", "Текст объявления", "text"],
                ["audience", "Аудитория", "text"],
                ["budget", "Бюджет, BYN", "number"],
                ["reach", "Охват", "number"],
                ["plays", "Просмотры", "number"],
                ["completed", "Досмотры", "number"],
                ["creative", "Ссылка на креатив", "url"],
                ["start", "Начало", "date"],
                ["end", "Окончание", "date"],
                ["spend", "Расход, BYN", "number"],
                ["clicks", "Клики", "number"],
                ["views", "Показы", "number"],
              ].map(([key, label, type]) => (
                <label key={key}>
                  {label}
                  <input
                    required={["id", "campaign"].includes(key)}
                    type={type}
                    name={key}
                    readOnly={key === "id" && !!ad.id}
                    defaultValue={ad[key] ?? ""}
                    step={type === "number" ? "any" : undefined}
                  />
                </label>
              ))}
              <label>
                <input
                  type="checkbox"
                  name="active"
                  defaultChecked={ad.active ?? true}
                />{" "}
                Активно
              </label>
              <button className="primary" disabled={busy || !managers.length}>
                Сохранить объявление
              </button>
              {ad.id && (
                <button
                  type="button"
                  className="secondary"
                  onClick={() => setAd({})}
                >
                  Отменить
                </button>
              )}
            </form>
          </article>
          <article className="panel">
            <h2>Результаты по объявлениям</h2>
            <details>
              <summary>Импорт итогов рекламных кабинетов</summary>
              <p>
                CSV в UTF-8. Заголовки по порядку — id, views, clicks, spend.
                Дополнительно допустимы reach, plays, completed. Одна строка на
                объявление. Укажите накопленные показы, клики и расходы в BYN.
                Импорт заменяет итоговые значения.
              </p>
              <input
                type="file"
                accept=".csv"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  setMetrics([]);
                  setError("");
                  if (!f) return;
                  try {
                    const rows = csvRows(await f.text());
                    if (
                      ![
                        "id,views,clicks,spend",
                        "id,views,clicks,spend,reach,plays,completed",
                      ].includes(
                        rows
                          .shift()
                          ?.map((s) => s.trim().toLowerCase())
                          .join(",") || "",
                      )
                    )
                      throw new Error("Проверьте заголовки таблицы");
                    const parsed = rows
                      .filter((r) => r.some(Boolean))
                      .map(
                        ([
                          id,
                          views,
                          clicks,
                          spend,
                          reach,
                          plays,
                          completed,
                        ]) => {
                          const numbers = [views, clicks, spend].map((v) =>
                            v?.trim() ? Number(v.replace(",", ".")) : NaN,
                          );
                          if (
                            !id ||
                            numbers.some((v) => !Number.isFinite(v) || v < 0)
                          )
                            throw new Error(
                              "Пустые или неверные значения в отчёте",
                            );
                          return {
                            id: id.trim(),
                            reach: reach || undefined,
                            plays: plays || undefined,
                            completed: completed || undefined,
                            views: numbers[0],
                            clicks: numbers[1],
                            spend: numbers[2],
                          };
                        },
                      );
                    setMetrics(parsed);
                  } catch (err) {
                    setError(String(err));
                  }
                }}
              />
              {metrics.length > 0 && (
                <>
                  <p>
                    Объявлений {metrics.length} · расходы{" "}
                    {money(metrics.reduce((n, x) => n + x.spend, 0))}
                  </p>
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await work({ action: "metrics", items: metrics });
                        setMetrics([]);
                      })
                    }
                  >
                    Подтвердить замену итогов
                  </button>
                </>
              )}
            </details>
            <p>
              За весь срок объявления учитываются оплаченные подтверждённые
              брони сайта и завершённые поездки CRM. Период отбирает кампании по
              датам показа. Для прибыли укажите доход и прямые затраты в BYN,
              включая явный ноль.
            </p>
            <div className="crm-fields">
              {Object.entries({
                platform: "Источник",
                manager: "Менеджер",
                product: "Продукт",
                segment: "Сегмент",
                from: "С даты",
                to: "По дату",
              }).map(([k, v]) => (
                <label key={k}>
                  {v}
                  {["from", "to"].includes(k) ? (
                    <input
                      type="date"
                      onChange={(e) =>
                        choose({ ...criteria, [k]: e.target.value })
                      }
                    />
                  ) : (
                    <select
                      onChange={(e) =>
                        choose({ ...criteria, [k]: e.target.value })
                      }
                    >
                      <option value="">Все</option>
                      {[
                        ...new Set<string>(
                          data.ads.map((a: any) => a[k]).filter(Boolean),
                        ),
                      ].map((s) => (
                        <option value={s} key={s}>
                          {k === "manager"
                            ? state.users.find((u: any) => u.id === s)?.name ||
                              "Бывший сотрудник"
                            : s}
                        </option>
                      ))}
                    </select>
                  )}
                </label>
              ))}
            </div>
            <input
              placeholder="Поиск по площадке, кампании или продукту"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
            {data.ads
              .filter(
                (a: any) =>
                  JSON.stringify(a)
                    .toLowerCase()
                    .includes(filter.toLowerCase()) &&
                  Object.entries(criteria).every(
                    ([k, v]) =>
                      !v ||
                      (k === "from"
                        ? !a.end || a.end >= v
                        : k === "to"
                          ? !a.start || a.start <= v
                          : a[k] === v),
                  ),
              )
              .map((a: any) => {
                const t = data.totals.find((row: any) => row.ad === a.id);
                const url =
                  location.origin +
                  "/?utm_source=" +
                  encodeURIComponent(a.platform) +
                  "&utm_campaign=" +
                  encodeURIComponent(a.campaign) +
                  "&ad_id=" +
                  a.id;
                return (
                  <div className="thread" key={a.id}>
                    <strong>
                      {a.platform} · {a.campaign} ·{" "}
                      {a.active ? "Активно" : "Отключено"}
                    </strong>
                    <p>
                      {a.format} · {a.audience || "Без аудитории"} ·{" "}
                      {a.segment || "Все сегменты"} · {a.copy}
                    </p>
                    <p>
                      Бюджет {a.budget == null ? "—" : money(a.budget)} ·
                      расходы {money(a.spend)} · охват {a.reach ?? "—"} · показы{" "}
                      {a.views} · клики {a.clicks} · просмотры {a.plays ?? "—"}{" "}
                      · досмотры {a.completed ?? "—"}
                    </p>
                    <p>
                      Обращения {t?.leads || 0} · уникальные клиенты{" "}
                      {t?.people || 0} · стоимость лида{" "}
                      {t?.people ? money(a.spend / t.people) : "—"} · конверсия{" "}
                      {t?.people
                        ? ((100 * t.buyers) / t.people).toFixed(1) + "%"
                        : "—"}{" "}
                      · продажи {t?.sales || 0} · стоимость продажи{" "}
                      {t?.sales ? money(a.spend / t.sales) : "—"}
                    </p>
                    <p>
                      Оборот {money(t?.revenue || 0)} · комиссия партнёра{" "}
                      {money(t?.fees || 0)} · прибыль после рекламы{" "}
                      {t?.missing
                        ? "нет данных по " + t.missing + " сделкам"
                        : money((t?.margin || 0) - a.spend)}{" "}
                      · ROMI{" "}
                      {a.spend && !t?.missing
                        ? (
                            (((t?.margin || 0) - a.spend) / a.spend) *
                            100
                          ).toFixed(1) + "%"
                        : "—"}
                    </p>
                    {head && (
                      <details>
                        <summary>Исходные сделки</summary>
                        {state.records
                          .filter(
                            (r: any) => r.kind === "deal" && r.data.ad === a.id,
                          )
                          .map((r: any) => (
                            <button
                              className="link"
                              key={r.id}
                              onClick={() => detail(r)}
                            >
                              {r.data.reference || r.data.destination} ·{" "}
                              {r.data.status}
                            </button>
                          ))}
                      </details>
                    )}
                    <a href={url}>{url}</a>
                    {a.creative && (
                      <a href={a.creative} target="_blank" rel="noreferrer">
                        Креатив ↗
                      </a>
                    )}
                    <button className="secondary" onClick={() => setAd(a)}>
                      Изменить
                    </button>
                  </div>
                );
              })}
          </article>
        </>
      )}
      {tab === "outreach" && (
        <>
          <Outreach {...{ state, data, run, busy }} />
          <article className="panel">
            <h2>Черновик рассылки</h2>
            <p>
              Учитываются только явные согласия на выбранный канал. Отправка
              отключена.
            </p>
            <form
              onSubmit={(e) => {
                const vals = form(e);
                void run(() => work({ action: "draft", ...vals }));
              }}
            >
              <div className="crm-fields">
                <label>
                  Канал
                  <select name="channel" defaultValue={data.draft?.channel}>
                    {channels.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Сегмент
                  <select name="segment" defaultValue={data.draft?.segment}>
                    <option>B2C</option>
                    <option>Турагентство</option>
                    <option>Компания</option>
                  </select>
                </label>
                <label>
                  Плановая дата
                  <input
                    name="when"
                    type="datetime-local"
                    defaultValue={data.draft?.when}
                  />
                </label>
              </div>
              <textarea
                required
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                name="message"
                rows={5}
                placeholder="Текст сообщения. Для имени используйте {имя}"
              />
              <p>Предпросмотр · {draft.replaceAll("{имя}", "Анна")}</p>
              <button className="primary" disabled={busy}>
                Сохранить черновик
              </button>
            </form>
            {data.audience.length ? (
              data.audience.map((v: any) => (
                <p key={v.segment + v.channel}>
                  {v.segment} · {v.channel} · согласий {v.total}
                </p>
              ))
            ) : (
              <p>Согласий на рассылку пока нет.</p>
            )}
          </article>
        </>
      )}
      {tab === "coupons" && (
        <>
          <article className="panel">
            <h2>Промокоды сайта</h2>
            {state.user.role === "Администратор" && (
              <a href="/admin/content?section=promotions">
                Управление промокодами →
              </a>
            )}
            {data.coupons.map((v: any) => (
              <p key={v.code}>
                {v.code} · {v.state} · лимит {v.limit}
              </p>
            ))}
          </article>
        </>
      )}
    </div>
  );
}
