import { eq } from "drizzle-orm";
import { ServiceCatalogEditor } from "@/components/service-catalog-editor";
import { isServiceCatalogSection } from "@/lib/service-catalog";
import { InventoryEditor } from "@/components/inventory-editor";
import { CatalogEditor } from "@/components/catalog-editor";
import { getDb } from "@/db";
import { agencies } from "@/db/schema";
import { contentSections } from "@/lib/catalog-editor";
import { requireRole } from "@/lib/site-auth";
import { readCatalog } from "@/lib/stage-store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Редактор контента" };

export default async function ContentPage({ searchParams }: { searchParams: Promise<{ section?: string }> }) {
  const { section: key } = await searchParams;
  const section = typeof key === "string" && Object.hasOwn(contentSections, key) ? key as keyof typeof contentSections : "pages";
  const user = await requireRole("admin", `/admin/content?section=${section}`);
  const [catalog, agencyChoices] = await Promise.all([
    readCatalog(),
    section === "promotions" ? getDb().query.agencies.findMany({ where: eq(agencies.status, "approved"), columns: { id: true, name: true }, orderBy: agencies.name }) : [],
  ]);
  return <div className="container inner-page">
    {user.role==="admin" ? <a className="back-link" href="/admin">Управление сайтом</a> : <form className="order-actions" method="post" action="/api/auth/logout?area=admin"><strong>{user.email}</strong><button className="button button-outline">Выйти</button></form>}
    <h1>Редактор контента</h1>
    <p className="page-intro">Выберите раздел, внесите изменения и сохраните их. Опубликованные тексты и цены сразу появляются на сайте.</p>
    <div className="content-editor-layout">
      <nav className="panel content-editor-nav" aria-label="Разделы редактора">
        {Object.entries(contentSections).map(([id, label]) => <a href={`/admin/content?section=${id}`} aria-current={section === id ? "page" : undefined} key={id}>{label}</a>)}
        <a href="/admin/agents">Страница «Агентствам»</a>
      </nav>
      {isServiceCatalogSection(section) ? <ServiceCatalogEditor section={section} items={catalog[section] ?? []} key={section} /> : section==="packages" || section==="busTrips" || section==="properties" ? <InventoryEditor section={section} catalog={catalog} key={section} /> : <CatalogEditor catalog={catalog} section={section} agencyChoices={agencyChoices} key={section} />}
    </div>
  </div>;
}
