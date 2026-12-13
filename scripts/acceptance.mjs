import assert from "node:assert/strict";
import { randomInt, randomUUID } from "node:crypto";

const origin = new URL(process.argv[2] ?? "http://127.0.0.1:5187");
assert(["localhost", "127.0.0.1"].includes(origin.hostname), "Use this script only with the local test database.");
assert(process.env.VIPTOURS_DISPOSABLE_DB === "yes", "This test replaces catalog data. Run only on a fresh isolated database with VIPTOURS_DISPOSABLE_DB=yes.");
let cookie = "";

async function call(path, { data, form, auth = true, status = 200, method } = {}) {
  const session = typeof auth === "string" ? auth : auth ? cookie : "";
  const headers = { Origin: origin.origin, ...(session ? { Cookie: session } : {}), ...(data ? { "Content-Type": "application/json" } : {}) };
  const response = await fetch(new URL(path, origin), { method: method ?? (data || form ? "POST" : "GET"), headers, body: data ? JSON.stringify(data) : form, redirect: "manual" });
  assert.equal(response.status, status, `${path}: ${response.status === status ? "" : (await response.text()).slice(0, 340)}`);
  return response;
}

const application = { name:"Тестовый турист", contact:"demo@example.com", consent:true };
const booking = { travelers:["Тестовый турист"], contact:"demo@example.com", participants:1, consent:true };
const create = async (path, data, auth = false) => (await call(path, { data:{ ...data, idempotencyKey:randomUUID() }, auth, status:201 })).json();
const change = (path, action, auth = false, status = 200) => call(path.replace("/orders/", "/api/bookings/"), { data: typeof action === "string" ? { action } : action,auth,status });
const contains = async (path, text, auth = true) => assert((await (await call(path, {auth})).text()).includes(text), `${path}: missing ${text}`);
const signIn = async (role, email, password, status = 200) => {
  const response = await call("/api/auth/login", { data: { role, email, password }, auth: false, status });
  const session = response.headers.getSetCookie().map((entry) => entry.split(";")[0]).join("; ");
  if (status === 200) assert(session, "A session cookie is required after successful sign-in");
  return session;
};

for (const path of ["/", "/tours", "/bus-tours", "/excursions", "/flights", "/hotels", "/visas", "/translations", "/custom-travel", "/agents", "/reviews", "/promotions", "/privacy", "/contacts/feedback"]) await call(path, {auth:false});
const moved = await call("/contactsru", {status:308,auth:false});
assert(moved.headers.get("location")?.endsWith("/contacts"));
await contains(`/bus-tours?place=${encodeURIComponent("Гродно")}`,"Выходные в Гродно",false);
const bus = await create("/api/requests", { ...application, service:"bus",offer:"grodno",adults:2,children:0 });
await contains(bus.statusPath,"Выходные в Гродно",false);
const visa = await create("/api/requests", { ...application, service:"visa",offer:"italy-tourist",contact:"+375 29 000 00 00" });
await contains(visa.statusPath,"Спасибо за заявку!",false);
const trans = { service:"translation",from:"Русский",to:"Английский",items:{passport:2,diploma:1},rush:true,certified:true };
const quote = await (await call("/api/requests/quote", { data:trans,auth:false })).json();
assert.equal(quote.total, 219);
const translated = await create("/api/requests", { ...application,...trans });
await contains(translated.statusPath,"Паспорт × 2",false);
const custom = await create("/api/requests", { ...application,service:"custom",journey:"tour",place:"Грузия",from:"2027-06-14",to:"2027-06-20",adults:2,children:1,budget:4500,notes:"Тестовая поездка" });
await contains(custom.statusPath,"Тестовая поездка",false);
console.log("OK: sections, legacy redirect, bus tour, visa, translation, custom request");

