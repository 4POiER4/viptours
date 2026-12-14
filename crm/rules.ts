import { products, sources, routeStages, lost } from "./products";
export type Flow = {
  name: string;
  steps: string[];
  fields: string[];
  required: { stage: string; field: string }[];
  minutes: number;
};
export type Rules = {
  flows: Flow[];
  sources: string[];
  templates: string[];
  conflict: "ad" | "client" | "review";
  days: number;
  retention: number;
};
export const initial: Rules = {
  flows: [],
  sources: [],
  templates: [],
  conflict: "ad",
  days: 7,
  retention: 0,
};
export function catalog(r: Rules = initial) {
  return {
    products: [...new Set([...products, ...r.flows.map((f) => f.name)])],
    sources: [...new Set([...sources, ...r.sources])],
  };
}
export const getFlow = (rules: Rules = initial, name: string) =>
  rules.flows.find((f) => f.name === name);
export function steps(name: string, stages: string[], rules: Rules = initial) {
  const f = getFlow(rules, name);
  return f
    ? ["Новая заявка", ...f.steps, "Успешно завершена", ...lost]
    : routeStages(name, stages);
}
export const standard: Record<string, string> = {
  nextStep: "Следующий шаг",
  nextContact: "Срок связи",
  start: "Дата начала",
  end: "Дата окончания",
  budget: "Бюджет",
  wishes: "Пожелания",
  supplier: "Поставщик",
  confirmation: "Номер подтверждения",
};
export function reminders(r: any, rules: Rules, now: string) {
  const d = r.data,
    items: string[] = [];
  const until = new Date(Date.parse(now) + rules.days * 86400000)
    .toISOString()
    .slice(0, 10);
  if (r.kind === "deal" && ![...lost, "Успешно завершена"].includes(d.status)) {
    if (!d.firstReply && d.status === "Новая заявка") {
      const late =
        Date.now() - Date.parse(r.created) >
        60000 * (getFlow(rules, d.product)?.minutes ?? 60);
      items.push(
        (late ? "Просрочен первый ответ" : "Новая заявка") +
          " · " +
          d.destination,
      );
    }
  }
  if (
    r.kind === "task" &&
    d.status !== "Выполнена" &&
    d.due.slice(0, 10) <= now
  )
    items.push(
      (d.due.slice(0, 10) < now ? "Просрочено" : "Сегодня") + " · " + d.title,
    );
  if (r.kind === "client") {
    for (const [key, label] of [
      ["anniversary", "Годовщина"],
      ["birthday", "День рождения"],
      ["visaUntil", "Окончание визы"],
      ["policyUntil", "Окончание полиса"],
    ]) {
      let date = d[key];
      if (!date) continue;
      if (["birthday", "anniversary"].includes(key)) {
        date = now.slice(0, 4) + date.slice(4);
        if (date < now) date = Number(now.slice(0, 4)) + 1 + date.slice(4);
      }
      if (date >= now && date <= until)
        items.push(label + " · " + d.name + " · " + date);
    }
  }
  return items;
}
