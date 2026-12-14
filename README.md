# VIP TOURS Travel — тестовый стенд

[Windows 10 и Docker Desktop](WINDOWS-DEMO.md) · [Сервер Linux](INTERNAL-DEMO.md) · [Локальный запуск в Docker](README-Docker.md) · [Сквозные тесты форм](FORMS-E2E.md)

Стенд позволяет пройти подбор по шагам и проверить заявки, бронирования, кабинет агентства и редактирование каталога. Поставщики, цены, платежи и документы демонстрационные. Заявки и брони сохраняются в D1, файлы тестовых договоров в закрытом хранилище R2. Для проверки используйте вымышленное имя и адрес `demo@example.com`.

## Сценарии для заказчика

1. На главной пройдите подбор по шагам, откройте тур, заполните заявку и откройте ссылку её статуса. В автобусных турах попробуйте фильтр по городу. В «Переводах» добавьте несколько документов и проверьте изменение суммы при выборе срочности и заверения.
2. В «Экскурсиях» выберите дату, забронируйте места и откройте ваучер. В «Авиабилетах» попробуйте Москва → Минск на 14 июня 2027, выберите время и класс. Оставьте заявку с тестовым телефоном `+375 29 000 00 00`. В «Отелях» найдите проживание по направлению и датам, проверьте сумму за весь срок и отправьте заявку. Из кабинета агентства отель можно добавить в клиентскую подборку.
3. Зарегистрируйте агентство с [тестовым договором](public/samples/agency-agreement.txt). После активации сотрудником войдите в `/agents/login`. Создайте подборку и откройте её по клиентской ссылке, оформите бронь и проверьте согласование изменённой цены.
4. Войдите через `/admin/login`, откройте тестовую регистрацию в `/admin` и подтвердите агентство. В `/admin/content` опубликуйте баннер, тариф или промокод. В очереди заявок возьмите заявку в работу и обновите её страницу статуса.

В конфигурации Worker задайте секреты `VIPTOURS_ADMIN_EMAIL`, `VIPTOURS_ADMIN_PASSWORD` и `VIPTOURS_ADMIN_TOTP_SECRET` для входа администратора по HTTPS. Docker на ноутбуке создаёт локальный пароль автоматически. Рабочие уведомления, живые тарифы отелей и поисковые API поставщиков пока не подключены.

