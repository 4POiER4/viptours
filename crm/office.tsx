import { browserId } from "@/lib/browser-id";
import { useEffect, useState } from "react";
import { work } from "./panels";
import { getFlow, steps, standard } from "./rules";
import { today, finance, money } from "./model";
import { lost, channels } from "./products";
export const office = (body: object) => work(body, "/api/crm/office");
const lines = (s: string) =>
  s
    .split("\n")
    .map((v) => v.trim())
    .filter(Boolean);
const form = (e: React.FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  return Object.fromEntries(new FormData(e.currentTarget)) as Record<
    string,
    string
  >;
};
export function SettingsPanel({ state, load }: any) {
  const [name, set] = useState("Туры"),
    [msg, show] = useState("");
  const rules = state.rules,
    f = getFlow(rules, name),
    [required, update] = useState(f?.required || []);
  const [fields, edit] = useState(f?.fields.join("\n") || ""),
    [flow, change] = useState(list(name));
  function list(product: string) {
    return steps(product, state.stages, rules)
      .filter(
        (s) => !["Новая заявка", "Успешно завершена", ...lost].includes(s),
      )
      .join("\n");
  }
  return (
    <div className="crm-tools spaced">
      <article className="panel">
        <h2>Продукты и правила обработки</h2>
        <form
          onSubmit={async (e) => {
            const v = form(e);
            try {
              await office({
                action: "settings",
                flow: {
                  name: name || v.name,
                  steps: lines(flow),
                  fields: lines(fields),
                  minutes: v.minutes,
                  required,
                },
                sources: lines(v.sources),
                templates: lines(v.templates),
                days: v.days,
                retention: v.retention,
                conflict: v.conflict,
              });
              await load();
              if (!name) set(v.name);
              show("Правила сохранены");
            } catch (e) {
              show(String(e));
            }
          }}
        >
          <div className="crm-fields">
            <label>
              Направление
              <select
                value={name}
                onChange={(e) => {
                  const n = e.target.value,
                    g = getFlow(rules, n);
                  set(n);
                  edit(g?.fields.join("\n") || "");
                  change(list(n));
                  update(g?.required || []);
                  show("");
                }}
              >
                {state.catalog.products.map((n: string) => (
                  <option key={n}>{n}</option>
                ))}
                <option value="">+ Новый продукт</option>
              </select>
            </label>
            {!name && (
              <label>
                Название
                <input name="name" required maxLength={60} />
              </label>
            )}
            <label>
              Первый ответ, минут
              <input
                type="number"
                name="minutes"
                key={name}
                defaultValue={f?.minutes || 60}
                min={1}
                required
              />
            </label>
            <label>
              При конфликте владельца и рекламы
              <select name="conflict" defaultValue={rules.conflict}>
                <option value="ad">Менеджер рекламы</option>
                <option value="client">Владелец клиента</option>
                <option value="review">Проверка руководителем</option>
              </select>
            </label>
          </div>
          <p>
            По одному пункту в строке. Начальный и конечные этапы добавляются
            автоматически.
          </p>
          <div className="crm-fields">
            <label>
              Этапы
              <textarea
                value={flow}
                onChange={(e) => change(e.target.value)}
                rows={6}
                required
              />
            </label>
            <label>
              Дополнительные поля
              <textarea
                value={fields}
                onChange={(e) => edit(e.target.value)}
                rows={6}
                placeholder="Например, номер полиса"
              />
            </label>
          </div>
          <strong>Обязательные поля при переходе</strong>
          {required.map((v, i) => (
            <div className="crm-fields" key={i}>
              <select
                aria-label="Этап"
                value={v.stage}
                onChange={(e) =>
                  update(
                    required.map((x, j) =>
                      i === j ? { ...v, stage: e.target.value } : x,
                    ),
                  )
                }
              >
                {["Новая заявка", ...lines(flow), "Успешно завершена"].map(
                  (s) => (
                    <option key={s}>{s}</option>
                  ),
                )}
              </select>
              <select
                aria-label="Обязательное поле"
                value={v.field}
                onChange={(e) =>
                  update(
                    required.map((x, j) =>
                      i === j ? { ...v, field: e.target.value } : x,
                    ),
                  )
                }
              >
                {Object.entries(standard).map(([k, s]) => (
                  <option value={k} key={k}>
                    {s}
                  </option>
                ))}
                {lines(fields).map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              <button
                type="button"
                className="link"
                onClick={() => update(required.filter((_, j) => i !== j))}
              >
                Убрать
              </button>
            </div>
          ))}
          <button
            type="button"
            className="secondary"
            onClick={() =>
              update([
                ...required,
                { stage: lines(flow)[0] || "Новая заявка", field: "nextStep" },
              ])
            }
          >
            + Добавить правило
          </button>
          <div className="crm-fields">
            <label>
              Новые источники
              <textarea
                name="sources"
                defaultValue={rules.sources.join("\n")}
              />
            </label>
            <label>
              Шаблоны ответов и рассылок
              <textarea
                name="templates"
                defaultValue={rules.templates.join("\n")}
              />
            </label>
          </div>
          <div className="crm-fields">
            <label>
              Напоминать о датах за дней
              <input
                type="number"
                name="days"
                min={0}
                defaultValue={rules.days}
              />
            </label>
            <label>
              Проверять хранение карточек через дней · 0 выключает
              <input
                type="number"
                name="retention"
                min={0}
                defaultValue={rules.retention}
              />
            </label>
          </div>
          <button className="primary">Сохранить правила</button>
          {msg && <strong role="status">{msg}</strong>}
        </form>
      </article>
    </div>
  );
}
export function Profile({ r, state, load, detail }: any) {
  const [info, set] = useState<any>(),
    [msg, show] = useState("");
  const d = r.data,
    head = state.user.role !== "Менеджер";
  useEffect(() => {
    let alive = true;
    office({ action: "profile", id: r.id })
      .then((v) => {
        if (alive) set(v);
      })
      .catch((e) => show(String(e)));
    return () => {
      alive = false;
    };
  }, [r.id, r.version]);
  async function send(body: object) {
    try {
      await office({ ...body, id: r.id, version: r.version });
      await load();
      set(await office({ action: "profile", id: r.id }));
      show("Сохранено");
    } catch (e) {
      show(String(e));
    }
  }
  const all = state.records.filter((v: any) => v.client === r.id),
    deals = all.filter((v: any) => v.kind === "deal");
  const sales = all.filter(
    (v: any) =>
      (v.kind === "booking" && v.data.status === "Поездка завершена") ||
      (v.web?.payment === "paid" && v.web.status === "confirmed") ||
      (v.data.serviceAccount?.balance === 0 &&
        v.data.status === "Успешно завершена"),
  );
  const lead = sales.filter(
    (v: any) => v.data.start && v.data.start >= v.created.slice(0, 10),
  );
  const days = lead.reduce(
    (s: number, v: any) =>
      s +
      Math.round(
        (Date.parse(v.data.start) - Date.parse(v.created.slice(0, 10))) /
          86400000,
      ),
    0,
  );
  const last = deals[0]?.created || r.created;
  const orgs = state.records.filter(
    (v: any) =>
      v.kind === "client" &&
      (v.data.segment === "B2C") !== (d.segment === "B2C") &&
      !info?.relations.some((x: any) => x.id === v.id),
  );
  return (
    <div className="crm-tools" key={r.id}>
      {msg && <strong role="status">{msg}</strong>}
      <details>
        <summary>Профиль и история покупок · {sales.length}</summary>
        <p>
          Последняя заявка · {deals[0]?.created.slice(0, 10) || "—"} ·{" "}
          {d.channel}
        </p>
        <p>
          Основание · {d.basis || "не указано"} · {d.contacts}
        </p>
        {state.rules.retention > 0 &&
          Date.now() - Date.parse(last) > state.rules.retention * 86400000 && (
            <strong>Проверьте срок хранения и основания обработки</strong>
          )}
        <p>
          Виза до {d.visaUntil || "—"} · полис до {d.policyUntil || "—"} ·
          годовщина {d.anniversary || "—"}
        </p>
        {!!sales.length && (
          <>
            <p>
              Средний чек ·{" "}
              {money(
                sales.reduce(
                  (s: number, v: any) =>
                    s +
                    (v.data.serviceAccount?.gross ??
                      v.web?.amount ??
                      finance(v.data).sales),
                  0,
                ) / sales.length,
              )}{" "}
              · за год{" "}
              {
                sales.filter(
                  (v: any) =>
                    Date.now() - Date.parse(v.created) <= 365 * 86400000,
                ).length
              }{" "}
              · с промокодом {sales.filter((v: any) => v.web?.promo).length}
            </p>
            <p>
              Направления и месяцы поездок ·{" "}
              {sales
                .map((v: any) =>
                  [
                    v.data.destination || v.data.country,
                    v.data.start?.slice(0, 7),
                  ].join(" "),
                )
                .join(", ")}{" "}
              · до выезда в среднем{" "}
              {lead.length ? Math.round(days / lead.length) + " дн." : "—"}
            </p>
          </>
        )}
        <p>
          По подтверждённым оплаченным броням сайта и завершённым поездкам CRM
          на {today()}. Уточнения менеджера · {d.profileCorrection || "—"}
        </p>
        {all
          .filter((v: any) => v.kind === "task")
          .map((v: any) => (
            <button className="link" onClick={() => detail(v)} key={v.id}>
              {v.data.title} · {v.data.due}
            </button>
          ))}
        {info?.messages.map((m: any, i: number) => (
          <p key={i}>
            {m.created_at.slice(0, 10)} · {m.channel} ·{" "}
            {m.state === "reply" ? "Менеджер" : "Чат"} · {m.body}
          </p>
        ))}
        {info?.history.map((m: any, i: number) => (
          <p key={i}>
            {m.created.slice(0, 10)} · {m.channel} · {m.state}
          </p>
        ))}
        {head && (
          <button
            className="secondary"
            onClick={async () => {
              try {
                const data = await office({ action: "export", id: r.id }),
                  a = document.createElement("a");
                a.href = URL.createObjectURL(
                  new Blob([JSON.stringify(data, null, 2)], {
                    type: "application/json",
                  }),
                );
                a.download = "client.json";
                a.click();
                setTimeout(() => URL.revokeObjectURL(a.href), 2000);
              } catch (e) {
                show(String(e));
              }
            }}
          >
            Экспорт карточки и истории
          </button>
        )}
      </details>
      <details>
        <summary>Подтверждённые контакты и связи</summary>
        {["phone", "email", "Telegram", "Instagram"].map((field) => (
          <div className="inline-actions" key={field}>
            <p>
              {field} · {d[field] || d.addresses?.[field] || "—"}{" "}
              {d.verified?.[field] ? "✓ " + d.verified[field].actor : ""}
            </p>
            <button
              className="link"
              onClick={() => {
                const address = ["Telegram", "Instagram"].includes(field)
                  ? prompt("Идентификатор канала", d.addresses?.[field])
                  : undefined;
                if (address === null) return;
                const basis = prompt("Как вы подтвердили контакт?");
                if (basis)
                  void send({ action: "verify", field, basis, address });
              }}
            >
              Подтвердить вручную
            </button>
          </div>
        ))}
        {info?.relations.map((x: any) => (
          <p key={x.id}>
            {x.name} · {x.segment}{" "}
            {head && (
              <button
                className="link"
                onClick={() =>
                  send({ action: "relation", other: x.id, remove: true })
                }
              >
                Снять связь
              </button>
            )}
          </p>
        ))}
        {head && (
          <form
            onSubmit={(e) =>
              send({ action: "relation", other: form(e).other, remove: false })
            }
          >
            <label>
              Связать с{" "}
              {d.segment === "B2C" ? "организацией" : "представителем"}
              <select name="other" required>
                <option value="">Выберите карточку</option>
                {orgs.map((v: any) => (
                  <option key={v.id} value={v.id}>
                    {v.data.name}
                  </option>
                ))}
              </select>
            </label>
            <button className="secondary">Связать</button>
          </form>
        )}
      </details>
      <details>
        <summary>
          Лояльность · {d.level || "Без уровня"} · {d.points || 0} баллов
        </summary>
        {d.ledger?.map((v: any, i: number) => (
          <p key={i}>
            {v.at.slice(0, 10)} · {v.change} · {v.basis} · {v.actor}
          </p>
        ))}
        {head && (
          <form
            onSubmit={(e) => {
              const v = form(e);
              if (confirm("Подтвердить изменение баланса?"))
                void send({ action: "bonus", ...v, amount: Number(v.amount) });
            }}
          >
            <div className="crm-fields">
              <label>
                Уровень
                <input name="level" defaultValue={d.level} required />
              </label>
              <label>
                Начислить или списать
                <input type="number" name="amount" required />
              </label>
              <label>
                Основание
                <input name="basis" required />
              </label>
            </div>
            <button className="secondary">Изменить баллы</button>
          </form>
        )}
        {info?.coupons.map((c: any) => (
          <div className="thread" key={c.code}>
            <strong>{c.code}</strong>
            <p>
              {c.value} {c.mode === "percent" ? "%" : "BYN"} · до {c.ends} ·{" "}
              {c.used ? "Использован" : c.active ? "Включён" : "Отключён"}
            </p>
            {head && !!c.active && !c.used && (
              <button
                className="link"
                onClick={() => send({ action: "disable", code: c.code })}
              >
                Отключить
              </button>
            )}
          </div>
        ))}
        {head && d.segment === "B2C" && (
          <form
            onSubmit={(e) => {
              const terms = form(e);
              if (confirm("Выдать одноразовый купон на указанный контакт?"))
                void send({ action: "coupon", terms });
            }}
          >
            <p>
              Один код на заказ. При отмене и возврате использование
              сохраняется.
            </p>
            <div className="crm-fields">
              <label>
                Скидка
                <input name="value" type="number" required min={1} />
              </label>
              <label>
                Единица
                <select name="mode">
                  <option value="percent">%</option>
                  <option value="fixed">BYN</option>
                </select>
              </label>
              <label>
                От суммы, BYN
                <input type="number" name="minimum" min={0} defaultValue={0} />
              </label>
              <label>
                До даты
                <input type="date" name="ends" required min={today()} />
              </label>
              <label>
                Продукт
                <select name="service">
                  {Object.entries({
                    "": "Любой",
                    tour: "Тур",
                    bus: "Автобус",
                    flight: "Перелёт",
                    visa: "Виза",
                    translation: "Перевод",
                    hotel: "Отель",
                    excursion: "Экскурсия",
                    custom: "Индивидуальный тур",
                  }).map(([k, v]) => (
                    <option value={k} key={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <button className="secondary">Выпустить купон</button>
          </form>
        )}
      </details>
    </div>
  );
}
export function Outreach({ state, data, run, busy }: any) {
  const [body, set] = useState(data.draft?.message || ""),
    [preview, display] = useState<any>();
  const head = state.user.role !== "Маркетолог";
  return (
    <article className="panel">
      <h2>Сценарии и расписание</h2>
      <p>
        Локальная подготовка без отправки. Проверка согласия и частоты
        повторяется при запуске. Для Instagram и Telegram укажите подтверждённый
        идентификатор в профиле.
      </p>
      <form
        onChange={() => display(null)}
        onSubmit={(e) => {
          const v = form(e),
            plan = {
              ...v,
              id: browserId(),
              when: new Date(v.when || Date.now()).toISOString(),
            };
          void run(
            async () =>
              display({
                ...(await office({ action: "preview", data: plan })),
                plan,
              }),
            "Проверка завершена",
          );
        }}
      >
        <div className="crm-fields">
          <label>
            Сценарий
            <select name="trigger">
              {[
                "Акция",
                "День рождения",
                "Годовщина",
                "После поездки",
                "Виза",
                "Полис",
                "Без покупок",
              ].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label>
            Сегмент
            <select name="segment">
              <option>B2C</option>
              <option>Компания</option>
              <option>Турагентство</option>
            </select>
          </label>
          <label>
            Канал
            <select name="channel">
              {channels.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label>
            Интерес из предпочтений
            <input name="interest" />
          </label>
          <label>
            Начать с<input type="datetime-local" name="when" />
          </label>
          <label>
            Перерыв между акциями, дней
            <input type="number" defaultValue={7} min={1} name="interval" />
          </label>
          <label>
            Дней до окончания или после поездки
            <input type="number" defaultValue={7} min={0} name="days" />
          </label>
          {head && (
            <label>
              Личный купон B2C на 30 дней, %
              <input
                name="coupon"
                type="number"
                min={0}
                max={50}
                defaultValue={0}
              />
            </label>
          )}
          <label>
            Ссылка HTTPS
            <input type="url" name="link" />
          </label>
          <label>
            Изображение HTTPS
            <input type="url" name="image" />
          </label>
        </div>
        <label>
          Шаблон
          <select onChange={(e) => set(e.target.value)}>
            <option value="">Свой текст</option>
            {state.rules.templates.map((t: string) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <textarea
          name="message"
          rows={4}
          value={body}
          onChange={(e) => set(e.target.value)}
          required
          placeholder="Здравствуйте, {имя}! Ваш код {купон}"
        />
        <button className="secondary" disabled={busy}>
          Проверить аудиторию и тестовый текст
        </button>
      </form>
      {preview && (
        <div className="thread">
          <strong>Подходят сегодня · {preview.count}</strong>
          <p>
            {body
              .replaceAll("{имя}", "Анна")
              .replaceAll(
                "{купон}",
                Number(preview.plan.coupon) ? "ТЕСТ-КОД" : "—",
              )}{" "}
            {preview.plan.link}
          </p>
          <button
            className="primary"
            disabled={busy}
            onClick={() => {
              if (
                confirm(
                  "Запустить локальную подготовку? Выбранные купоны будут действовать на сайте.",
                )
              )
                void run(async () => {
                  await office({ action: "plan", data: preview.plan });
                  display(null);
                });
            }}
          >
            Подтвердить подготовку
          </button>
        </div>
      )}
      {data.plans.map((p: any) => (
        <div className="thread" key={p.id}>
          <strong>
            {p.trigger} · {p.channel} · {p.segment} ·{" "}
            {new Date(p.when).toLocaleString("ru-RU")}
          </strong>
          <p>{p.message}</p>
          <p>
            {p.active
              ? p.last
                ? "Проверено " + p.last
                : "По расписанию"
              : "Остановлено"}{" "}
            ·{" "}
            {data.letters
              .filter((v: any) => v.campaign === p.id)
              .map((v: any) => v.state + " " + v.n)
              .join(" · ")}{" "}
            · доставлено 0
          </p>
          {p.active && (
            <button
              className="secondary"
              disabled={busy}
              onClick={() => run(() => office({ action: "stop", id: p.id }))}
            >
              Остановить
            </button>
          )}
        </div>
      ))}
    </article>
  );
}