const lodging = { place:"Минск", checkIn:"2027-06-14", checkOut:"2027-06-18", adults:3, children:1, stars:3, meal:"breakfast" };
const lodgingQuery = new URLSearchParams(lodging);
const hotelOrder = {...lodging, service:"hotel", offer:"minsk-city", expectedTotal:1440};
const listedHotels = (await (await call(`/hotels?${lodgingQuery}`, {auth:false})).text()).replaceAll("<!-- -->", "");
assert(listedHotels.includes("<h3>Минск Сити</h3>") && !listedHotels.includes("<h3>Минск Парк</h3>"), "The breakfast filter must narrow the hotel results");
await contains(`/hotels/minsk-city?${lodgingQuery}`, "Номеров", false);
const hotelQuote = await (await call("/api/requests/quote", {data:hotelOrder,auth:false})).json();
assert.equal(hotelQuote.total, 1440);
await call("/api/requests/quote", {data:{...hotelOrder,expectedTotal:1},auth:false,status:409});
await call("/api/requests/quote", {data:{...hotelOrder,checkOut:lodging.checkIn},auth:false,status:400});
const hotelLead = await create("/api/requests", {...application,...hotelOrder});
await contains(hotelLead.statusPath,"Минск Сити",false);
await contains(hotelLead.statusPath,"18 июня",false);
const alternate = {...lodging,place:"Осло"};
await contains(`/hotels?${new URLSearchParams(alternate)}`,"Оставить заявку на подбор отеля",false);
const manualHotel = await create("/api/requests", {...application,...alternate,service:"hotel",offer:"request",expectedTotal:0});
await contains(manualHotel.statusPath,"Осло",false);
console.log("OK: hotels search, stay total, database request, stale quote, unavailable destination");

const flightLead = { ...application, contact:"+375 29 000 00 00", service:"flight", from:"Москва", to:"Минск", date:"2027-06-14", returnDate:"", passengers:1, cabin:"economy", time:"morning", offer:"demo-mow-msq-1", expectedTotal:345 };
const flightFilter = new URLSearchParams({from:flightLead.from,to:flightLead.to,date:flightLead.date,time:"morning",cabin:"economy"});
const resultHtml = await (await call(`/flights?${flightFilter}`,{auth:false})).text();
assert(resultHtml.includes("09:15") && !resultHtml.includes("18:45") && resultHtml.includes("345"));
await call("/api/requests",{data:{...flightLead,expectedTotal:1,idempotencyKey:randomUUID()},auth:false,status:409});
await call("/api/requests",{data:{...flightLead,contact:"demo@example.com",idempotencyKey:randomUUID()},auth:false,status:400});
const airfareRequest = await create("/api/requests",flightLead);
await contains(airfareRequest.statusPath,"Менеджер проверяет наличие мест",false);
await contains(airfareRequest.statusPath,"345",false);
const manualFlight = await create("/api/requests",{...flightLead,to:"Рим",offer:"",expectedTotal:undefined});
await contains(manualFlight.statusPath,"Москва → Рим",false);
console.log("OK: flight filters, markup, phone callback, stale price, request for unlisted route");

const estimateSearch = { service:"flight", offer:"route-estimate", from:"Москва", to:"Казань", date:"2027-06-14", returnDate:"", passengers:1, cabin:"economy", time:"morning" };
const encodeFlight = ({ service, offer, ...search }) => new URLSearchParams(search);
const estimateTotal = async (data) => (await (await call("/api/requests/quote", { data, auth:false })).json()).total;
const expectedTotal = await estimateTotal({ ...estimateSearch, expectedTotal:276 });
assert.equal(expectedTotal, 276, "Moscow–Kazan estimate includes the 15% service fee");
const searchQuery = encodeFlight(estimateSearch);
await contains(`/flights?${searchQuery}`, "/flights/route-estimate?", false);
await contains(`/flights/route-estimate?${searchQuery}`, "276 BYN", false);
await call("/api/requests", {data:{...application,...estimateSearch,contact:flightLead.contact,expectedTotal:1,idempotencyKey:randomUUID()},auth:false,status:409});
const estimateRequest = await create("/api/requests", {...application,...estimateSearch,contact:flightLead.contact,expectedTotal});
await contains(estimateRequest.statusPath, "Расчётный бюджет со сбором 15%", false);
await contains(estimateRequest.statusPath, "276 BYN", false);
const businessRoundTrip = { ...estimateSearch, returnDate:"2027-06-18", passengers:2, cabin:"business" };
assert.equal(await estimateTotal({...businessRoundTrip,expectedTotal:expectedTotal*8}), expectedTotal*8);
const unknownLocation = { ...estimateSearch, to:"Город вне справочника" };
await contains(`/flights?${encodeFlight(unknownLocation)}`, "Общий ориентир", false);
assert.equal(await estimateTotal({...unknownLocation,expectedTotal:517.50}), 517.50);
await call("/api/requests/quote", {data:{...estimateSearch, to:estimateSearch.from,expectedTotal},auth:false,status:400});
console.log("OK: flight estimate, round trip, business cabin, unknown city, server-side price and callback");

