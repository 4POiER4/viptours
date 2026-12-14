import { useState } from "react";
import { money, today } from "./model";
export function Service({ r, act, busy }: any) {
  const [edit, set] = useState(false);
  const s = r.data.serviceAccount;
  if (r.data.product === "Туры" || r.web?.type === "booking") return null;
  return (
    <details className="crm-tools">
      <summary>
        Расчёты за услугу · {s ? money(s.net, s.currency) : "открыть"}
      </summary>
      {s && (
        <>
          <p>
            Стоимость {money(s.price, s.currency)} · скидка{" "}
            {money(s.discount, s.currency)} · к оплате{" "}
            {money(s.net, s.currency)} · {money(s.gross)} по курсу {s.rate}
          </p>
          <p>
            Получено с учётом возвратов {money(s.paid, s.currency)} · остаток{" "}
            {money(s.balance, s.currency)} · возвраты{" "}
            {money(s.returned, s.currency)}
          </p>
          {s.entries.map((p: any, i: number) => (
            <p key={i}>
              {p.date} · {p.type} · {money(p.amount, s.currency)} · {p.basis} ·{" "}
              {p.actor}
            </p>
          ))}
          {!s.entries.length && (
            <button className="link" onClick={() => set(!edit)}>
              Изменить сумму
            </button>
          )}
        </>
      )}
      {!s || edit ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const data = Object.fromEntries(new FormData(e.currentTarget));
            if (
              await act({
                action: "service",
                id: r.id,
                version: r.version,
                data,
              })
            )
              set(false);
          }}
        >
          <div className="crm-fields">
            {[
              ["price", "Согласованная цена"],
              ["discount", "Скидка"],
              ["rate", "Курс к BYN"],
            ].map(([k, label]) => (
              <label key={k}>
                {label}
                <input
                  type="number"
                  step="any"
                  min={0}
                  required
                  name={k}
                  defaultValue={
                    s?.[k] ??
                    (k === "discount"
                      ? 0
                      : k === "rate" && r.data.currency === "BYN"
                        ? 1
                        : undefined)
                  }
                />
              </label>
            ))}
          </div>
          <button disabled={busy} className="secondary">
            Зафиксировать в {r.data.currency}
          </button>
        </form>
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget,
              data = Object.fromEntries(new FormData(form));
            if (
              confirm(
                "Внести подтверждённую операцию в журнал? Деньги не переводятся.",
              ) &&
              (await act({
                action: "settle",
                id: r.id,
                version: r.version,
                data,
              }))
            )
              form.reset();
          }}
        >
          <div className="crm-fields">
            <label>
              Операция
              <select name="type">
                <option>Поступление</option>
                <option>Возврат</option>
              </select>
            </label>
            <label>
              Сумма, {s.currency}
              <input
                name="amount"
                type="number"
                min={0.01}
                step={0.01}
                required
              />
            </label>
            <label>
              Дата
              <input
                type="date"
                name="date"
                defaultValue={today()}
                max={today()}
                required
              />
            </label>
            <label>
              Основание
              <input name="basis" required />
            </label>
          </div>
          <button disabled={busy} className="secondary">
            Внести в журнал
          </button>
        </form>
      )}
    </details>
  );
}
