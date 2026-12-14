import { createRequire } from "node:module";
import { randomUUID, createHmac } from "node:crypto";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)("playwright");
const url = new URL(process.argv[2]);
const adminPassword = process.env.VIPTOURS_TEST_ADMIN_PASSWORD;
assert(
  url.hostname === "127.0.0.1" &&
    url.protocol === "http:" &&
    url.port &&
    !["8080", "8090", "8091"].includes(url.port) &&
    adminPassword &&
    process.env.VIPTOURS_DISPOSABLE_DB === "yes",
  "Use a disposable local Docker instance on a separate port",
);
const lan = process.argv.includes("--lan")
  ? await (await import("./test-lan-proxy.mjs")).testLanProxy(url.port)
  : null;
if (lan) url.hostname = lan.hostname;
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
});
const id = randomUUID().slice(0, 8),
  password = randomUUID() + "Q1!",
  name = "Тест Турист",
  contact = "+37529" + String(parseInt(id, 16) % 1e7).padStart(7, "0"),
  company = "Тест Тревел " + id;
const errors = [],
  clients = new Map(),
  refs = new Set();
async function tab() {
  const p = await browser.newPage({
    baseURL: url.origin,
    locale: "ru-RU",
    proxy: lan?.proxy,
  });
  p.setDefaultTimeout(15000);
  p.setDefaultNavigationTimeout(20000);
  p.on("pageerror", (e) => errors.push(e.message.split("\n")[0].slice(0, 100)));
  await p.route("**/*", (route) =>
    new URL(route.request().url()).origin === url.origin
      ? route.continue()
      : route.abort(),
  );
  return p;
}
const [a, t, g] = await Promise.all([tab(), tab(), tab()]);
async function go(p, path) {
  assert.equal(new URL(path, url.origin).origin, url.origin);
  const res = await p.goto(path);
  assert(res.ok(), String(res.status()));
}
const field = (p, n) => p.locator('[name="' + n + '"]');
const btn = (p, name) => p.getByRole("button", { name, exact: true });
async function fill(p, data) {
  for (const [key, value] of Object.entries(data))
    await field(p, key).fill(value);
}
const submit = (p) =>
  p.locator("form button[type=submit]:visible").last().click();
