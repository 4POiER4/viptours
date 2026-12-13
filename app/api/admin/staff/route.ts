import { and,eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { staffAccounts,siteSessions } from "@/db/schema";
import { accountEmail,checkAdminCode,hashPassword,limitAttempt,newPassword,newToken,requireAdmin,tokenHash } from "@/lib/site-auth";
import { apiJson,jsonReply } from "@/lib/stage-api";
import { audit,StageError } from "@/lib/stage-store";

const role=z.enum(["editor","analyst","crm_manager","crm_head","crm_marketing"]);
const input=z.discriminatedUnion("action",[
  z.object({action:z.literal("invite"),email:accountEmail,role}),
  z.object({action:z.literal("manage"),id:z.string().uuid(),active:z.boolean(),role}),
  z.object({action:z.literal("accept"),token:z.string().regex(/^[a-f0-9]{64}$/),password:newPassword,secret:z.string().regex(/^[A-Z2-7]{32}$/),code:z.string().regex(/^\d{6}$/)}),
]);
export function POST(request:Request) {
  return apiJson(request,async raw=>{
    const parsed=input.safeParse(raw);
    if (!parsed.success) throw new StageError("Проверьте данные и шестизначный код.");
    const db=getDb(), data=parsed.data;
    if(data.action==="accept"){
      await limitAttempt(request,"staff-accept");
      const key=tokenHash(data.token);
      const record=await db.query.staffAccounts.findFirst({where:eq(staffAccounts.password,key)});
      if (!record?.active || !record.totp.startsWith("pending:") || Number(record.totp.slice(8))<=Date.now()) throw new StageError("Приглашение недействительно или уже использовано.",409);
      if (!await checkAdminCode(data.secret,data.code)) throw new StageError("Проверьте одноразовый код.",401);
      const changed=await db.update(staffAccounts).set({password:await hashPassword(data.password),totp:data.secret})
        .where(and(eq(staffAccounts.id,record.id),eq(staffAccounts.password,key),eq(staffAccounts.active,true))).returning({id:staffAccounts.id});
      if(!changed.length)throw new StageError("Запросите новое приглашение.",409);
      await audit("staff:"+record.id,record.id,"Подключён второй фактор сотрудника");
      return jsonReply({path:"/admin/login"});
    }
    const admin=await requireAdmin();
    if(data.action==="invite"){
      if(data.email===admin.email)throw new StageError("Используйте другой адрес сотрудника.");
      const token=newToken(),id=crypto.randomUUID(),password=tokenHash(token),totp="pending:"+(Date.now()+86400000);
      const rows=await db.insert(staffAccounts).values({id,email:data.email,password,totp,role:data.role})
        .onConflictDoUpdate({target:staffAccounts.email,set:{password,totp,role:data.role,active:true},setWhere:eq(staffAccounts.active,false)}).returning({id:staffAccounts.id});
      if(!rows.length)throw new StageError("Сотрудник уже добавлен. Для перевыпуска приглашения сначала заблокируйте старый доступ.",409);
      await audit(admin.userId,rows[0].id,"Создано приглашение сотрудника");
      return jsonReply({path:"/admin/join#"+token});
    }
    const [changed]=await db.batch([
      db.update(staffAccounts).set({active:data.active,role:data.role}).where(eq(staffAccounts.id,data.id)).returning({id:staffAccounts.id}),
      db.delete(siteSessions).where(eq(siteSessions.accountId,"staff:"+data.id)),
    ]);
    if(!changed.length) throw new StageError("Сотрудник не найден.",404);
    await audit(admin.userId,data.id,data.active?"Изменены права сотрудника":"Доступ сотрудника закрыт");
    return jsonReply({ok:true});
  });
}