const priceSamples = [
  {from:"Минск", to:"Дубай", date:"2026-12-22", total:1974.70},
  {from:"Минск", to:"Дубай", date:"2027-01-19", total:1671.17},
  {from:"Минск", to:"Дубай", date:"2027-02-16", total:2337.54},
  {from:"Стамбул", to:"Абу-Даби", date:"2026-12-22", total:718.71},
  {from:"Стамбул", to:"Абу-Даби", date:"2027-01-19", total:474.49},
  {from:"Стамбул", to:"Абу-Даби", date:"2027-02-16", total:621.02},
  {from:"IST", to:"AUH", date:"2027-02-16", total:847.80},
  {from:"Дубай", to:"Минск", date:"2027-02-16", total:851},
  {from:"Минск", to:"Дубай", date:"2028-02-16", total:851},
  {from:"Москва", to:"Санья", date:"2027-01-02", total:2529.43},
  {from:"Москва", to:"Санья", date:"2027-01-03", total:1460.50},
];
const today = new Date().toISOString().slice(0, 10);
for (const {total, ...params} of priceSamples.filter(({date}) => date >= today)) {
  const data = {...estimateSearch, ...params, expectedTotal:total};
  assert.equal(await estimateTotal(data), total, JSON.stringify(params));
}
const calibrationTrip = {...estimateSearch, from:"Минск", to:"Дубай", date:"2027-02-16", returnDate:"2027-03-04", expectedTotal:3188.54};
if (calibrationTrip.date >= today) {
  assert.equal(await estimateTotal(calibrationTrip), 3188.54);
  const routeQuery = encodeFlight(calibrationTrip);
  await contains(`/flights?${routeQuery}`, "Одна сторона оценена по сохранённой цене", false);
  await contains(`/flights/route-estimate?${routeQuery}`, "Одна сторона оценена по сохранённой цене", false);
  const lead = await create("/api/requests", {...application,...calibrationTrip,contact:flightLead.contact});
  await contains(lead.statusPath, "Одна сторона оценена по сохранённой цене", false);
}
console.log("OK: monthly flight prices, airport selection, independent legs and fallback outside observed months");

if (process.env.VIPTOURS_TEST_INTERCITY === "1") {
  const search = {from:"Минск",to:"Санья",date:"2027-06-14",returnDate:"",passengers:1,cabin:"economy",time:"any"};
  const filter = new URLSearchParams(search);
  const searchPage = await (await call(`/flights?${filter}`, {auth:false})).text();
  assert(searchPage.includes("Источник: ИНТЕРСИТИ"));
  const programId = searchPage.match(/href="\/flights\/(intercity-[a-f0-9]{20})\?/)?.[1];
  assert(programId, "The Intercity result must link to the request form");
  await contains(`/flights/${encodeURIComponent(programId)}?${filter}`, "Цена по запросу", false);
  const request = await create("/api/requests", {...application,...search,service:"flight",offer:programId,contact:"+375 29 000 00 00"});
  await contains(request.statusPath, "Полётная программа ИНТЕРСИТИ", false);
  await call("/api/requests",{data:{...application,...search,from:"Санья",to:"Минск",service:"flight",offer:programId,contact:"+375 29 000 00 00",idempotencyKey:randomUUID()},auth:false,status:409});
  const countrySearch = {...search,to:"оаэ"};
  const countryFilter = new URLSearchParams(countrySearch);
  const countryPage = (await (await call(`/flights?${countryFilter}`, {auth:false})).text()).replaceAll("<!-- -->", "");
  const dubaiId = countryPage.match(/href="\/flights\/(intercity-[a-f0-9]{20})\?/)?.[1];
  assert(countryPage.includes("Минск → Дубай") && dubaiId, "The UAE search must return a link for Dubai");
  const dubaiForm = (await (await call(`/flights/${dubaiId}?${countryFilter}`, {auth:false})).text()).replaceAll("<!-- -->", "");
  assert(dubaiForm.includes("<h1>Минск → Дубай</h1>"));
  const dubai = await create("/api/requests", {...application,...countrySearch,service:"flight",offer:dubaiId,contact:"+375 29 000 00 00"});
  await contains(dubai.statusPath, "Минск → Дубай", false);
  const egypt = (await (await call(`/flights?${new URLSearchParams({...search,to:"Египет"})}`, {auth:false})).text()).replaceAll("<!-- -->", "");
  assert(egypt.includes("Минск → Хургада") && egypt.includes("Минск → Шарм-Эль-Шейх"), "Country search must include destinations in merged table rows");
  console.log("OK: Intercity source, city and country search, request details and wrong direction rejected");
}

const excursion = { ...booking, kind:"excursion",offer:"castles-guide",date:"2027-06-14" };
const hold = await create("/api/bookings", { ...excursion,participants:5,travelers:Array(5).fill("Тестовый турист"),acceptedPrice:400 });
const more = { ...excursion, acceptedPrice:80, idempotencyKey:randomUUID() };
const parallel = await Promise.all([more, { ...more,idempotencyKey:randomUUID() }].map((data) => fetch(new URL("/api/bookings",origin),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)})));
assert.deepEqual(parallel.map((item) => item.status).sort(),[201,409]);
const last = await parallel.find((item) => item.status === 201).json();
await contains(`${last.statusPath}/document`,"Ваучер",false);
await change(hold.statusPath,"cancel");
await change(last.statusPath,"cancel");