async function post(p, fn, endpoint) {
  const [res] = await Promise.all([
    p.waitForResponse(
      (r) =>
        r.request().method() === "POST" &&
        (!endpoint || new URL(r.url()).pathname === endpoint),
    ),
    fn(),
  ]);
  if (!res.ok() && res.status() !== 303)
    throw Error(
      new URL(res.url()).pathname +
        " " +
        res.status() +
        " " +
        (await res.json().catch(() => ({}))).error,
    );
  return res;
}
async function navigate(p, fn) {
  await Promise.all([p.waitForEvent("load"), fn()]);
}
async function login(p, admin, email, pass, code) {
  await go(p, admin ? "/admin/login" : "/agents/login");
  await fill(p, { email, password: pass, ...(code ? { code } : {}) });
  await post(p, () => submit(p), "/api/auth/login");
  await p.waitForURL((u) => !u.pathname.endsWith("/login"));
}
async function crm(ref) {
  const rows = await a.evaluate(async (reference) => {
    const res = await fetch("/api/crm");
    if (!res.ok) throw new Error("CRM " + res.status);
    return (await res.json()).records.filter(
      (r) => r.kind === "deal" && r.data.reference === reference,
    );
  }, ref);
  assert.equal(rows.length, 1);
  return rows[0];
}
async function check(p, product, booking, { chat, notes, agency }) {
  const ref = (await p.locator(".status-label").innerText()).split(" ")[1];
  assert(ref && !refs.has(ref));
  refs.add(ref);
  const deal = await crm(ref);
  assert.equal(deal.id, "web:" + ref);
  assert.equal(deal.data.product, product);
  assert.equal(deal.data.contact, contact);
  assert.equal(deal.data.customer, agency ? company : name);
  assert(deal.client);
  if (!clients.has(agency)) clients.set(agency, deal.client);
  assert.equal(deal.client, clients.get(agency));
  if (notes) assert(deal.data.wishes.includes(notes));
  if (chat) {
    assert.equal(deal.data.entryChannel, "chat");
    assert.equal(deal.data.promo, "VIPTEST");
    assert(deal.data.campaign.includes(id));
  }
  await go(a, "/admin/crm");
  await a.locator(".loading").waitFor({ state: "hidden", timeout: 20000 });
  await a.getByLabel("Глобальный поиск").fill(ref);
  await a.locator(".search-results button").first().click();
  const dialog = a.locator(".crm-dialog");
  await dialog.getByText(ref, { exact: false }).first().waitFor();
  if (!booking) {
    await post(
      a,
      () =>
        dialog.getByLabel("Этап сделки").selectOption({ label: "В работе" }),
      "/api/crm",
    );
    await p.reload();
    await p.locator("dd").filter({ hasText: "В работе" }).waitFor();
    assert.equal((await crm(ref)).data.status, "В работе");
  }
  console.log("OK", agency ? "B2B" : "B2C", product, ref);
  return ref;
}
async function search(p, path, agency, variant) {
  await go(p, path + agency);
  const form = p.locator(".search-form");
  if (path === "/flights") {
    await field(form, "to").fill("оаэ");
    await p.getByRole("option").first().waitFor();
    await fill(form, { from: "Москва", to: "Казань" });
    await field(form, "date").focus();
  }
  if (variant === "hotel") await fill(form, { place: "Анталья" });
  await navigate(p, () => form.locator("button[type=submit]").click());
  assert.equal(new URL(p.url()).pathname, path);
  assert(new URL(p.url()).search);
  if (path === "/flights")
    await p.getByText("Оставить заявку", { exact: true }).first().click();
  else if (variant === "hotel")
    await p.getByText("Оставить заявку на подбор отеля").click();
  else
    await p
      .locator('a.button[href^="' + path + '/"]')
      .first()
      .click();
  await p.waitForURL((u) => u.pathname.startsWith(path + "/"));
}
async function apply(p, path, product, agency = "", variant = "") {
  console.log("Test", path, variant);
  const chat = variant === "chat";
  if (!chat) {
    if (
      ["/tours", "/flights", "/hotels", "/bus-tours", "/excursions"].includes(
        path,
      )
    )
      await search(p, path, agency, variant);
    else await go(p, path + agency);
  }
  const form = p.locator("form.stage-form,form.request-form");
  await form.waitFor();
  const booking = !!(await field(form, "traveler").count());
  assert.equal(
    booking,
    path === "/excursions" ||
      Boolean(agency && ["/tours", "/bus-tours"].includes(path)),
  );
  let notes = "";
  if (path === "/custom-travel") {
    notes = "Пожелания " + id;
    await field(form, "journey").selectOption(variant);
    await fill(form, { place: "Беларусь", budget: "3210", notes });
  }
  if (path === "/translations") {
    await form.locator(".document-list input").first().fill("2");
    await form.locator(".certification input").check();
    await form.locator("select").last().selectOption("true");
    notes = "С заверением";
  }
  if (path === "/contacts/feedback") {
    notes = "Свяжитесь со мной " + id;
    await fill(form, { message: notes });
  }
  if (chat) {
    await form.locator(".promo-field input").fill("VIPTEST");
    await form.locator(".promo-field button").click();
    await form.locator(".promo-field [role=status]").waitFor();
  }
  if (booking)
    for (const traveler of await field(form, "traveler").all())
      await traveler.fill(name);
  else await fill(form, { name });
  await fill(form, { contact });
  assert.equal(await form.evaluate((f) => f.checkValidity()), false);
  await field(form, "consent").check();
  assert(await form.evaluate((f) => f.checkValidity()));
  await post(
    p,
    () => form.locator("button[type=submit]").click(),
    booking ? "/api/bookings" : "/api/requests",
  );
  await p.waitForURL(booking ? "**/orders/*" : "**/request-status/*");
  if (["/visas", "/translations"].includes(path))
    await btn(p, "Посмотреть заявку").click();
  return check(p, product, booking, { chat, agency, notes });
}
async function services(p, agency = "") {
  const order = await apply(p, "/tours", "Туры", agency);
  if (agency) await orders(order, agency);
  await apply(p, "/bus-tours", "Туры", agency);
  await apply(p, "/visas", "Визы", agency);
  await apply(p, "/translations", "Переводы", agency);
  await apply(p, "/hotels", "Отели", agency);
  await apply(p, "/hotels", "Отели", agency, "hotel");
  await apply(p, "/flights", "Авиабилеты", agency);
  await apply(p, "/custom-travel", "Туры", agency, "tour");
  await apply(p, "/custom-travel", "Экскурсии", agency, "excursion");
  return apply(p, "/excursions", "Экскурсии", agency);
}

