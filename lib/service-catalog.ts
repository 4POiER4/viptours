export const serviceCatalogSections = {
  insuranceTypes: "Виды страховок",
  events: "Мероприятия",
  venues: "Площадки",
} as const;

export type ServiceCatalogSection = keyof typeof serviceCatalogSections;
export type ServiceCatalogItem = {
  id: string;
  title: string;
  description: string;
  published: boolean;
  location?: string;
  date?: string;
  imageId?: string; // Legacy cards stored a single photo.
  imageIds?: string[];
};

export const serviceImageCount = 6;
export const serviceImageIds = (item: Pick<ServiceCatalogItem, "imageId" | "imageIds">) =>
  item.imageIds ?? (item.imageId ? [item.imageId] : []);

export const serviceImageLimit = 5 * 1024 * 1024;
export const serviceImageIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const serviceImageUrl = (id: string) => `/api/service-images/${id}`;

export function isServiceCatalogSection(section: string): section is ServiceCatalogSection {
  return Object.hasOwn(serviceCatalogSections, section);
}