const flight = { ...booking,kind:"flight",offer:"msq-ist-101",fare:"standard",date:"2027-06-14",returnDate:"2027-06-21",acceptedPrice:940 };
const password = process.env.VIPTOURS_TEST_ADMIN_PASSWORD;
assert(password, "Set VIPTOURS_TEST_ADMIN_PASSWORD to the local Docker administrator password.");
const adminCookie = await signIn("admin", process.env.VIPTOURS_TEST_ADMIN_EMAIL ?? "admin@viptours.test", password);
await call("/api/bookings",{ data:{...flight,acceptedPrice:1,idempotencyKey:randomUUID()},auth:false,status:409 });
const air = await create("/api/bookings",flight);
await contains(air.statusPath,"Ожидает оплаты",false);
await call(`${air.statusPath}/document`,{auth:false,status:404});
await change(air.statusPath,"decline",false,401);
await change(air.statusPath,"decline",adminCookie);
await contains(air.statusPath,"Платёж отклонён",false);
await change(air.statusPath,"delay",adminCookie);
await contains(air.statusPath,"Платёж обрабатывается",false);
await change(air.statusPath,"pay",adminCookie);
await change(air.statusPath,"pay",adminCookie);
await contains(`${air.statusPath}/document`,"Маршрут-квитанция",false);
await change(air.statusPath,"refund");
await change(air.statusPath,"refund_confirm",adminCookie);
await contains(air.statusPath,"Возвращено",false);
console.log("OK: last seats, decline/delay/payment retry, ticket, refund");

cookie = adminCookie;
const guestAdmin = await call("/admin/content", { auth: false, status: 307 });
assert.match(guestAdmin.headers.get("location"), /^\/admin\/login/);
const guestCabinet = await call("/agents/cabinet", { auth: false, status: 307 });
assert.match(guestCabinet.headers.get("location"), /^\/agents\/login/);
const processHotel = { reference:hotelLead.reference, previous:"received", status:"in_progress" };
await call("/api/admin/requests",{data:processHotel,auth:false,status:401});
await contains("/admin",hotelLead.reference);
await call("/api/admin/requests",{data:processHotel});
await call("/api/admin/requests",{data:processHotel,status:409});
await contains(hotelLead.statusPath,"В работе",false);
console.log("OK: public pages, individual guest requests, admin authentication and request inbox");

