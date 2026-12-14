"use client";
import { useEffect, useState } from "react";
import { X, Printer, Download, Paperclip, LogOut } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { work } from "./panels";
import { Service } from "./service";
import { Profile } from "./office";
import { getFlow, steps } from "./rules";
import { channels, relevant, lost } from "./products";
import { requestStatusLabels } from "@/lib/stage-data";
import { fields } from "@/crm/fields";
import { money, day, today, finance } from "@/crm/model";
import { Badge, names } from "./crm-ui";
export default function RecordDialog(p: any) {
  const {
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
  } = p;
  const [draft, setDraft] = useState<any>({}),
    [owner, setOwner] = useState(""),
    [client, setClient] = useState(""),
    [parent, setParent] = useState(""),
    [note, setNote] = useState("");
  useEffect(() => {
    if (modal) {
      setDraft(
        modal.type === "stages"
          ? { text: state.stages.join("\n") }
          : modal.type === "assign"
            ? { owner: modal.record.owner }
            : modal.data || { reason: "" },
      );
      setOwner(modal.owner || "");
      setClient(modal.client || "");
      setParent(modal.parentId || "");
      setNote("");
    }
  }, [modal]);
  const records = state.records,
    current = modal?.id ? find(modal.id) : null,
    base = (kind: string) => records.filter((r: any) => r.kind === kind),
    privileged = ["Администратор", "Руководитель"].includes(state.user?.role);
  async function submit(e: any) {
    e.preventDefault();
    const payload: any = {
      action:
        modal.kind === "payment"
          ? "payment"
          : modal.kind === "user"
            ? "user"
            : modal.record
              ? "update"
              : "create",
      kind: modal.kind,
      data: draft,
      owner,
      client,
      parent,
    };
    if (modal.record) {
      payload.id = modal.record.id;
      payload.version = modal.record.version;
    }
    if (modal.kind === "user")
      payload.data = { ...draft, id: modal.record?.id };
    const r = await act(
      payload,
      modal.kind === "payment" ? "Платёж проведён" : "Сохранено",
    );
    if (r) {
      if (modal.kind === "user") setModal(null);
      else detail(r);
    }
  }
  const dup =
    modal?.kind === "client"
      ? base("client").filter(
          (r: any) =>
            r.id !== modal.record?.id &&
            ((draft.phone &&
              r.data.phone.replace(/\D/g, "").slice(-10) ===
                String(draft.phone).replace(/\D/g, "").slice(-10)) ||
              (draft.email &&
                r.data.email?.toLowerCase() === draft.email.toLowerCase())),
        )
      : [];
  return (
    <Dialog
      open={!!modal}
      onOpenChange={(open) => {
        if (!open && !busy) {
          setModal(null);
          setError("");
        }
      }}
    >
      <DialogContent
        className={
          "crm-dialog " + (modal?.type === "compare" ? "comparison-dialog" : "")
        }
        showCloseButton={false}
      >
        <button
          className="dialog-close"
          aria-label="Закрыть"
          disabled={busy}
          onClick={() => {
            setModal(null);
            setError("");
          }}
        >
          <X size={21} />
        </button>
        <DialogTitle>
          {modal?.type === "form"
            ? (modal.record ? "Изменить: " : "Добавить: ") + names[modal.kind]
            : modal?.type === "detail" && current
              ? title(current)
              : (
                  {
                    compare: "Предложение VIP TOURS",
                    profile: "Профиль сотрудника",
                    stages: "Настройка воронки",
                    reject: "Подтвердить закрытие",
                    delete: "Удалить запись?",
                    choosePayment: "Выберите бронирование",
                    assign: "Передать клиента",
                  } as any
                )[modal?.type] || "Карточка"}
        </DialogTitle>
        <DialogDescription>
          {modal?.type === "form"
            ? "Поля со звёздочкой обязательны."
            : modal?.type === "detail" && current
              ? names[current.kind] + " · " + clientName(current)
              : "VIP TOURS · Рабочее пространство"}
        </DialogDescription>
        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}
        {modal?.type === "form" && (
          <form onSubmit={submit}>
            <div className="form-grid">
              {["deal", "task"].includes(modal.kind) && !modal.record && (
                <label>
                  Клиент {modal.kind === "deal" ? "*" : ""}
                  <select
                    required={modal.kind === "deal"}
                    value={client}
                    onChange={(e) => setClient(e.target.value)}
                  >
                    <option value="">Выберите клиента</option>
                    {base("client").map((r: any) => (
                      <option key={r.id} value={r.id}>
                        {r.data.name} · {r.data.phone}
                      </option>
                    ))}
                  </select>
                  {modal.kind === "deal" && (
                    <button
                      type="button"
                      className="link"
                      onClick={() => edit("client")}
                    >
                      + Создать клиента
                    </button>
                  )}
                </label>
              )}
              {["option", "task"].includes(modal.kind) && !modal.record && (
                <label>
                  Заявка {modal.kind === "option" ? "*" : ""}
                  <select
                    required={modal.kind === "option"}
                    value={parent}
                    onChange={(e) => {
                      setParent(e.target.value);
                      const r = find(e.target.value);
                      if (r) {
                        setClient(r.client || "");
                        setOwner(r.owner);
                        if (modal.kind === "option")
                          setDraft({
                            ...draft,
                            country: r.data.destination,
                            start: r.data.start,
                            end: r.data.end,
                            nights: r.data.nights,
                            price: r.data.budget,
                            currency: r.data.currency,
                          });
                      }
                    }}
                  >
                    <option value="">Выберите заявку</option>
                    {base("deal").map((r: any) => (
                      <option key={r.id} value={r.id}>
                        {clientName(r)} · {r.data.destination}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {privileged &&
                !modal.record &&
                ["client", "task"].includes(modal.kind) && (
                  <label>
                    Ответственный менеджер
                    <select
                      value={owner}
                      onChange={(e) => setOwner(e.target.value)}
                    >
                      {state.users
                        .filter((u: any) => u.active && u.role !== "Маркетолог")
                        .map((u: any) => (
                          <option key={u.id} value={u.id}>
                            {u.name}
                          </option>
                        ))}
                    </select>
                  </label>
                )}
              {fields[modal.kind]
                ?.filter(
                  ([key]) =>
                    modal.kind !== "deal" || relevant(draft.product, key),
                )
                .map(([key, label, type, opts]) => (
                  <label
                    key={key}
                    className={type === "textarea" ? "wide" : ""}
                  >
                    {label}
                    {type === "select" ? (
                      <select
                        value={draft[key] ?? ""}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            [key]: e.target.value,
                            ...(key === "product" && !modal.record
                              ? {
                                  start: "",
                                  end: "",
                                  nights: 0,
                                  adults: 1,
                                  children: 0,
                                  ages: "",
                                  flexibility: "",
                                  meal: "",
                                  flight: "",
                                  departure: "",
                                  category: "",
                                  budget: 0,
                                }
                              : {}),
                            ...(key === "currency" && e.target.value === "BYN"
                              ? { rate: 1 }
                              : {}),
                          })
                        }
                      >
                        {(key === "product"
                          ? state.catalog.products
                          : key === "source"
                            ? [
                                ...new Set(
                                  [
                                    ...state.catalog.sources,
                                    draft.source,
                                  ].filter(Boolean),
                                ),
                              ]
                            : opts
                        )?.map((o: string) => (
                          <option key={o}>{o}</option>
                        ))}
                      </select>
                    ) : type === "textarea" ? (
                      <textarea
                        rows={3}
                        value={draft[key] ?? ""}
                        onChange={(e) =>
                          setDraft({ ...draft, [key]: e.target.value })
                        }
                      />
                    ) : (
                      <input
                        type={type}
                        required={label.includes("*")}
                        min={type === "number" ? 0 : undefined}
                        step={type === "number" ? "any" : undefined}
                        value={draft[key] ?? ""}
                        onChange={(e) =>
                          setDraft({ ...draft, [key]: e.target.value })
                        }
                      />
                    )}
                  </label>
                ))}
              {modal.kind === "deal" &&
                getFlow(state.rules, draft.product)?.fields.map((k) => (
                  <label key={k}>
                    {k}
                    <input
                      value={draft.custom?.[k] || ""}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          custom: { ...draft.custom, [k]: e.target.value },
                        })
                      }
                    />
                  </label>
                ))}
              {modal.kind === "task" && privileged && !client && !parent && (
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={!!draft.shared}
                    onChange={(e) =>
                      setDraft({ ...draft, shared: e.target.checked })
                    }
                  />
                  Название и время видны всей компании
                </label>
              )}
              {modal.kind === "user" && (
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={!!draft.active}
                    onChange={(e) =>
                      setDraft({ ...draft, active: e.target.checked })
                    }
                  />
                  Доступ активен
                </label>
              )}
              {modal.kind === "booking" && (
                <div className="wide tourists">
                  <h3>Участники поездки</h3>
                  <p>
                    Заказчик: {clientName(modal.record)}. Паспортные данные не
                    обязательны.
                  </p>
                  {draft.tourists?.map((t: any, i: number) => (
                    <div className="tourist-row" key={i}>
                      <input
                        aria-label={"Имя туриста " + (i + 1)}
                        placeholder="Имя и фамилия"
                        required
                        value={t.name}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            tourists: draft.tourists.map((v: any, j: number) =>
                              i === j ? { ...v, name: e.target.value } : v,
                            ),
                          })
                        }
                      />
                      <input
                        aria-label={"Дата рождения туриста " + (i + 1)}
                        type="date"
                        value={t.birthDate}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            tourists: draft.tourists.map((v: any, j: number) =>
                              i === j ? { ...v, birthDate: e.target.value } : v,
                            ),
                          })
                        }
                      />
                      <button
                        type="button"
                        aria-label="Удалить участника"
                        onClick={() =>
                          setDraft({
                            ...draft,
                            tourists: draft.tourists.filter(
                              (_: any, j: number) => j !== i,
                            ),
                          })
                        }
                      >
                        <X size={16} />
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    className="secondary"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        tourists: [
                          ...draft.tourists,
                          { name: "", birthDate: "" },
                        ],
                      })
                    }
                  >
                    + Добавить туриста
                  </button>
                </div>
              )}
            </div>
            {dup.length > 0 && (
              <div className="warning">
                Найден возможный дубль:{" "}
                {dup.map((r: any) => r.data.name).join(", ")}. Проверьте
                контакты.
              </div>
            )}
            {modal.kind === "booking" && (
              <p className="inset-note">
                Для подтверждения заполните ответ поставщика. Для отмены —
                причину. После оплаты курс фиксируется.
              </p>
            )}
            <div className="form-footer">
              <button
                type="button"
                className="secondary"
                onClick={() => setModal(null)}
              >
                Отмена
              </button>
              <button type="submit" className="primary" disabled={busy}>
                {busy
                  ? "Сохраняем…"
                  : modal.kind === "payment"
                    ? "Провести платёж"
                    : "Сохранить"}
              </button>
            </div>
          </form>
        )}
        {modal?.type === "detail" && current && (
          <div className="detail">
            <div className="detail-top">
              <Badge>{current.data.status || names[current.kind]}</Badge>
              <span>{person(current.owner)}</span>
              <button
                className="secondary"
                onClick={() => edit(current.kind, current)}
              >
                Изменить
              </button>
            </div>
            {current.kind === "client" && (
              <>
                <p>
                  {current.data.segment} · {current.data.city}{" "}
                  {current.data.company} {current.data.unp}{" "}
                  {current.data.birthday && day(current.data.birthday)}
                </p>
                <p>
                  {current.data.terms} {current.data.family}
                </p>
                <Profile
                  key={current.id}
                  state={state}
                  r={current}
                  load={load}
                  detail={detail}
                />
                <details>
                  <summary>Согласия на рекламу</summary>
                  {channels.map((channel) => (
                    <div className="inline-actions" key={channel}>
                      <span>
                        {channel} ·{" "}
                        {current.data.consent?.[channel]?.allow
                          ? "Согласие"
                          : "Нет согласия"}
                      </span>
                      <button
                        className="link"
                        onClick={async () => {
                          const basis = prompt(
                            "Укажите основание и источник изменения согласия",
                          );
                          if (!basis) return;
                          try {
                            await work({
                              action: "consent",
                              client: current.id,
                              channel,
                              basis,
                              allow: !current.data.consent?.[channel]?.allow,
                            });
                            await load();
                          } catch (e) {
                            setError(String(e));
                          }
                        }}
                      >
                        {current.data.consent?.[channel]?.allow
                          ? "Отписать"
                          : "Зафиксировать согласие"}
                      </button>
                    </div>
                  ))}
                </details>
                <div className="detail-data">
                  <div>
                    <small>Телефон</small>
                    <a href={"tel:" + current.data.phone}>
                      {current.data.phone}
                    </a>
                  </div>
                  <div>
                    <small>Email</small>
                    {current.data.email || "—"}
                  </div>
                  <div>
                    <small>Способ связи</small>
                    {current.data.channel}
                  </div>
                  <div>
                    <small>Источник</small>
                    {current.data.source}
                  </div>
                  <div className="wide">
                    <small>Предпочтения</small>
                    {current.data.preferences || "—"}
                  </div>
                  <div className="wide">
                    <small>Заметки</small>
                    {current.data.notes || "—"}
                  </div>
                </div>
                <div className="inline-actions">
                  <button
                    className="primary"
                    onClick={() =>
                      edit("deal", undefined, undefined, current.id)
                    }
                  >
                    Новая заявка
                  </button>
                  <button
                    className="secondary"
                    onClick={() =>
                      edit("task", undefined, undefined, current.id)
                    }
                  >
                    Новая задача
                  </button>
                  {privileged && (
                    <button
                      className="link"
                      onClick={() =>
                        setModal({ type: "assign", record: current })
                      }
                    >
                      Передать менеджеру
                    </button>
                  )}
                </div>
                <h3>Заявки и история поездок</h3>
                {records
                  .filter(
                    (r: any) =>
                      r.client === current.id &&
                      ["deal", "booking"].includes(r.kind),
                  )
                  .map((r: any) => (
                    <button
                      className="related"
                      key={r.id}
                      onClick={() => detail(r)}
                    >
                      <span>
                        {names[r.kind]} · {title(r)}
                        <small>
                          {day(r.data.start)} — {day(r.data.end)}
                        </small>
                      </span>
                      <Badge>{r.data.status}</Badge>
                    </button>
                  ))}
                <h3>История общения</h3>
                {(current.data.communications || []).map((n: any) => (
                  <div className="history" key={n.id}>
                    <small>
                      {new Date(n.date).toLocaleString("ru-RU")} · {n.author}
                    </small>
                    {n.text}
                  </div>
                ))}
                <textarea
                  aria-label="Запись об общении"
                  placeholder="Итоги звонка или сообщения…"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
                <button
                  className="secondary"
                  disabled={!note.trim() || busy}
                  onClick={async () => {
                    if (
                      await act({
                        action: "communication",
                        id: current.id,
                        version: current.version,
                        text: note,
                      })
                    )
                      setNote("");
                  }}
                >
                  Добавить запись
                </button>
              </>
            )}
            {current.kind === "deal" && (
              <>
                {privileged && (
                  <button
                    className="secondary"
                    onClick={() =>
                      setModal({ type: "assign", record: current })
                    }
                  >
                    Сменить ответственного
                  </button>
                )}
                <div className="inline-actions">
                  {current.data.firstReply ? (
                    <small>
                      Первый ответ ·{" "}
                      {new Date(current.data.firstReply).toLocaleString(
                        "ru-RU",
                      )}{" "}
                      ·{" "}
                      {Math.ceil(
                        (Date.parse(current.data.firstReply) -
                          Date.parse(current.created)) /
                          60000,
                      )}{" "}
                      мин
                    </small>
                  ) : (
                    <button
                      className="secondary"
                      onClick={() => {
                        const channel = prompt(
                          "Укажите канал фактического ответа клиенту",
                        );
                        if (channel)
                          void act({
                            action: "answered",
                            id: current.id,
                            version: current.version,
                            channel,
                          });
                      }}
                    >
                      Отметить первый ответ
                    </button>
                  )}
                </div>
                <p>
                  {current.data.supplier} {current.data.confirmation}
                </p>
                {Object.entries(current.data.custom || {}).map(([k, v]) => (
                  <p key={k}>
                    {k} · {String(v)}
                  </p>
                ))}
                <p>
                  {current.data.source} · {current.data.campaign}{" "}
                  {current.data.format} {current.data.promo}
                </p>
                {current.data.confirmedSources?.length > 0 && (
                  <p>
                    По меткам объявлений ·{" "}
                    {current.data.confirmedSources.join(" → ")}
                  </p>
                )}
                {current.data.touches?.length > 0 && (
                  <details>
                    <summary>
                      Путь клиента · {current.data.touches.length}
                    </summary>
                    {current.data.touches.map((v: any, i: number) => (
                      <p key={i}>
                        {i === 0
                          ? "Первое"
                          : i === current.data.touches.length - 1
                            ? "Последнее"
                            : "Касание"}{" "}
                        · {v.at} · {v.campaign} · {v.click} · {v.qr}
                      </p>
                    ))}
                  </details>
                )}
                {current.web && (
                  <div className="warning">
                    <strong>
                      {current.data.reference} · {current.data.customer} ·{" "}
                      {current.data.contact}
                    </strong>
                    <p>
                      {current.web.type === "request"
                        ? requestStatusLabels[
                            current.web
                              .status as keyof typeof requestStatusLabels
                          ]
                        : "Бронь · " +
                          ((
                            {
                              pending: "Ожидает подтверждения",
                              confirmed: "Подтверждена",
                              cancelled: "Отменена",
                              price_changed: "Цена изменилась",
                              rejected: "Отказ",
                            } as Record<string, string>
                          )[current.web.status] ?? current.web.status)}
                    </p>
                    {current.web.payment && (
                      <p>
                        Оплата ·{" "}
                        {
                          (
                            {
                              none: "Не оплачено",
                              unpaid: "Ожидается",
                              paid: "Оплачено",
                              refund_requested: "Запрошен возврат",
                              refunded: "Возвращено",
                              declined: "Отклонена",
                              processing: "Обрабатывается",
                            } as Record<string, string>
                          )[current.web.payment]
                        }
                      </p>
                    )}
                    <p>
                      Сумма {money(current.web.amount)} · скидка{" "}
                      {money(current.web.discount)} {current.web.promo}
                    </p>
                    {current.data.campaign && (
                      <p>Кампания · {current.data.campaign}</p>
                    )}
                    {current.data.dialog && <p>{current.data.dialog}</p>}
                    {!current.client && privileged && (
                      <label>
                        Сверьте контакт и выберите клиента
                        <select
                          defaultValue=""
                          onChange={(e) => {
                            if (
                              e.target.value &&
                              confirm("Связать сделку с этой карточкой?")
                            )
                              void act({
                                action: "link",
                                id: current.id,
                                version: current.version,
                                client: e.target.value,
                              });
                          }}
                        >
                          <option value="">Выберите карточку</option>
                          {base("client").map((r: any) => (
                            <option key={r.id} value={r.id}>
                              {r.data.name} · {r.data.phone || r.data.email}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                  </div>
                )}
                <div className="detail-data">
                  {fields.deal
                    .filter(([key]) => relevant(current.data.product, key))
                    .map(([key, label]) => (
                      <div key={key}>
                        <small>{label.replace(" *", "")}</small>
                        {String(current.data[key] ?? "—") || "—"}
                      </div>
                    ))}
                </div>
                <label className="block-label">
                  Этап сделки
                  <select
                    aria-label="Этап сделки"
                    value={current.data.status}
                    onChange={(e) =>
                      lost.includes(e.target.value)
                        ? setModal({
                            type: "reject",
                            record: current,
                            status: e.target.value,
                          })
                        : act({
                            action: "stage",
                            id: current.id,
                            version: current.version,
                            status: e.target.value,
                          })
                    }
                  >
                    {steps(current.data.product, state.stages, state.rules).map(
                      (s: string) => (
                        <option key={s}>{s}</option>
                      ),
                    )}
                  </select>
                </label>
                <Service key={current.id} r={current} act={act} busy={busy} />
                {current.data.reason && (
                  <div className="warning">
                    Причина отказа: {current.data.reason}
                  </div>
                )}
                <div className="inline-actions">
                  <button
                    className="primary"
                    onClick={() => edit("option", undefined, current)}
                  >
                    Добавить вариант тура
                  </button>
                  <button
                    className="secondary"
                    onClick={() => edit("task", undefined, current)}
                  >
                    Новая задача
                  </button>
                  <button
                    className="link"
                    onClick={() => detail(find(current.client))}
                  >
                    Клиент →
                  </button>
                </div>
                <h3>Варианты и бронирования</h3>
                {records
                  .filter(
                    (r: any) =>
                      r.parent === current.id &&
                      ["option", "booking"].includes(r.kind),
                  )
                  .map((r: any) => (
                    <button
                      className="related"
                      key={r.id}
                      onClick={() => detail(r)}
                    >
                      <span>
                        {names[r.kind]} · {r.data.hotel}
                        <small>{r.data.number || r.data.supplier}</small>
                      </span>
                      <b>{money(r.data.price, r.data.currency)}</b>
                    </button>
                  ))}
              </>
            )}
            {["booking", "option"].includes(current.kind) && (
              <>
                <h3>
                  {current.data.hotel} · {current.data.category}★
                </h3>
                <p>
                  {current.data.country}, {current.data.resort} ·{" "}
                  {day(current.data.start)} — {day(current.data.end)} ·{" "}
                  {current.data.nights} ночей
                </p>
                <div className="detail-data">
                  {[
                    [
                      "Стоимость",
                      money(current.data.price, current.data.currency),
                    ],
                    ["Туроператор", current.data.supplier],
                    ["Перелёт", current.data.flight],
                    ["Питание", current.data.meal],
                    ["Трансфер", current.data.transfer],
                    ["Страховка", current.data.insurance],
                    ["Курс к BYN", current.data.rate + " BYN"],
                    ["Актуально до", day(current.data.validUntil)],
                  ].map(([k, v]) => (
                    <div key={k}>
                      <small>{k}</small>
                      {v}
                    </div>
                  ))}
                </div>
                <div className="inline-actions">
                  <button
                    className="secondary"
                    onClick={() => {
                      setSelected([
                        current.kind === "option"
                          ? current.id
                          : current.data.optionId,
                      ]);
                      setModal({ type: "compare" });
                    }}
                  >
                    <Printer size={16} />
                    Предложение / PDF
                  </button>
                  <button
                    className="link"
                    onClick={() => detail(find(current.parent))}
                  >
                    Открыть заявку →
                  </button>
                  {current.kind === "option" && (
                    <button
                      className="primary"
                      disabled={busy}
                      onClick={async () => {
                        const b = await act(
                          {
                            action: "book",
                            id: current.id,
                            version: current.version,
                          },
                          "Бронирование создано",
                        );
                        if (b) detail(b);
                      }}
                    >
                      Выбрать и забронировать
                    </button>
                  )}
                </div>
              </>
            )}
            {current.kind === "booking" && (
              <>
                <div className="detail-metrics">
                  {[
                    [
                      "Оплачено",
                      money(finance(current.data).paid, current.data.currency),
                    ],
                    [
                      "Остаток",
                      money(
                        finance(current.data).balance,
                        current.data.currency,
                      ),
                    ],
                    [
                      "Поставщику",
                      money(
                        finance(current.data).supplierBalance,
                        current.data.currency,
                      ),
                    ],
                  ].map(([a, b]) => (
                    <div key={a}>
                      <small>{a}</small>
                      <strong>{b}</strong>
                    </div>
                  ))}
                </div>
                <div className="detail-data">
                  <div>
                    <small>Предоплата до {day(current.data.prepayDue)}</small>
                    {money(current.data.prepayAmount, current.data.currency)}
                  </div>
                  <div>
                    <small>Окончательная оплата</small>
                    {day(current.data.finalDue)}
                  </div>
                  <div>
                    <small>Подтверждение поставщика</small>
                    {current.data.supplierConfirmation || "Не получено"}
                  </div>
                  <div>
                    <small>Плановый доход</small>
                    {money(finance(current.data).planned)}
                  </div>
                  <div className="wide">
                    <small>Состав услуг</small>
                    {current.data.services}
                  </div>
                </div>
                {current.data.cancelReason && (
                  <div className="warning">
                    Отмена: {current.data.cancelReason}
                  </div>
                )}
                <div className="inline-actions">
                  <button
                    className="primary"
                    onClick={() => edit("payment", current)}
                  >
                    Внести оплату / возврат
                  </button>
                  <button
                    className="secondary"
                    onClick={() => edit("booking", current)}
                  >
                    Статус, даты и туристы
                  </button>
                </div>
                {current.data.status === "Отменено" && (
                  <div className="warning">
                    К возврату клиенту:{" "}
                    {money(finance(current.data).paid, current.data.currency)}.
                    Ожидаемый возврат поставщика:{" "}
                    {money(
                      finance(current.data).supplierPaid,
                      current.data.currency,
                    )}
                    .
                  </div>
                )}
                <h3>Участники поездки</h3>
                {current.data.tourists.map((t: any, i: number) => (
                  <div className="related" key={i}>
                    {t.name}
                    <small>
                      {t.birthDate
                        ? day(t.birthDate)
                        : "Дата рождения не указана"}
                    </small>
                  </div>
                ))}
                <h3>Платежи</h3>
                {current.data.payments.map((pay: any) => (
                  <div className="related" key={pay.id}>
                    <span>
                      {pay.type}
                      <small>
                        {day(pay.date)} · {pay.method}
                      </small>
                    </span>
                    <b>{money(pay.amount, pay.currency)}</b>
                  </div>
                ))}
                {!current.data.payments.length && <p>Платежей пока нет</p>}
                <h3>Документы</h3>
                {state.documents
                  .filter((d: any) => d.booking === current.id)
                  .map((d: any) => (
                    <a
                      className="related"
                      key={d.id}
                      href={"/api/crm/documents?id=" + d.id}
                    >
                      <span>
                        <Paperclip size={14} />
                        {d.name}
                        <small>
                          {d.type}
                          {d.personal ? " · Персональный документ" : ""}
                        </small>
                      </span>
                      <Download size={16} />
                    </a>
                  ))}
                <form
                  className="upload-form"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    setBusy(true);
                    try {
                      const fd = new FormData(form);
                      fd.set("booking", current.id);
                      const res = await fetch("/api/crm/documents", {
                        method: "POST",
                        body: fd,
                      });
                      const data: any = await res.json();
                      if (!res.ok) throw new Error(data.error);
                      await load();
                      setToast("Документ прикреплён");
                      form.reset();
                    } catch (e: any) {
                      setError(e.message);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <select name="type" aria-label="Тип документа">
                    {[
                      "Договор",
                      "Билеты",
                      "Ваучер",
                      "Страховка",
                      "Паспорт",
                      "Другой документ",
                    ].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                  <input
                    aria-label="Прикрепить файл"
                    type="file"
                    name="file"
                    required
                  />
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      name="personal"
                      value="true"
                      disabled={!privileged}
                      defaultChecked={privileged}
                    />
                    Персональный документ
                  </label>
                  <button className="secondary" disabled={busy}>
                    Прикрепить
                  </button>
                  <small>
                    До 10 МБ. Персональные документы доступны только
                    руководителю и администратору.
                  </small>
                </form>
              </>
            )}
            {current.kind === "task" && (
              <>
                <p>
                  {clientName(current)} · {day(current.data.due)}{" "}
                  {current.data.due.slice(11, 16)}
                </p>
                <Badge>{current.data.priority}</Badge> · {current.data.type} ·{" "}
                {current.data.repeat}
                {current.data.checklist?.split("\n").map(
                  (line: string, index: number) =>
                    line.trim() && (
                      <label className="checkbox-label" key={index}>
                        <input
                          type="checkbox"
                          checked={line.startsWith("[x] ")}
                          disabled={busy}
                          onChange={() =>
                            act({
                              action: "update",
                              id: current.id,
                              version: current.version,
                              data: {
                                ...current.data,
                                checklist: current.data.checklist
                                  .split("\n")
                                  .map((v: string, i: number) =>
                                    i !== index
                                      ? v
                                      : v.startsWith("[x] ")
                                        ? v.slice(4)
                                        : "[x] " + v,
                                  )
                                  .join("\n"),
                              },
                            })
                          }
                        />
                        {line.replace(/^\[x\] /, "")}
                      </label>
                    ),
                )}
                <div className="inline-actions">
                  <button
                    className="primary"
                    onClick={() =>
                      act({
                        action: "update",
                        id: current.id,
                        version: current.version,
                        data: {
                          ...current.data,
                          status:
                            current.data.status === "Выполнена"
                              ? "Открыта"
                              : "Выполнена",
                        },
                      })
                    }
                  >
                    {current.data.status === "Выполнена"
                      ? "Вернуть в работу"
                      : "Завершить задачу"}
                  </button>
                  {current.parent && (
                    <button
                      className="link"
                      onClick={() => detail(find(current.parent))}
                    >
                      Открыть заявку
                    </button>
                  )}
                </div>
              </>
            )}
            <h3>История изменений</h3>
            {state.audit
              .filter((a: any) => a.record === current.id)
              .map((a: any) => (
                <div className="history" key={a.id}>
                  <small>
                    {new Date(a.date).toLocaleString("ru-RU")} · {a.actor}
                  </small>
                  <b>{a.action}</b>
                  <p>{a.details}</p>
                </div>
              ))}
            {!state.audit.some((a: any) => a.record === current.id) && (
              <p>Начальная демонстрационная запись</p>
            )}
            {current.kind !== "booking" && (
              <button
                className="danger-link"
                onClick={() => setModal({ type: "delete", record: current })}
              >
                Удалить запись
              </button>
            )}
          </div>
        )}
        {modal?.type === "reject" && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await act({
                  action: "stage",
                  id: modal.record.id,
                  version: modal.record.version,
                  status: modal.status || "Отказ",
                  reason: draft.reason,
                })
              )
                detail(modal.record);
            }}
          >
            <label className="block-label">
              Причина закрытия *
              <textarea
                required
                value={draft.reason || ""}
                onChange={(e) => setDraft({ reason: e.target.value })}
              />
            </label>
            <button className="primary" disabled={busy}>
              Подтвердить закрытие
            </button>
          </form>
        )}
        {modal?.type === "delete" && (
          <>
            <p>
              Удаление нельзя отменить. Связанные с другими записями данные
              удалить не получится.
            </p>
            <div className="form-footer">
              <button
                className="secondary"
                onClick={() => detail(modal.record)}
              >
                Сохранить запись
              </button>
              <button
                className="danger-button"
                disabled={busy}
                onClick={async () => {
                  if (
                    await act(
                      {
                        action: "delete",
                        id: modal.record.id,
                        version: modal.record.version,
                      },
                      "Запись удалена",
                    )
                  )
                    setModal(null);
                }}
              >
                Удалить
              </button>
            </div>
          </>
        )}
        {modal?.type === "stages" && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await act({
                  action: "stages",
                  data: draft.text
                    .split("\n")
                    .map((s: string) => s.trim())
                    .filter(Boolean),
                })
              )
                setModal(null);
            }}
          >
            <p>
              Один этап на строку. Порядок строк определяет колонки. Системные
              этапы и этапы с заявками сохраняются.
            </p>
            <textarea
              aria-label="Этапы воронки"
              rows={10}
              value={draft.text || ""}
              onChange={(e) => setDraft({ text: e.target.value })}
            />
            <button className="primary" disabled={busy}>
              Сохранить воронку
            </button>
          </form>
        )}
        {modal?.type === "assign" && (
          <>
            <p>
              {modal.record.kind === "deal"
                ? "Будут переданы сделка и связанные задачи. Владелец клиента сохранится."
                : "Все заявки, бронирования и задачи клиента будут переданы выбранному сотруднику."}
            </p>
            <select
              aria-label="Новый ответственный"
              value={draft.owner || ""}
              onChange={(e) => setDraft({ owner: e.target.value })}
            >
              {state.users
                .filter((u: any) => u.active && u.role !== "Маркетолог")
                .map((u: any) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
            </select>
            <button
              className="primary"
              disabled={busy}
              onClick={async () => {
                if (
                  await act({
                    action: "assign",
                    id: modal.record.id,
                    version: modal.record.version,
                    owner: draft.owner,
                  })
                )
                  setModal(null);
              }}
            >
              Передать
            </button>
          </>
        )}
        {modal?.type === "choosePayment" &&
          base("booking").map((r: any) => (
            <button
              className="related"
              key={r.id}
              onClick={() => edit("payment", r)}
            >
              <span>
                {clientName(r)}
                <small>{r.data.number}</small>
              </span>
              <b>{money(finance(r.data).balance, r.data.currency)}</b>
            </button>
          ))}
        {modal?.type === "profile" && (
          <>
            <div className="profile-card">
              <span className="avatar">ВТ</span>
              <h2>{state.user?.name}</h2>
              <p>{state.user?.email}</p>
              <Badge>{state.user?.role}</Badge>
            </div>
            <p>
              Вход сотрудника VIP TOURS. Права проверяются сервером при каждом
              обращении к данным.
            </p>
            <form method="post" action="/api/auth/logout?area=admin">
              <button className="secondary">
                <LogOut size={16} />
                Выйти
              </button>
            </form>
          </>
        )}
        {modal?.type === "compare" && (
          <>
            <div className="print-actions">
              <p>
                Цены действуют до указанной даты. Подтверждение — после ответа
                туроператора.
              </p>
              <button className="primary" onClick={() => window.print()}>
                <Printer size={16} />
                Печать / сохранить PDF
              </button>
            </div>
            <div className="proposal">
              <div className="proposal-brand">
                VIP TOURS<span>ВАШЕ ПУТЕШЕСТВИЕ НАЧИНАЕТСЯ ЗДЕСЬ</span>
              </div>
              <h2>Индивидуальная подборка путешествий</h2>
              <p>Подготовлено {day(today())}</p>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>ПАРАМЕТР</th>
                      {selected
                        .map(find)
                        .filter(Boolean)
                        .map((r: any) => (
                          <th key={r.id}>
                            {r.data.hotel} {r.data.category}★
                          </th>
                        ))}
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      ["Клиент", "client"],
                      ["Страна", "country"],
                      ["Курорт", "resort"],
                      ["Вылет", "start"],
                      ["Возвращение", "end"],
                      ["Ночей", "nights"],
                      ["Питание", "meal"],
                      ["Перелёт", "flight"],
                      ["Трансфер", "transfer"],
                      ["Страховка", "insurance"],
                      ["Туроператор", "supplier"],
                      ["Стоимость", "price"],
                      ["Актуально до", "validUntil"],
                    ].map(([label, key]) => (
                      <tr key={key}>
                        <td>{label}</td>
                        {selected
                          .map(find)
                          .filter(Boolean)
                          .map((r: any) => (
                            <td key={r.id}>
                              {key === "price"
                                ? money(r.data.price, r.data.currency)
                                : key === "client"
                                  ? clientName(r)
                                  : ["start", "end", "validUntil"].includes(key)
                                    ? day(r.data[key])
                                    : r.data[key]}
                            </td>
                          ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="proposal-footer">
                VIP TOURS · Забота о каждой детали вашего путешествия
                <br />
                Предложение не является подтверждением бронирования. Состав
                услуг и окончательная стоимость согласовываются до оплаты.
              </p>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