async function agencySetup() {
  const email = "office" + id + "@example.com",
    unp = String((parseInt(id, 16) % 1e8) + 100000000);
  for (const i of [0, 1]) {
    const title = i ? company + " филиал" : company;
    await go(g, "/agents/register");
    await fill(g, {
      name: title,
      unp: String(+unp + i),
      contactName: name,
      email,
      phone: "+37533" + contact.slice(-7),
      password,
      confirmPassword: password,
    });
    await field(g, "document").setInputFiles({
      name: "sample.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("Демонстрационный договор " + id),
    });
    if (i)
      await field(g, "attachments").setInputFiles({
        name: "annex.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from("%PDF-1.4\n%%EOF"),
      });
    await field(g, "consent").check();
    await post(g, () => submit(g), "/api/agency/register");
    await g.waitForURL("**/agents/login?registered=1");
    await go(a, "/admin");
    const row = a.locator("#agency-review li").filter({ hasText: title });
    await navigate(a, () =>
      post(a, () => btn(row, "Активировать").click(), "/api/agency"),
    );
    const record = a
      .locator("#commissions details")
      .filter({ hasText: String(+unp + i) });
    await record.locator("summary").click();
    await fill(record, { percent: "7" });
    await post(a, () => btn(record, "Сохранить").click(), "/api/agency");
    await record.getByText(/Сохранено · 7%/).waitFor();
  }
  await login(g, false, email, password);
  const choice = field(g, "agency");
  await choice.selectOption({ label: company });
  const agency = "?agency=" + (await choice.inputValue());
  await navigate(g, () => btn(g, "Открыть").click());
  assert.equal(new URL(g.url()).search, agency);
  await go(g, "/agents/finance" + agency);
  await g.getByText(/Комиссия для новых бронирований — 7%/).waitFor();
  await go(g, "/agents/selections" + agency);
  await fill(g, { title: "Предложения " + id });
  await field(g, "offers").first().check();
  await post(g, () => submit(g), "/api/agency");
  await g.waitForURL("**/selections/*");
  await go(t, g.url());
  await t
    .getByText("Предложения " + id, { exact: true })
    .first()
    .waitFor();
  await go(g, "/agents/team" + agency);
  const coworker = "member" + id + "@example.com";
  await fill(g, { email: coworker });
  await field(g, "role").selectOption("viewer");
  await post(g, () => submit(g), "/api/agency");
  const m = await tab();
  await go(m, await g.locator("input[readonly]").inputValue());
  await fill(m, { email: coworker, password });
  await post(m, () => submit(m), "/api/agency");
  await m.waitForURL("**/agents/login?invited=1");
  await login(m, false, coworker, password);
  await m.locator(".agency-links").first().waitFor();
  await go(m, "/agents/selections" + agency);
  await m
    .getByText("Предложения " + id)
    .first()
    .waitFor();
  assert.equal(await field(m, "title").count(), 0);
  await m.close();
  console.log(
    "OK agency registration, approval, commission, switch, client selection and viewer invitation",
  );
  return agency;
}
async function orders(ref, agency) {
  const link = g.url();
  await go(a, link);
  await fill(a, { price: "2311" });
  await navigate(a, () =>
    post(a, () => btn(a, "Согласовать с агентом").click()),
  );
  assert.equal((await crm(ref)).web.status, "price_changed");
  await g.reload();
  await navigate(g, () =>
    post(g, () => btn(g, "Согласиться с новой ценой").click()),
  );
  assert.equal((await crm(ref)).web.status, "confirmed");
  assert.equal((await crm(ref)).web.amount, 2311);
  await a.reload();
  const date = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  await fill(a, { dueAt: date });
  await navigate(a, () => post(a, () => btn(a, "Сохранить срок").click()));
  assert.equal(await field(a, "dueAt").inputValue(), date);
  await go(g, "/agents/orders" + agency);
  await fill(g, { reference: ref });
  await navigate(g, () =>
    g.locator("form.order-actions button").first().click(),
  );
  await g.getByText(ref, { exact: false }).first().waitFor();
  assert.equal(
    await g.locator('a[href^="/orders/"]').first().getAttribute("href"),
    new URL(link).pathname,
  );
  await go(g, link);
  await g.getByLabel("Что изменить в заказе").fill("Изменить дату " + id);
  await navigate(g, () => post(g, () => btn(g, "Запросить изменение").click()));
  assert.equal((await crm(ref)).web.status, "pending");
  await a.reload();
  await navigate(a, () =>
    post(a, () => btn(a, "Подтвердить тестовую бронь").click()),
  );
  assert.equal((await crm(ref)).web.status, "confirmed");
  console.log("OK order repricing, due date, agency filter");
}

