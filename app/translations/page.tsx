import { ServicePage } from "@/components/service-page";
export const metadata = { title: "Перевод документов" };
export default async function Translations({searchParams}: {searchParams: Promise<{agency?: string}>}) {
  return <ServicePage service="translation" agency={(await searchParams).agency} />;
}