const agencyPassword = "Test-agency-password-2027";
const register = async () => {
  const registration = new FormData();
  const serial = randomInt(100000000,999999999);
  const name = `Тестовое агентство ${serial}`;
  const email = `agency-${serial}@example.com`;
  for (const [key,value] of Object.entries({ name, unp:String(serial), email, contactName:"Тестовый агент", phone:"+375 29 000 00 00", consent:"on", password:agencyPassword, confirmPassword:agencyPassword })) registration.set(key,value);
  registration.set("document", new Blob(["Демонстрационный договор"],{type:"text/plain"}),"sample.txt");
  await call("/api/agency/register",{form:registration,auth:false,status:201});
  await signIn("agent",email,agencyPassword,403);
  const html = await (await call("/admin")).text();
  const segment = html.slice(html.indexOf(name));
  const id = segment.match(/href="\/api\/agency\/document\/([a-f0-9-]{36})\?file=0"/)?.[1];
  assert(id, "The pending registration should have a document");
  assert((await (await call(`/api/agency/document/${id}`)).text()).includes("Демонстрационный договор"));
  await call(`/api/agency/document/${id}`,{auth:false,status:401});
  await call("/api/agency",{data:{action:"review",id,status:"approved"}});
  const session = await signIn("agent",email,agencyPassword);
  await contains("/agents/cabinet",name,session);
  return { id, session };
};
const { id, session } = await register();
const other = await register();
await call(`/api/agency/document/${id}`,{auth:other.session,status:404});
await call("/api/admin/catalog",{data:{ section:"pages" },auth:session,status:403});
await call("/api/agency",{data:{action:"review",id:other.id,status:"approved"},auth:session,status:403});
const agencyPrice = { ...booking, kind:"tour",offer:"antalya-sea",date:"2027-06-14",agencyId:id,acceptedPrice:1620 };
await call("/api/bookings/quote",{data:agencyPrice,auth:other.session,status:403});
const agentOrder = await create("/api/bookings",agencyPrice,session);
await contains(agentOrder.statusPath,"Ожидает подтверждения",session);
await call(agentOrder.statusPath,{auth:false,status:404});
await call(agentOrder.statusPath,{auth:other.session,status:404});
await change(agentOrder.statusPath,"supplier_price",session,403);
await change(agentOrder.statusPath,{action:"supplier_price",newPrice:1740},adminCookie);
await contains(agentOrder.statusPath,"Нужно согласовать цену",session);
await change(agentOrder.statusPath,"confirm_price",session);
await change(agentOrder.statusPath,{action:"payment_due",dueAt:"2027-06-12"},adminCookie);
await contains(`${agentOrder.statusPath}/document?kind=invoice`,"12 июня",session);
await contains("/agents/cabinet","12 июня",session);
await change(agentOrder.statusPath,"request_change",session,400);
await change(agentOrder.statusPath,{action:"request_change",note:"Уточнить время выезда"},session);
await contains(agentOrder.statusPath,"Уточнить время выезда",session);
await contains("/agents/orders?document=waiting&reference="+agentOrder.reference,agentOrder.reference,session);
assert(!(await (await call("/agents/orders?document=issued",{auth:session})).text()).includes(agentOrder.reference));
await change(agentOrder.statusPath,"cancel",session);
await contains(`/agents/orders?agency=${id}&status=cancelled`, "Неделя в Анталье",session);
const agentAir = await create("/api/bookings",{...flight,agencyId:id},session);
await change(agentAir.statusPath,"pay",adminCookie);
await contains(`${agentAir.statusPath}/document`,"Маршрут-квитанция",session);
await change(agentAir.statusPath,"refund",session);
await change(agentAir.statusPath,"refund_confirm",adminCookie);
const selection = await (await call("/api/agency",{data:{action:"selection",id,title:"Тестовая подборка",offers:["tour:antalya-sea","bus:grodno","hotel:minsk-city"]},auth:session,status:201})).json();
await contains(selection.path,"Неделя в Анталье",false);
await contains(selection.path,"/hotels/minsk-city",false);
const agentHotel = await create("/api/requests",{...application,...hotelOrder,agencyId:id},session);
await call(agentHotel.statusPath,{status:404,auth:false});
await contains(`/agents/orders?agency=${id}`,"Минск Сити",session);
const agencyVisa = await create("/api/requests",{...application,service:"visa",offer:"italy-tourist",contact:"+375 29 000 00 00",agencyId:id},session);
await call(agencyVisa.statusPath,{status:404,auth:other.session});
console.log("OK: agency registration, approval, role isolation, price changes, due date, agent orders and share link");