async function chat() {
  const p = await tab();
  await go(p, "/?utm_campaign=" + id);
  await p.locator(".chat-trigger").click();
  for (const topic of ["Автобусные туры", "Туры"]) {
    await btn(p.locator(".chat-options"), topic).click();
    await btn(p, "Показать варианты").click();
    await p.locator(".chat-result").first().waitFor();
  }
  await p.locator(".chat-result").first().click();
  await p.waitForURL("**/tours/*");
  await apply(p, "/tours", "Туры", "", "chat");
  await p.close();
  await go(t, "/");
  await t.locator(".chat-trigger").click();
  const live = t.locator(".live-chat");
  await fill(live, { body: "Отели Анталья" });
  await post(t, () => btn(live, "Спросить").click(), "/api/chat");
  await live.locator(".chat-greeting").first().waitFor();
  await btn(live, "Обратиться к сотруднику").click();
  const question = "Как изменить дату поездки " + id,
    answer = "Уточните новую дату " + id;
  await fill(live, { body: question });
  await field(live, "consent").check();
  await post(t, () => btn(live, "Отправить").click(), "/api/chat");
  await live.getByText(question, { exact: false }).waitFor();
  await go(a, "/admin/messages");
  await a
    .locator(".dialog-log")
    .filter({ hasText: question })
    .first()
    .waitFor();
  await fill(a, { body: answer });
  await navigate(a, () =>
    post(a, () => btn(a, "Ответить").click(), "/api/admin/messages"),
  );
  await t.bringToFront();
  await live.getByText(answer, { exact: false }).waitFor({ timeout: 15500 });
  console.log("OK chat, visitor response, campaign and promo");
}
async function staff() {
  const email = "staff" + id + "@example.com";
  await go(a, "/admin/staff");
  await fill(a, { email });
  await field(a.locator("form.stage-form"), "role").selectOption("editor");
  await post(
    a,
    () => btn(a, "Создать приглашение").click(),
    "/api/admin/staff",
  );
  const m = await tab();
  await go(m, await a.locator("input[readonly]").inputValue());
  await btn(m, "Создать ключ").click();
  const secret = await m.locator("form code").innerText();
  const key = Buffer.from(
    secret
      .split("")
      .map((s) =>
        "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
          .indexOf(s)
          .toString(2)
          .padStart(5, "0"),
      )
      .join("")
      .match(/.{8}/g)
      .map((s) => parseInt(s, 2)),
  );
  function otp(offset) {
    const counter = Buffer.alloc(8);
    counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000) + offset));
    const hash = createHmac("sha1", key).update(counter).digest();
    return String(
      (hash.readUInt32BE(hash.at(-1) & 15) & 0x7fffffff) % 1000000,
    ).padStart(6, "0");
  }
  await fill(m, { password, code: otp(0) });
  await post(
    m,
    () => btn(m, "Завершить регистрацию").click(),
    "/api/admin/staff",
  );
  await m.waitForURL("**/admin/login");
  await login(m, true, email, password, otp(1));
  await m.locator(".content-editor-nav").waitFor();
  await logout(m);
  await m.close();
  await a.reload();
  const row = a.locator("article").filter({ hasText: email });
  await field(row, "role").selectOption("analyst");
  await navigate(a, () =>
    post(a, () => btn(row, "Сменить роль").click(), "/api/admin/staff"),
  );
  await row.getByText(/Аналитик отчётов · подключён/).waitFor();
  console.log("OK staff invitation, OTP, role");
}
async function logout(p) {
  await navigate(p, () =>
    post(
      p,
      () => p.locator('form[action^="/api/auth/logout"] button').click(),
      "/api/auth/logout",
    ),
  );
  await p.waitForURL(
    (u) => u.pathname === (p === g ? "/agents" : "/admin/login"),
  );
  await go(p, p === g ? "/agents/cabinet" : "/admin");
  assert.equal(
    new URL(p.url()).pathname,
    p === g ? "/agents/login" : "/admin/login",
  );
}
async function admin() {
  await go(a, "/admin/reports");
  await fill(a, { from: "2026-01-01", to: "2027-12-31" });
  await navigate(a, () => btn(a, "Показать").click());
  assert.equal(new URL(a.url()).searchParams.get("from"), "2026-01-01");
  await go(a, "/admin/content");
  const sections = await a
    .locator('.content-editor-nav a[href*="section="]')
    .evaluateAll((links) => links.map((el) => el.getAttribute("href")));
  assert(sections.length > 5);
  for (const path of sections) {
    console.log("Test", path);
    await go(a, path);
    const form = a.locator("form.inventory,form.stage-form");
    await post(
      a,
      () =>
        form
          .getByRole("button", {
            name: /Сохранить раздел|Опубликовать изменения/,
          })
          .click(),
      "/api/admin/catalog",
    );
    await form
      .locator("[role=status]")
      .filter({ hasText: /сохранены|опубликованы/ })
      .first()
      .waitFor();
  }
  await go(a, "/admin/agents");
  const title = "Для партнёров " + id;
  await a.getByLabel("Заголовок страницы").fill(title);
  await post(
    a,
    () => btn(a, "Сохранить страницу").click(),
    "/api/admin/agency-content",
  );
  await go(t, "/agents");
  await t.getByText(title, { exact: true }).first().waitFor();
  console.log(
    "OK reports, " + sections.length + " editor sections, agency page",
  );
}
try {
  if (lan) {
    await go(t, "/");
    assert.equal(await t.evaluate(() => window.isSecureContext), false);
    assert.equal(await t.evaluate(() => typeof crypto.randomUUID), "undefined");
    console.log("LAN HTTP without native randomUUID");
  }
  await login(a, true, "admin@viptours.test", adminPassword);
  const agency = await agencySetup();
  await go(t, "/");
  for (let i = 0; i < 3; i++) await btn(t, "Продолжить").click();
  await btn(t, "Показать туры").click();
  await t.waitForURL("**/tours?*");
  await t.locator(".tour-card").first().waitFor();
  const excursion = await services(t);
  const order = t.url();
  await t.getByText("Открыть ваучер").click();
  await t.locator("h1").filter({ hasText: "Ваучер" }).waitFor();
  await go(t, order);
  await navigate(t, () => post(t, () => btn(t, "Отменить бронь").click()));
  assert.equal((await crm(excursion)).web.status, "cancelled");
  await apply(t, "/contacts/feedback", "Обращения");
  await services(g, agency);
  assert.equal(new Set(clients.values()).size, 2);
  await chat();
  await staff();
  await admin();
  await go(g, "/agents/cabinet");
  await logout(g);
  await go(a, "/admin");
  await logout(a);
  assert.equal(refs.size, 22);
  assert.deepEqual(errors, []);
  console.log("PASS", refs.size, "unique deals, no page exceptions");
} finally {
  await browser.close();
  lan?.close();
}
