import { Mail, Phone, MapPin, Clock3 } from "lucide-react";
import type { CatalogSettings } from "@/lib/stage-data";

export function Office({catalog}:{catalog:CatalogSettings}) {
  return <div className="office-details">
    {catalog.phone && <a className="text-link" href={"tel:"+catalog.phone.replace(/[^+0-9]/g,"")}><Phone size={17}/>{catalog.phone}</a>}
    {catalog.email && <a className="text-link" href={"mailto:"+catalog.email}><Mail size={17}/>{catalog.email}</a>}
    <span><MapPin size={17}/>{catalog.contacts}</span>
    {catalog.officeHours && <span><Clock3 size={17}/>{catalog.officeHours}</span>}
  </div>;
}
