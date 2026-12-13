import { getDb } from "@/db";
import { requireRole,adminNeedsCode } from "@/lib/site-auth";
import { StaffForm } from "@/components/staff";
import { StageAction } from "@/components/agency-controls";
export default async function Staff(){
  await requireRole("admin","/admin/staff");
  const people=await getDb().query.staffAccounts.findMany({columns:{id:true,email:true,role:true,active:true,totp:true}});
  return <div className="container inner-page"><a className="back-link" href="/admin">Управление сайтом</a>
    <h1>Сотрудники VIP TOURS</h1>
    <p className="page-intro">Второй фактор администратора {adminNeedsCode()?"включён":"выключен на стенде"}. Для редактора и аналитика он обязателен.</p>
    <div className="service-layout"><section className="panel service-copy"><h2>Доступ к сайту</h2>
      {!people.length && <p>Пока доступ есть только у администратора.</p>}
      {people.map(p=><article key={p.id} className="record-history"><strong>{p.email}</strong>
        <p>{p.role==="editor"?"Редактор":"Аналитик"} · {!p.active?"заблокирован":p.totp.startsWith("pending:")?"приглашён":"подключён"}</p>
        <div className="order-actions">
          <StageAction path="/api/admin/staff" data={{action:"manage",id:p.id,active:!p.active,role:p.role}} soft label={p.active?"Заблокировать":"Восстановить"} />
          {p.active && <StageAction path="/api/admin/staff" data={{action:"manage",id:p.id,active:true,role:p.role==="editor"?"analyst":"editor"}} soft label={p.role==="editor"?"Только отчёты":"Только редактор"} />}
        </div></article>)}
    </section><StaffForm /></div></div>;
}
