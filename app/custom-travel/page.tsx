import { ServicePage } from "@/components/service-page";
export const metadata = { title: "Индивидуальный маршрут" };
export default async function CustomTravel({searchParams}: {searchParams: Promise<{agency?: string}>}) {
  return <ServicePage service="custom" agency={(await searchParams).agency} />;
}
