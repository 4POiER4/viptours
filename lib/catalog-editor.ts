import { z } from "zod";
import { excursionPhotos } from "./stage-data";
import { isDate } from "./tours";
import { serviceCatalogSections, serviceImageCount, serviceImageIdPattern } from "./service-catalog";

export const contentSections = {
  pages: "Тексты сайта",
  articles:"Новые страницы",
  packages:"Пакетные туры",
  busTrips:"Автобусные выезды",
  properties:"Каталог отелей",
  excursions: "Экскурсии",
  reviews: "Отзывы",
  rates: "Отели и авиабилеты",
  visas: "Визовый каталог",
  translations: "Тарифы переводов",
  ...serviceCatalogSections,
  promotions: "Промокоды",
} as const;

const price = z.number().int().min(1).max(100000);
const date = z.string().refine(isDate);
const title = z.string().trim().min(2).max(100);
const catalogItem = z.object({ id: z.string().regex(/^[a-z0-9-]{2,60}$/), price });
const services = ["tour", "bus", "excursion", "flight", "hotel", "visa", "translation"] as const;
const uniqueIds = (items: { id: string }[]) => new Set(items.map(({ id }) => id)).size === items.length;

const photo=z.string().refine(v=>Object.hasOwn(excursionPhotos,v));
const card=z.object({slug:z.string().regex(/^[a-z0-9-]{2,60}$/).refine(s=>s!=="request"),name:title,city:title,country:title.refine(c=>c!=="any"),price});
const capacity=z.number().int().min(0).max(500);
const description=z.string().trim().min(3).max(1500);
const lines=z.array(z.string().trim().min(1).max(300)).min(1).max(40);
const uniqueSlugs=(rows:{slug:string}[])=>new Set(rows.map(i=>i.slug)).size===rows.length;
const serviceCard = z.object({ id: z.string().uuid(), title, description, published: z.boolean() });
const imageId = z.string().regex(serviceImageIdPattern);
const serviceGallery = {
  imageId: imageId.optional(),
  imageIds: z.array(imageId).max(serviceImageCount)
    .refine((ids) => new Set(ids).size === ids.length).optional(),
};
const serviceLocation = z.string().trim().max(200).optional();
const serviceCards = <T extends typeof serviceCard>(schema: T) => z.array(schema).max(100).refine(uniqueIds);
export const catalogEdits = z.discriminatedUnion("section", [
  z.object({ section: z.literal("insuranceTypes"), insuranceTypes: serviceCards(serviceCard.extend(serviceGallery)) }),
  z.object({ section: z.literal("venues"), venues: serviceCards(serviceCard.extend({ location: serviceLocation })) }),
  z.object({ section: z.literal("events"), events: serviceCards(serviceCard.extend({ ...serviceGallery, location: serviceLocation, date: z.union([date, z.literal("")]).optional() })) }),
  z.object({section:z.literal("articles"),articles:z.array(z.object({
    id:z.string().uuid(),slug:z.string().regex(/^[a-z0-9][a-z0-9-]{1,59}$/),title,
    body:z.string().trim().min(5).max(8000),published:z.boolean(),
  })).max(40).refine(uniqueIds).refine(uniqueSlugs)}),
  z.object({section:z.literal("properties"),properties:z.array(card.extend({
    image:photo,imageAlt:title,meal:z.enum(["room","breakfast","all"]),
    stars:z.union([z.literal(3),z.literal(4),z.literal(5)]),amenities:lines,
  })).max(100).refine(uniqueSlugs)}),
  z.object({section:z.literal("packages"),packages:z.array(card.extend({
    image:photo,imageAlt:title,capacity,tag:title,place:title,departure:date,nights:z.number().int().min(0).max(30),
    childPrice:z.number().int().min(0).max(100000),summary:description,included:lines,destinations:z.array(title).max(20),
    format:z.enum(["sea","city","weekend"]),hotel:title.optional(),meals:z.enum(["breakfast","half","all"]).optional(),rating:z.number().min(0).max(5).optional(),
  })).max(100).refine(uniqueSlugs)}),
  z.object({section:z.literal("busTrips"),busTrips:z.array(card.extend({
    photo,capacity,date,days:z.number().int().min(1).max(60),route:description.refine(r=>r.split(" → ").length>=3),
    itinerary:lines,includes:description,
  })).max(100).refine(uniqueSlugs)}),
  z.object({ section: z.literal("pages"), phone:z.string().trim().regex(/^[+0-9 ()-]{9,30}$/).optional(), email:z.string().email().max(120).optional(), officeHours:title.optional(), chatDelay:z.number().int().min(0).max(300).optional(), banner: z.string().trim().max(180), about: z.string().trim().min(3).max(1500), contacts: z.string().trim().min(3).max(1000) }),
  z.object({ section:z.literal("reviews"), reviews:z.array(z.object({
    id:z.string().uuid(), author:title, message:z.string().trim().min(5).max(700),
  })).max(60).refine(uniqueIds) }),
  z.object({
    section: z.literal("excursions"), excursionPrices: z.record(z.string(), price),
    excursionSeats: z.record(z.string(), z.number().int().min(1).max(300)),
    excursionDates: z.record(z.string(), z.array(date).min(1).max(12)),
    excursionTitles: z.record(z.string(), z.string().trim().min(3).max(90)),
    excursionList:z.array(z.object({
      slug:z.string().regex(/^[a-z0-9-]{2,60}$/), name:title, country:title, destinations:z.array(title).min(1).max(12),
      route:z.string().trim().min(3).max(250), program:z.string().trim().min(5).max(1500),
      place:z.string().trim().min(3).max(200), language:title, time:title,
      dates:z.array(date).min(1).max(12).refine(values => new Set(values).size === values.length),
      price, seats:z.number().int().min(1).max(300), photo:z.string().refine(value => Object.hasOwn(excursionPhotos,value)),
    })).max(40).refine(items => new Set(items.map(item => item.slug)).size === items.length).optional(),
  }),
  z.object({ section: z.literal("rates"), hotelPrices: z.record(z.string(), price), flightMarkup: z.union([z.literal(10), z.literal(15)]) }),
  z.object({ section: z.literal("visas"), visaOptions: z.array(catalogItem.extend({ country: title, type: title })).min(1).max(250).refine(uniqueIds) }),
  z.object({ section: z.literal("translations"), translationDocuments: z.array(catalogItem.extend({ name: title, unit: z.enum(["документ", "страница"]) })).min(1).max(100).refine(uniqueIds) }),
  z.object({ section: z.literal("promotions"), promo: z.object({
    code: z.string().trim().regex(/^[A-Z0-9-]{3,30}$/), active: z.boolean(), paused:z.boolean().default(false), audience: z.enum(["all", "public", "agent"]),
    agencyId: z.union([z.string().uuid(), z.literal("")]), mode: z.enum(["percent", "fixed"]), value: price,
    minimum: z.number().int().min(0).max(100000), starts: date, ends: date, limit: z.number().int().min(1).max(10000), services: z.array(z.enum(services)).max(7),
  }) }),
]);
