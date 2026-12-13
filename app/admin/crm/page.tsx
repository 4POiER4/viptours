import CRM from "@/crm/crm-ui";
import { requireRole } from "@/lib/site-auth";
import "@/crm/theme.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "CRM VIP TOURS" };
export default async function Workspace() {
  await requireRole("admin", "/admin/crm");
  return (
    <div id="vip-crm">
      <CRM />
    </div>
  );
}
