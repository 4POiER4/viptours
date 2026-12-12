import { z } from "zod";
import { isDate } from "./tours";

export const agencyContentLabels = {
  material: "Материал",
  webinar: "Вебинар",
  famTrip: "Рекламный тур",
  event: "Мероприятие",
} as const;

const link = z.string().trim().max(400).refine((value) => {
  if (!value) return true;
  if (/[\\\u0000-\u0020\u007f]/u.test(value)) return false;
  if (value.startsWith("/")) return !value.startsWith("//");
  try {
    const url = new URL(value);
    return /^https?:\/\//i.test(value) && !url.username && !url.password;
  } catch {
    return false;
  }
}, "Укажите адрес страницы сайта или ссылку, начинающуюся с https://.");

export const agencyContentSchema = z.object({
  title: z.string().trim().min(3).max(100),
  intro: z.string().trim().min(3).max(1000),
  curatorName: z.string().trim().max(100).optional(),
  curatorContact: z.string().trim().max(150).optional(),
  items: z.array(z.object({
    id: z.string().uuid(),
    kind: z.enum(["material", "webinar", "famTrip", "event"]),
    title: z.string().trim().min(3).max(100),
    description: z.string().trim().min(3).max(800),
    date: z.string().refine((value) => !value || isDate(value), "Проверьте дату."),
    link,
    published: z.boolean(),
  })).refine(
    (items) => new Set(items.map(({ id }) => id)).size === items.length,
    "У каждой записи должен быть свой идентификатор.",
  ),
});

export type AgencyContent = z.infer<typeof agencyContentSchema>;
export type AgencyContentItem = AgencyContent["items"][number];

export const defaultAgencyContent: AgencyContent = {
  title: "Турагентствам",
  intro: "Подбирайте поездки для клиентов, формируйте подборки и следите за заявками и бронированиями в кабинете агентства.",
  items: [],
};