const staffEmail = `staff-${randomInt(100000000,999999999)}@example.com`;
const { path: invite } = await (await call("/api/agency", { data:{ action:"invite",id,email:staffEmail,role:"viewer" },auth:session,status:201 })).json();
const token = new URL(invite,origin).searchParams.get("token");
await call("/api/agency", { data:{ action:"accept",email:staffEmail,password:agencyPassword,token },auth:false });
await call("/api/agency", { data:{ action:"accept",email:staffEmail,password:agencyPassword,token },auth:false,status:409 });
const staffCookie = await signIn("agent",staffEmail,agencyPassword);
await call(`/agents/orders?agency=${id}`,{auth:staffCookie});
await call("/api/bookings/quote",{data:agencyPrice,auth:staffCookie,status:403});
await call("/api/agency",{data:{action:"member",id,email:staffEmail,role:"agent",active:true},auth:session});
await call("/api/bookings/quote",{data:agencyPrice,auth:staffCookie});
await call("/api/agency",{data:{action:"member",id,email:staffEmail,role:"agent",active:false},auth:session});
await contains(`/agents/orders?agency=${id}`,"Доступ к агентству закрыт",staffCookie);
await call("/api/bookings/quote",{data:agencyPrice,auth:staffCookie,status:403});
await call("/api/auth/logout",{method:"POST",auth:other.session,status:303});
await call("/agents/cabinet",{auth:other.session,status:307});
console.log("OK: one-time colleague invitation, role change, blocking and session revocation");

const code = `TEST${randomInt(10000,99999)}`;
const promo = { code,active:true,audience:"agent",agencyId:id,mode:"fixed",value:25,minimum:100,starts:"2000-01-01",ends:"2099-12-31",limit:1,services:["tour"] };
await call("/api/admin/catalog",{data:{section:"pages",banner:"Проверка обновления",about:"VIP TOURS Travel",contacts:"Тестовые контакты"}});
await call("/api/admin/catalog",{data:{section:"rates",hotelPrices:{"minsk-city":190},flightMarkup:15}});
await call("/api/requests/quote",{data:hotelOrder,status:409});
const updatedHotel = await (await call("/api/requests/quote",{data:{...hotelOrder,expectedTotal:1520},auth:false})).json();
assert.equal(updatedHotel.price,1520);
await call("/api/admin/catalog",{data:{section:"rates",hotelPrices:{"minsk-city":180},flightMarkup:15}});
const agentFlightLead = await create("/api/requests",{...flightLead,agencyId:id},session);
await contains("/admin",agentFlightLead.reference);
await contains(`/agents/orders?agency=${id}`,"Подбор авиабилетов",session);
await contains("/","Проверка обновления",false);
await call("/api/admin/catalog",{data:{ section:"promotions",promo }});
await contains(`/promotions?agency=${id}`,code,session);
const promoQuote = {service:"tour",offer:"antalya-sea",adults:2,children:0,promo:code};
await call("/api/requests/quote",{data:promoQuote,auth:false,status:400});
const discount = await (await call("/api/requests/quote",{data:{...promoQuote,agencyId:id},auth:session})).json();
assert.equal(discount.total,3215);
await create("/api/requests",{...application,...promoQuote,agencyId:id},session);
await call("/api/requests/quote",{data:{...promoQuote,agencyId:id},auth:session,status:409});
await call("/api/admin/catalog",{data:{section:"promotions",promo:{...promo,active:false}}});
await call("/api/requests/quote",{data:{...promoQuote,agencyId:id},auth:session,status:400});
await contains("/admin",code);
await contains("/admin/content?section=visas","Визовый каталог");
console.log("OK: shared content, hotel tariffs, scoped promotions, coupon limit and deactivation");

await call("/admin/reports",{auth:false,status:307});
await call("/api/agency",{data:{action:"commission",id,percent:8},auth:session,status:403});
await call("/api/agency",{data:{action:"commission",id,percent:8}});
const family = {...agencyPrice,children:1,participants:2,travelers:["Тест взрослый","Тест ребёнок"],acceptedPrice:2540};
await call("/api/bookings",{data:{...family,idempotencyKey:randomUUID(),acceptedTotal:3240},auth:session,status:409});
const familyOrder = await create("/api/bookings",family,session);
await change(familyOrder.statusPath,{action:"supplier_price",newPrice:2500},adminCookie);
await change(familyOrder.statusPath,"confirm_price",adminCookie,403);
await change(familyOrder.statusPath,"confirm_price",session);
await change(familyOrder.statusPath,"pay",adminCookie);
await change(familyOrder.statusPath,"request_change",session,409);
await call("/api/agency",{data:{action:"commission",id,percent:11}});
await contains(`/agents/finance?agency=${id}`,"200 BYN",session);
await contains(familyOrder.statusPath,"Агент согласовал цену",session);
await contains("/admin/reports","200 BYN");
const refused = await create("/api/bookings",agencyPrice,session);
await change(refused.statusPath,"supplier_reject",adminCookie);
await contains(refused.statusPath,"Поставщик отказал",session);
await call(refused.statusPath+"/document",{auth:session,status:404});
console.log("OK: family price, consent, reporting, frozen commission, supplier refusal");

