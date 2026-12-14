import { browserId } from "@/lib/browser-id";
import { useEffect, useState } from "react";
import { csv } from "./crm-ui";
import { work, csvRows } from "./panels";
const fields = [
  ["name", "Имя", "фио", "клиент"],
  ["phone", "Телефон"],
  ["email", "Email", "почта", "e-mail"],
  ["unp", "УНП"],
  ["company", "Организация", "компания"],
  ["city", "Город"],
  ["externalId", "Внешний ID", "id"],
  ["segment", "Тип клиента", "сегмент"],
];
const endpoint = "/api/crm/jobs";
export function Importer({ load }: { load: () => Promise<unknown> }) {
  const [rows, setRows] = useState<string[][]>([]),
    [cols, setCols] = useState<number[]>([]),
    [source, setSource] = useState(""),
    [preview, setPreview] = useState<any[]>([]),
    [jobs, setJobs] = useState<any[]>([]),
    [info, setInfo] = useState<any>(),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [batch, setBatch] = useState("");
  useEffect(() => {
    let alive = true;
    const refresh = async () => {
      try {
        const next = await work(undefined, endpoint);
        if (alive) setJobs(next);
      } catch {
        if (alive) setMessage("Нет связи с очередью");
      }
    };
    void refresh();
    const timer = setInterval(refresh, 3500);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);
  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setMessage("");
    try {
      await fn();
      setJobs(await work(undefined, endpoint));
    } catch (e) {
      setMessage(String(e));
    } finally {
      setBusy(false);
    }
  }
  function mapped(offset: number, size: number) {
    return rows
      .slice(offset + 1, offset + size + 1)
      .map((r) =>
        Object.fromEntries(
          fields.map(([key], i) => [key, r[cols[i]]?.trim() || ""]),
        ),
      );
  }
  async function pick(file: File) {
    setPreview([]);
    setBatch("");
    setRows([]);
    if (file.size > 50000000) throw Error("Файл больше 50 МБ");
    if (/\.zip$/i.test(file.name)) {
      const { unzipSync } = await import("fflate");
      let total = 0;
      const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
        filter: (e) => {
          if (!/\.(csv|xlsx)$/i.test(e.name) || e.name.startsWith("__MACOSX"))
            return false;
          total += e.originalSize;
          if (total > 50000000) throw Error("Архив слишком большой");
          return true;
        },
      });
      const entries = Object.entries(files);
      if (entries.length !== 1) throw Error("Нужен один CSV или XLSX в архиве");
      file = new File([new Uint8Array(entries[0][1])], entries[0][0]);
    }
    const parsed = (
      /\.xlsx$/i.test(file.name)
        ? await (await import("./xlsx")).sheetRows(file)
        : csvRows((await file.text()).replace(/^\uFEFF/, ""))
    ).filter((r) => r.some(Boolean));
    if (parsed.length < 2 || parsed.length > 100001)
      throw Error("Нужен заголовок и от 1 до 100 000 строк");
    setRows(parsed);
    setSource(file.name.slice(-240));
    setCols(
      fields.map((keys) =>
        parsed[0].findIndex((x) =>
          keys.some((k) => k.toLowerCase() === x?.trim().toLowerCase()),
        ),
      ),
    );
  }
  async function inspect(job: string, offset = 0) {
    setInfo({
      ...(await work(
        undefined,
        endpoint + "?job=" + job + "&offset=" + offset,
      )),
      job,
      offset,
    });
  }
  async function upload() {
    const job = batch || browserId();
    setBatch(job);
    for (let offset = 0; offset < rows.length - 1; offset += 500) {
      await work(
        {
          action: "upload",
          job,
          source,
          total: rows.length - 1,
          offset,
          rows: mapped(offset, 500),
        },
        endpoint,
      );
      setMessage(
        "Передано строк " +
          Math.min(rows.length - 1, offset + 500) +
          " из " +
          (rows.length - 1),
      );
    }
    await work({ action: "start", job }, endpoint);
    setRows([]);
    setPreview([]);
    setBatch("");
    setMessage("Партия принята. Теперь вкладку можно закрыть.");
  }
  return (
    <>
      <article className="panel">
        <h2>Импорт клиентов</h2>
        <p>
          Первый лист XLSX, CSV в UTF-8 или ZIP с одной таблицей. Укажите
          колонки. Совпадения проверяет руководитель.
        </p>
        <input
          aria-label="Файл с клиентами"
          disabled={busy}
          type="file"
          accept=".csv,.xlsx,.zip"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void run(() => pick(f));
          }}
        />
        {rows.length > 0 && (
          <>
            <label>
              Источник
              <input
                value={source}
                disabled={!!batch}
                onChange={(e) => setSource(e.target.value)}
              />
            </label>
            <div className="crm-fields">
              {fields.map(([k, label], i) => (
                <label key={k}>
                  {label}
                  <select
                    value={cols[i]}
                    disabled={busy || !!batch}
                    onChange={(e) => {
                      setPreview([]);
                      setCols(
                        cols.map((n, j) =>
                          i === j ? Number(e.target.value) : n,
                        ),
                      );
                    }}
                  >
                    <option value="-1">Пропустить</option>
                    {rows[0].map((s, j) => (
                      <option value={j} key={j}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <div className="inline-actions">
              <button
                disabled={busy || cols[0] < 0 || !source.trim()}
                className="secondary"
                onClick={() =>
                  run(async () => {
                    setPreview(
                      (
                        await work({
                          action: "import",
                          batch: browserId(),
                          source: source.slice(0, 120),
                          rows: mapped(0, 50),
                          offset: 0,
                          preview: true,
                        })
                      ).report,
                    );
                  })
                }
              >
                Предпросмотр
              </button>
              <button
                className="primary"
                disabled={busy || !preview.length}
                onClick={() => run(upload)}
              >
                Импортировать · {rows.length - 1}
              </button>
            </div>
          </>
        )}
        {!!preview.length && (
          <details open>
            <summary>Проверка первых {preview.length} строк</summary>
            {preview.map((r) => (
              <p key={r.line}>
                {r.line} · {r.name} ·{" "}
                {r.result === "Добавлено" ? "Новая запись" : r.result}
              </p>
            ))}
          </details>
        )}
        {message && <strong role="status">{message}</strong>}
      </article>
      <article className="panel">
        <h2>Фоновые задания</h2>
        {!jobs.length && <p>Здесь появятся прогресс и результаты импорта.</p>}
        {jobs.map((j) => (
          <div key={j.id} className="thread">
            <strong>
              {j.source} · {j.state} · {j.done} / {j.total}
            </strong>
            <progress value={j.done} max={j.total} />
            <div className="inline-actions">
              {["В работе", "Приостановлено", "Сбой", "Загрузка"].includes(
                j.state,
              ) && (
                <button
                  disabled={busy}
                  className="secondary"
                  onClick={() =>
                    run(() =>
                      work(
                        {
                          action: j.state === "В работе" ? "pause" : "start",
                          job: j.id,
                        },
                        endpoint,
                      ),
                    )
                  }
                >
                  {j.state === "В работе" ? "Пауза" : "Продолжить"}
                </button>
              )}
              {j.state !== "В работе" &&
                !["Откат", "Отменено"].includes(j.state) && (
                  <button
                    disabled={busy}
                    className="secondary"
                    onClick={() => {
                      if (
                        confirm(
                          "Отменить эту партию? Изменённые и связанные карточки сохранятся.",
                        )
                      )
                        void run(async () => {
                          await work({ action: "undo", job: j.id }, endpoint);
                          setInfo(undefined);
                        });
                    }}
                  >
                    Отменить партию
                  </button>
                )}
              <button
                className="secondary"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await inspect(j.id);
                    await load();
                  })
                }
              >
                Итоги и совпадения
              </button>
              <button
                disabled={busy}
                className="link"
                onClick={() =>
                  run(async () => {
                    const items = [];
                    for (let i = 0; i < j.total; i += 1000) {
                      const { rows } = await work(
                        undefined,
                        endpoint + "?job=" + j.id + "&report=1&offset=" + i,
                      );
                      items.push(
                        ...rows.map((r: any) => ({
                          Строка: r.line,
                          Итог: r.result,
                          Имя: JSON.parse(r.payload).name || "",
                        })),
                      );
                    }
                    if (items.length) csv(items, "import-" + j.id);
                  })
                }
              >
                Скачать отчёт
              </button>
            </div>
            {info?.job === j.id && (
              <>
                <p>
                  {info.totals
                    .map((v: any) => v.result + " · " + v.n)
                    .join(" / ")}
                </p>
                {j.state === "Готово" &&
                  info.rows.map((r: any) => {
                    const v = JSON.parse(r.payload);
                    const resolve = (m?: any) =>
                      run(async () => {
                        await work(
                          {
                            action: "review",
                            job: j.id,
                            line: r.line,
                            target: m?.id || "",
                            version: m?.version,
                          },
                          endpoint,
                        );
                        await inspect(j.id, info.offset);
                        await load();
                      });
                    return (
                      <div key={r.line} className="thread">
                        <b>
                          {r.line} · {r.result} ·{" "}
                          {Object.values(v)
                            .filter((x) => typeof x === "string" && x)
                            .join(" · ")}
                        </b>
                        {r.result !== "Ошибка" &&
                          info.matches
                            .filter((m: any) => m.line === r.line)
                            .map((m: any) => (
                              <div key={m.id}>
                                <p>
                                  Совпадение ·{" "}
                                  {[
                                    m.data.name,
                                    m.data.phone,
                                    m.data.email,
                                    m.data.company,
                                    m.data.unp,
                                    m.data.city,
                                  ]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </p>
                                <button
                                  className="secondary"
                                  disabled={busy}
                                  onClick={() => {
                                    if (
                                      confirm(
                                        "Подтверждаете совпадение? Заполнятся только пустые поля контакта, организации, города и внешнего ID.",
                                      )
                                    )
                                      void resolve(m);
                                  }}
                                >
                                  Дополнить карточку
                                </button>
                              </div>
                            ))}
                        <button
                          className="link"
                          disabled={busy}
                          onClick={() => resolve()}
                        >
                          Пропустить
                        </button>
                      </div>
                    );
                  })}
                {info.offset > 0 && (
                  <button
                    className="link"
                    onClick={() => run(() => inspect(j.id, info.offset - 20))}
                  >
                    Назад
                  </button>
                )}{" "}
                {info.rows.length === 20 && (
                  <button
                    className="link"
                    onClick={() => run(() => inspect(j.id, info.offset + 20))}
                  >
                    Дальше
                  </button>
                )}
              </>
            )}
          </div>
        ))}
      </article>
    </>
  );
}
