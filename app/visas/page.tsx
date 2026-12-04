import { ServicePage } from "@/components/service-page";
export const metadata = { title: "Визовое сопровождение" };
export default async function Visas({searchParams}: {searchParams: Promise<{agency?: string}>}) {
  return <ServicePage service="visa" agency={(await searchParams).agency} />;
}