const mixed = {...excursion,date:"2027-06-19",participants:5,travelers:Array(5).fill("Тест"),acceptedPrice:400};
const group = await create("/api/bookings",mixed);
const finalSeat = {...excursion,date:mixed.date,acceptedPrice:80,agencyId:id,idempotencyKey:randomUUID()};
const racing = await Promise.all([session,false].map(auth => fetch(new URL("/api/bookings",origin),{
  method:"POST",headers:{"Content-Type":"application/json",...(auth?{Cookie:auth}:{})},
  body:JSON.stringify(auth ? finalSeat : {...finalSeat,agencyId:undefined,idempotencyKey:randomUUID()})
})));
assert.deepEqual(racing.map(item=>item.status).sort(),[201,409]);
const lastOrder = await racing.find(item=>item.status===201).json();
await change(group.statusPath,"cancel");
await change(lastOrder.statusPath,"cancel",session);
await call("/api/bookings/quote",{data:{...excursion,date:"2020-06-14"},status:400});
console.log("OK: one seat across public and agency users");

const couponData = {...promo,code:"AIR"+randomInt(100000,999999),mode:"percent",value:10,services:["flight"],audience:"public",agencyId:""};
const saveCode = promo => call("/api/admin/catalog",{data:{section:"promotions",promo}});
await saveCode({...couponData,ends:"2000-02-02"});
const airPromo = {...flightLead,promo:couponData.code};
await call("/api/requests/quote",{data:airPromo,auth:false,status:400});
await saveCode(couponData);
await call("/api/requests/quote",{data:{...airPromo,agencyId:id},auth:session,status:400});
assert.equal((await (await call("/api/requests/quote",{data:airPromo,auth:false})).json()).total,310.5);
const tracked = {...airPromo,acceptedTotal:310.5,idempotencyKey:randomUUID(),source:"chat",campaign:"test-summer",dialog:"Подбор рейса"};
await call("/api/requests",{data:{...tracked,acceptedTotal:340},auth:false,status:409});
await call("/api/requests",{data:tracked,auth:false,status:201});
await call("/api/requests",{data:tracked,auth:false,status:200});
await call("/api/requests/quote",{data:airPromo,auth:false,status:409});
await contains("/admin/reports","test-summer");
await contains("/admin","Подбор рейса");
const privateCode = "PRIVATE"+randomInt(100000,999999);
await saveCode({...promo,code:privateCode});
for(const path of ["/","/visas","/translations","/custom-travel","/contacts/feedback","/promotions"]) {
  assert(!(await (await call(path,{auth:false})).text()).includes(privateCode),path+" should not disclose private codes");
}
const translationLead = await create("/api/requests",{...application,...trans,agencyId:id,acceptedTotal:219},session);
await contains(translationLead.statusPath,"Спасибо за заявку!",session);
await contains(`/agents/orders?agency=${id}&service=translation`,translationLead.reference,session);
await call(translationLead.statusPath,{auth:false,status:404});
console.log("OK: expired and private coupons, discounted flight lead, duplicates, chat attribution, agency translations");

const unique = randomUUID();
const edited = {slug:unique,name:"Обзорная экскурсия",country:"Беларусь",destinations:["Лида"],route:"Лидский замок",program:"Прогулка по замку",place:"Вход в замок",language:"Русский",time:"12:00",dates:["2027-06-15"],price:85,seats:2,photo:"/images/castles.webp"};
await call("/api/admin/catalog",{data:{section:"excursions",excursionList:[edited],excursionTitles:{},excursionDates:{},excursionPrices:{},excursionSeats:{}}});
await contains("/excursions",edited.name,false);
await contains("/excursions/"+unique,edited.program,false);
const added = await create("/api/bookings",{...excursion,offer:unique,date:edited.dates[0],acceptedPrice:85});
await contains(added.statusPath,edited.name,false);
await call("/api/admin/catalog",{data:{section:"reviews",reviews:[{id:randomUUID(),author:"Тестовый автор",message:"Тестовая публикация"}]}});
await contains("/reviews","Тестовая публикация",false);
await contains("/","Тестовая публикация",false);
console.log("OK: published excursions, new inventory, reviews");