На странице авиабилетов любой допустимый маршрут получает расчётный бюджет. Для Минска — Дубая и Стамбула — Абу-Даби ориентиры на декабрь 2026, январь и февраль 2027 хранятся в `lib/flight-estimate.ts`. Это минимальные цены среди проверенных прямых перелётов эконом-класса на отдельных датах месяца. Наблюдения сделаны 8 декабря 2026 через [FlightPowers](https://demo.flightpowers.com/) и пересчитаны по курсу НБРБ 3,0338 BYN за доллар на ту же дату. Сайт применяет ориентир только в этом календарном месяце и в указанном направлении. Для Стамбула без указанного аэропорта учитываются IST и SAW.

Для Москва — Санья на 2 января 2027 добавлен отдельный ориентир на основе предложения с одной пересадкой. Он применяется только на эту дату.

Для направлений и месяцев без сохранённой цены ориентир в одну сторону составляет 120 BYN плюс 0,16 BYN за километр по прямой, с округлением до 10 BYN. Если координаты неизвестны, применяется общий ориентир 450 BYN. Перелёт туда и обратно рассчитывается отдельно по каждому направлению и месяцу. Для бизнес-класса применяется коэффициент 2 к эконом-классу. Итог учитывает число пассажиров и сбор из редактора контента, по умолчанию 15%. Выбранные даты и время передаются менеджеру в заявке. Локальный справочник `lib/flight-airports.json` содержит коды IATA, города и координаты аэропортов с регулярными рейсами из [открытых данных OurAirports](https://ourairports.com/data/).

Полётная программа загружается на сервере из открытой таблицы ИНТЕРСИТИ. Для проверки выберите Минск → Санья и нажмите «Уточнить цену». Таблица содержит заявленные направления, периоды и перевозчиков. Дату, время, класс, места и цену уточняет менеджер. Сервер проверяет обновления после истечения 12 часов при следующем поиске и временно использует последнее полученное расписание при сбое источника. Прогон с живым источником включается переменной `VIPTOURS_TEST_INTERCITY=1` при запуске `scripts/acceptance.mjs`.

## Локальный запуск

Выполните из корня проекта в Node.js 22:

```sh
npm run install:ci
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_daffy_mastermind.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0001_stage_acceptance.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0002_request_workflow.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0003_site_accounts.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0004_agency_payment_due.sql
npm run dev
```

Применяйте каждую миграцию один раз и в указанном порядке. Локальные данные хранятся в `.wrangler/state`. При публикации Sites применяет миграции к отдельной базе стенда.

Быстрая проверка подбора и повторной отправки заявки — `node scripts/smoke.mjs http://127.0.0.1:8080/`. Сквозная проверка — `node scripts/acceptance.mjs http://127.0.0.1:8080/` на чистой локальной Docker-базе. Укажите пароль администратора через `VIPTOURS_TEST_ADMIN_PASSWORD` и при необходимости логин через `VIPTOURS_TEST_ADMIN_EMAIL`. Проверки создают тестовые записи.

## Справка по окружению

A clean full-stack starter running on [vinext](https://github.com/cloudflare/vinext), with optional Cloudflare D1 and Drizzle support.

## Prerequisites

- Node.js `>=22.13.0`
- Portable: Windows, macOS, or Linux; no Bash required
- Managed Linux: managed Linux runtime with Bash, `flock`, `curl`, `sha256sum`, and GNU `timeout`
- Git and `tar` (including Windows `tar.exe`) are required for publishing; portable publication does not require Bash

## Sites Lifecycle

The Sites initializer copies the shared starter and selects managed-linux only when `SITES_MANAGED_LINUX_CONTAINER=1`; otherwise it selects portable. It saves the selection only in ignored `.sites-runtime/execution-profile.json`. Both profiles copy/configure first, then use the plugin's separate `install-dependencies.mjs` step to measure installation independently. Edit source under `app/` and follow the Sites skill for installation, preview, builds, and publishing.

Run `node <plugin-root>/scripts/configure-execution-profile.mjs` only when the profile is unknown for the current checkout and environment. Profile changes do not alter tracked source or require reinstalling otherwise-valid dependencies; restart an existing preview to use the new selection. Do not commit or upload `.sites-runtime/`.

This starter does not use `wrangler.jsonc`.

Publish archives outside the source checkout or under its ignored `outputs/` directory. Local `.env*`, `.dev.vars*`, TypeScript build state, and tool runtime directories are ignored; keep the hosting manifest, migrations, and authored scripts in source control.

`install:ci` runs `npm ci` once against the shared lockfile, disables parent-workspace discovery, and includes required dev/optional dependencies despite production/omit settings. Sharp defaults to prebuilt binaries unless explicitly configured otherwise. Do not overlap installers.

- **Portable:** Preserve host HOME, npm cache, registry, proxy, temporary paths, retry/concurrency settings, and lifecycle-script policy. Use `--prefer-offline --no-audit --no-fund`.
- **Managed Linux:** Use the existing project-local HOME/cache/tmp setup and Linux install lock, tarball preflight, and timeout. Restore the image-seeded npm cache only when its lockfile hash matches; retain network fallback. Builds keep their existing timeout. These helpers are not invoked by the portable profile.

`scripts/sites-env.mjs` preserves the caller's HOME, npm cache, proxy, XDG, and temporary-directory configuration while defaulting Wrangler and Miniflare state to the checkout. If npm reports an unwritable cache, select a writable path with `npm_config_cache` for that install. The `dev` and `start` scripts also keep Wrangler logs inside the checkout. Generated `.sites-runtime/` and `.wrangler/` directories are disposable and ignored by Git.

On portable, `npm run dev` uses `vinext dev` with HMR, starting at port 5173. Vinext records the running server in ignored `.vinext/` state, rejects an ordinary duplicate launch, and recovers stale state after a stopped process; exactly simultaneous starts can race. Pass `--port <port>` or `--hostname <host>` after `npm run dev --` when needed; keep portable previews on loopback.

For managed Linux browser QA, follow the Sites skill's managed preview reference. The daemon runs the project's Vite dev script with `--host 0.0.0.0 --port 4173 --strictPort`; use the CLI's returned URL. The ignored local profile survives the daemon's cleared environment.

The portable profile simulates ChatGPT sign-in only for loopback development requests. Visit `/signin-with-chatgpt?return_to=/` to sign in as `local_seedy` (`seedy@sites.test`, display name `Seedy`) and `/signout-with-chatgpt?return_to=/` to sign out. The development cookie preserves that identity across server restarts. Mock auth is disabled in the managed-linux profile and is not included in production builds; hosted authentication remains dispatch-owned.

The Worker uses `vinext/server/fetch-handler`, including Vinext's config-aware image handling. After building, `npm start` runs that Worker locally through Wrangler on `127.0.0.1`, sharing `.wrangler/state` with dev preview and local D1 migrations; it does not deploy the site or simulate sign-in. Use the URL printed by the server. Pass `npm start -- --port <port>` to select a different built-preview port.

Local previews use Miniflare's placeholder `Request.cf` metadata without a network lookup. Set `CLOUDFLARE_CF_FETCH_ENABLED=true` to opt into fetching preview metadata; this setting does not change hosted request metadata.

Local tool usage metrics are disabled by default. Set `WRANGLER_SEND_METRICS=true` to opt in.

## Included Shape

- edit site code under `app/`
- `app/chatgpt-auth.ts` provides optional dispatch-owned ChatGPT sign-in helpers
- `.openai/hosting.json` declares optional Sites D1 and R2 bindings
- `vite.config.ts` simulates declared bindings for local development
- `worker/index.ts` is the production Worker entrypoint and preserves request-scoped connector bindings
- `scripts/vite/` contains the maintained Vite integrations and the vendored Sites plugin license
- `scripts/connector-preview/` contains the local connector preview Worker and session helpers
- the remaining `scripts/` files select execution profiles and run installation, development, and builds; the plugin's helpers orchestrate the Sites lifecycle
- `dist/` contains generated deployment output; `.vinext/`, `.wrangler/`, and `.sites-runtime/` contain ignored local tool state
- `db/index.ts` reads the D1 binding from the Cloudflare Worker environment
- `db/schema.ts` starts intentionally empty
- `@cloudflare/workers-types` provides Worker types; `cloudflare-env.d.ts` declares optional `DB`/`BUCKET` bindings—update these declarations if binding names change
- `examples/d1/` contains an optional D1 example surface
- `drizzle.config.ts` supports local migration generation when needed

## Workspace Auth Headers

Signed-in visitors receive both `oai-authenticated-user-id` and `oai-authenticated-user-email`. Private Sites require every visitor to sign in; public Sites may also have anonymous visitors, for whom neither header is present.

The user ID is stable for the same user on the same Site and different across Sites. Use it as the durable user key; use email and name for display or contact purposes.

SIWC-authenticated workspace sites may also receive `oai-authenticated-user-full-name` when the user's SIWC profile has a non-empty `name` claim. The full-name value is percent-encoded UTF-8 and is accompanied by `oai-authenticated-user-full-name-encoding: percent-encoded-utf-8`.

Treat the full name as optional and fall back to email when it is absent:

```tsx
import { headers } from "next/headers";

export default async function Home() {
  const requestHeaders = await headers();
  const userId = requestHeaders.get("oai-authenticated-user-id");
  const email = requestHeaders.get("oai-authenticated-user-email");
  const encodedFullName = requestHeaders.get("oai-authenticated-user-full-name");
  const fullName =
    encodedFullName &&
    requestHeaders.get("oai-authenticated-user-full-name-encoding") ===
      "percent-encoded-utf-8"
      ? decodeURIComponent(encodedFullName)
      : null;

  const displayName = fullName ?? email;
  // ...
}
```

## Optional Dispatch-Owned ChatGPT Sign-In

Import the ready-to-use helpers from `app/chatgpt-auth.ts` when the site needs optional or required ChatGPT sign-in:

- Use `getChatGPTUser()` for optional signed-in UI.
- Use the returned `userId` as the stable user key for user-owned records; do not use email as a durable identifier.
- Use `requireChatGPTUser(returnTo)` for server-rendered pages that should send anonymous visitors through Sign in with ChatGPT.
- In a Server Component, start sign-in with `<a href={chatGPTSignInPath(returnTo)} target="_top">`. The auth helper module is server-only; do not import it into a Client Component.
- Do not use `fetch`, XHR, a client-side router, or a framework link that can prefetch the sign-in route. SIWC must start as a top-level navigation.
- Never request the AuthAPI authorization endpoint directly. The dispatch-owned `/signin-with-chatgpt` route must start the SIWC flow.
- Use `chatGPTSignOutPath(returnTo)` for browser sign-out links or actions.
- Pass a same-origin relative `returnTo` path for the destination after sign-in or sign-out. The helper validates and safely encodes it.
- Mark protected pages with `export const dynamic = "force-dynamic"` because they depend on per-request identity headers.

Dispatch owns `/signin-with-chatgpt`, `/signout-with-chatgpt`, `/callback`, the OAuth cookies, and identity header injection. Do not implement app routes for those reserved paths. Routes that do not import and call the helper remain anonymous-compatible.

SIWC establishes identity only; it does not prove workspace membership. Use the Sites hosting platform's access policy controls for workspace-wide restrictions, or enforce explicit server-side membership or allowlist checks.

Use SIWC for account pages, user-specific dashboards, saved records, and write actions tied to the current ChatGPT user. Leave public content anonymous.

## Local D1 migrations

For a D1-backed local preview, generate SQL with `npm run db:generate`. Build once through the Sites skill's build entrypoint (or `npm run build` for standalone use) to generate `dist/server/wrangler.json`, rebuilding if bindings change. From the project root, apply each pending migration in order:

```sh
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_example.sql
```

Replace the filename with the pending migration and `DB` with your D1 binding name if different. Use `.wrangler/state`, not `.wrangler/state/v3`; Wrangler adds the versioned directories. Do not replay migrations already applied locally. This updates only the preview database; publishing applies production migrations separately.

## Diagnostic Commands

- `npm run install:ci`: perform the one locked dependency install
- `npm run dev`: start the Vite/Vinext development server
- `npm run build`: build the deployable Sites artifact
- `npm run start`: preview the built Worker locally with D1/R2 support
- `npm run db:generate`: generate Drizzle migrations after schema changes

When using the Sites plugin, follow its skill instructions for installation, builds, and publishing. These npm commands remain available for standalone use.

The portable build runs Vinext directly without a host `timeout` command. The managed-linux build uses `scripts/build-verified.sh` and its existing `SITES_BUILD_TIMEOUT` setting.

## Learn More

- [vinext Documentation](https://github.com/cloudflare/vinext)
- [Drizzle D1 Guide](https://orm.drizzle.team/docs/get-started/d1-new)
