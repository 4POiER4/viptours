import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const accessPath = "/data/admin-access.json";

export function adminAccess({ create = false } = {}) {
  let stored;
  try {
    stored = JSON.parse(readFileSync(accessPath, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT" || !create) throw error;
    stored = { password: randomBytes(24).toString("base64url") };
    writeFileSync(accessPath, JSON.stringify(stored), { flag: "wx", mode: 0o600 });
  }
  const email = process.env.VIPTOURS_ADMIN_EMAIL || "admin@viptours.test";
  const password = process.env.VIPTOURS_ADMIN_PASSWORD || stored.password;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("VIPTOURS_ADMIN_EMAIL должен быть адресом электронной почты.");
  if (typeof password !== "string" || password.length < 12 || password.length > 200 || /[\r\n]/.test(password)) {
    throw new Error("VIPTOURS_ADMIN_PASSWORD должен содержать от 12 до 200 символов в одной строке.");
  }
  return { email, password };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { email, password } = adminAccess();
    console.log(`Логин администратора: ${email}\nПароль: ${password}`);
  } catch (error) {
    console.error(error.code === "ENOENT" ? "Сначала дождитесь запуска контейнера." : error.message);
    process.exitCode = 1;
  }
}
