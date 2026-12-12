/* eslint-disable @next/next/no-html-link-for-pages -- The Docker preview uses full-page navigation. */
import { AgencyContentEditor } from "@/components/agency-content-editor";
import { readAgencyContent } from "@/lib/agency-content-store";
import { requireRole } from "@/lib/site-auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Редактор страницы «Агентствам»" };

export default async function EditAgentsPage() {
  await requireRole("admin", "/admin/agents");
  const { content, revision } = await readAgencyContent();

  return <div className="container inner-page">
    <a className="back-link" href="/admin/content">Редактор контента</a>
    <div className="agency-heading">
      <h1>Редактор страницы «Агентствам»</h1>
      <a className="button button-outline" href="/agents" target="_blank" rel="noopener">Открыть страницу в новой вкладке</a>
    </div>
    <p className="page-intro">Измените вступление, добавьте материалы и анонсы. Записи со статусом «Черновик» видны только в редакторе.</p>
    <AgencyContentEditor content={content} revision={revision} />
  </div>;
}
