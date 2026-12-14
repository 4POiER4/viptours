export const pipelines = {
  Туры: [
    "Подбор тура",
    "Предложение отправлено",
    "Согласование",
    "Бронирование",
    "Оплата",
    "Поездка",
  ],
  Визы: ["Консультация", "Документы", "Подача", "Результат"],
  Страхование: ["Расчёт", "Согласование", "Оплата", "Полис"],
  Мероприятия: ["Бриф", "Концепция", "КП", "Договор", "Оплата", "Проведение"],
  Авиабилеты: ["Подбор", "Бронирование", "Оплата", "Выписка"],
  Экскурсии: ["Подбор", "Бронирование", "Оплата", "Проведение"],
  Переводы: ["Оценка", "Согласование", "Перевод", "Выдача"],
  Отели: ["Подбор", "Согласование", "Бронирование", "Оплата", "Заселение"],
  Обращения: ["Консультация", "Решение"],
};
export const products = Object.keys(pipelines);
const travelFields = [
  "departure",
  "nights",
  "category",
  "meal",
  "flight",
  "flexibility",
  "ages",
  "children",
  "adults",
];
export function relevant(product: string, key: string) {
  if (!travelFields.includes(key) || product === "Туры") return true;
  if (product === "Авиабилеты")
    return ["departure", "flight", "adults", "children", "ages"].includes(key);
  if (product === "Отели") return !["departure", "flight"].includes(key);
  if (product === "Экскурсии")
    return ["departure", "adults", "children", "ages"].includes(key);
  return false;
}
export const lost = ["Отказ", "Отмена", "Возврат"];
export const channels = ["Email", "Telegram", "Viber", "WhatsApp", "Instagram"];
export function routeStages(product: string, stages: string[]) {
  const steps =
    product === "Туры"
      ? [...stages, ...pipelines.Туры]
      : [
          "Новая заявка",
          "В работе",
          ...(pipelines[product as keyof typeof pipelines] ?? []),
        ];
  return [
    ...new Set([
      ...steps.filter((s) => s !== "Успешно завершена"),
      "Успешно завершена",
      ...lost,
    ]),
  ];
}
export const phoneKey = (v: string) => {
  const n = v.replace(/[^0-9]/g, "");
  return n.length === 11 && n.startsWith("80")
    ? "375" + n.slice(2)
    : n.length === 11 && n[0] === "8"
      ? "7" + n.slice(1)
      : n;
};
export const sources = [
  "Сайт",
  "Рекомендация",
  "Телефон",
  "Социальные сети",
  "Повторное обращение",
  "Facebook",
  "Meta Ads",
  "Instagram",
  "Threads Ads",
  "ChatGPT Ads",
  "YouTube",
  "Google Ads",
  "Яндекс Директ",
  "Telegram Ads",
  "Блогеры",
  "Офлайн",
  "Неизвестно",
];
