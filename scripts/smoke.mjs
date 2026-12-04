import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const origin = new URL(process.argv[2] ?? "http://localhost:5173");
assert(["localhost", "127.0.0.1"].includes(origin.hostname), "Use this smoke test with the local test database.");

const send = (payload) => fetch(new URL("/api/requests", origin), {
  method: "POST",
  headers: { "Content-Type": "application/json", Origin: origin.origin },
  body: JSON.stringify(payload),
});

const home = await fetch(origin);
assert.equal(home.status, 200);
assert.match(await home.text(), /Как хотите отдохнуть\?/);

const query = new URLSearchParams({
  format: "sea", country: "turkey", city: "Минск", from: "2027-06-14", to: "2027-06-21",
  minNights: "7", maxNights: "10", adults: "2", children: "0", budget: "5000",
});
const results = await fetch(new URL(`/tours?${query}`, origin));
assert.equal(results.status, 200);
assert.match(await results.text(), /Неделя в Анталье/);
query.set("budget", "100");
const empty = await fetch(new URL(`/tours?${query}`, origin));
assert.match(await empty.text(), /Подходящих туров пока нет/);

const request = {
  tourSlug: "antalya-sea", adults: 2, children: 0, name: "Тестовый турист", contact: "demo@example.com",
  consent: true, idempotencyKey: randomUUID(),
};
assert.equal((await send({ ...request, contact: "некорректный контакт" })).status, 400);
assert.equal((await send({ ...request, consent: false })).status, 400);

const duplicates = await Promise.all([send(request), send(request)]);
assert.deepEqual(duplicates.map((item) => item.status).sort(), [200, 201]);
const [first, second] = await Promise.all(duplicates.map((item) => item.json()));
assert.deepEqual(first, second);
assert.match(first.reference, /^VT-[0-9A-F]{12}$/);
assert.match(first.statusPath, /^\/request-status\/[0-9a-f]{64}$/);
assert.equal((await send({ ...request, adults: 3 })).status, 409);

const status = await fetch(new URL(first.statusPath, origin));
assert.equal(status.status, 200);
const body = await status.text();
assert(body.includes(first.reference));
assert(body.includes("Тестовая заявка принята"));
assert(!body.includes(request.contact));
assert.equal((await fetch(new URL(`/request-status/${"0".repeat(64)}`, origin))).status, 404);
console.log("OK: home, filtered and empty search, form validation, duplicate handling, and protected request status");
