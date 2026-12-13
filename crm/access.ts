import { env } from "cloudflare:workers";
import { getSiteUser } from "@/lib/site-auth";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function db() {
  if (!env.DB) throw new Error("База CRM недоступна");
  return env.DB;
}
const roles = {
  admin: "Администратор",
  crm_head: "Руководитель",
  crm_manager: "Менеджер",
  crm_marketing: "Маркетолог",
};
export type Employee = {
  id: string;
  name: string;
  email: string;
  role: string;
};
export async function employee(): Promise<Employee> {
  const who = await getSiteUser();
  if (!who || !Object.hasOwn(roles, who.role))
    throw new ApiError(who ? 403 : 401, "Войдите под учётной записью CRM");
  const role = roles[who.role as keyof typeof roles];
  const id = who.role === "admin" ? "owner" : who.userId;
  const name =
    who.role === "admin" ? "Администратор VIP TOURS" : who.email.split("@")[0];
  if (id !== "owner") {
    await db()
      .prepare(
        "INSERT INTO employees(id,email,name,role,active) VALUES (?,?,?,?,1) ON CONFLICT(id) DO UPDATE SET role=excluded.role,active=1 WHERE role<>excluded.role OR active<>1",
      )
      .bind(id, who.email, name, role)
      .run();
  }
  return { id, name, email: who.email, role };
}
export function leadership(user: Employee) {
  return ["Администратор", "Руководитель"].includes(user.role);
}
export const availableEmployees = `SELECT e.id,e.name,e.role,e.email,e.active FROM employees e
 LEFT JOIN staff_accounts s ON e.id='staff:'||s.id
 WHERE e.id='owner' OR (s.active=1 AND s.totp NOT LIKE 'pending:%' AND
 ((s.role='crm_manager' AND e.role='Менеджер') OR (s.role='crm_head' AND e.role='Руководитель') OR (s.role='crm_marketing' AND e.role='Маркетолог')))`;
export async function assignee(id: string) {
  const member = await db()
    .prepare(
      "SELECT id FROM (" +
        availableEmployees +
        ") WHERE id=? AND role<>'Маркетолог'",
    )
    .bind(id)
    .first();
  if (!member)
    throw new ApiError(400, "Выберите действующего сотрудника отдела продаж");
  return id;
}
export async function config<T>(id: string, fallback: T): Promise<T> {
  const raw = await db()
    .prepare("SELECT data FROM config WHERE id=?")
    .bind(id)
    .first<string>("data");
  return raw ? JSON.parse(raw) : fallback;
}
