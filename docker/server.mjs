import {readFileSync,writeFileSync} from "node:fs";
import {randomBytes} from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { createServer, request } from "node:http";
import { createServer as createTlsServer } from "node:https";
import { createSecureContext } from "node:tls";
import { backupKey } from "./backup-crypto.mjs";
import { dailyBackup } from "./backup.mjs";
import { adminAccess } from "./access.mjs";
import { lanHost } from "./lan-host.mjs";

const previewHost = lanHost(process.env.VIPTOURS_LAN_IP, process.env.VIPTOURS_LAN_PORT);

const tlsOptions = previewHost ? {
  key: readFileSync("/run/secrets/viptours_tls_key"),
  cert: readFileSync("/run/secrets/viptours_tls_cert"),
  minVersion: "TLSv1.2",
} : undefined;
if (previewHost) {
  createSecureContext(tlsOptions);
  backupKey({ required: true });
  const seed = process.env.VIPTOURS_ADMIN_TOTP_SECRET?.replace(/[\s-]/g, "").toUpperCase();
  if (!seed || !/^[A-Z2-7]{32,64}$/.test(seed)) throw Error("Для офисного режима настройте TOTP администратора.");
}

const wrangler = ["--import", "./scripts/sites-env.mjs", "./node_modules/wrangler/bin/wrangler.js"];
const local = ["--local", "--config", "dist/server/wrangler.json", "--persist-to", "/data/wrangler"];
const upstream = new URL("http://127.0.0.1:8790");
const admin = adminAccess({ create: true });

// Take a consistent snapshot before upgrading an existing local database.
await dailyBackup();
const migration = spawnSync(process.execPath, [...wrangler, "d1", "migrations", "apply", "DB", ...local], { stdio: "inherit" });
if (migration.error) throw migration.error;
if (migration.status !== 0) process.exit(migration.status ?? 1);

const keyPath="/data/crm-file.key";
let fileKey;
try{ fileKey=readFileSync(keyPath,"utf8"); }
catch(e){if(e.code!=="ENOENT")throw e;fileKey=randomBytes(32).toString("base64");writeFileSync(keyPath,fileKey,{mode:0o600,flag:"wx"})}
if(Buffer.from(fileKey,"base64").length!==32)throw Error("Invalid CRM key");
const jobSecret=crypto.randomUUID();
const worker = spawn(process.execPath, [...wrangler, "dev", ...local, "--ip", upstream.hostname,
  "--port", upstream.port, "--log-level", "warn", "--inspector-port", "0"], { stdio: "inherit", env: {
    ...process.env,
    CLOUDFLARE_INCLUDE_PROCESS_ENV: "true",
    VIPTOURS_LOCAL_PREVIEW: previewHost ? "0" : "1",
    CRM_JOB_SECRET:jobSecret,
    CRM_FILE_KEY:fileKey,
    VIPTOURS_ADMIN_EMAIL: admin.email,
    VIPTOURS_ADMIN_PASSWORD: admin.password,
  } });

const hopByHop = new Set(["connection", "proxy-connection", "keep-alive", "proxy-authorization", "te", "trailer", "transfer-encoding", "upgrade"]);

function proxy(req, res, url) {
  const headers = Object.fromEntries(Object.entries(req.headers).filter(([key]) =>
    !hopByHop.has(key) && key!=="x-crm-job" && !key.startsWith("oai-") && !key.startsWith("x-forwarded-") &&
    !["authorization", "forwarded", "cf-connecting-ip"].includes(key),
  ));
  headers.host = upstream.host;
  if (headers.origin) headers.origin = upstream.origin;
  headers["cf-connecting-ip"] = req.socket.remoteAddress ?? "docker-local";
  const forwarded = request(upstream, { method: req.method, headers, path: url.pathname + url.search }, (reply) => {
    reply.on("error", () => res.destroy());
    if (res.destroyed) {
      reply.resume();
      return;
    }
    const responseHeaders = Object.fromEntries(Object.entries(reply.headers).filter(([key]) => !hopByHop.has(key)));
    if (req.socket.encrypted) responseHeaders["strict-transport-security"] = "max-age=31536000";
    if (/^\/(admin|agents|orders|request-status|selections|api)(\/|$)/.test(url.pathname)) {
      responseHeaders["cache-control"] = "private, no-store";
      // Native logout forms need the original Origin on same-site POSTs.
      responseHeaders["referrer-policy"] = /^\/(admin(?:\/content|\/reports)?|agents\/cabinet)\/?$/.test(url.pathname)
        ? "same-origin" : "no-referrer";
    }
    if (responseHeaders.location?.startsWith(upstream.origin + "/")) {
      responseHeaders.location = responseHeaders.location.slice(upstream.origin.length);
    }
    res.writeHead(reply.statusCode ?? 502, responseHeaders);
    reply.pipe(res);
    res.once("close", () => reply.resume());
  });
  forwarded.on("error", () => {
    if (res.headersSent) res.destroy();
    else res.writeHead(502).end("VIP TOURS запускается. Попробуйте снова.");
  });
  req.once("aborted", () => forwarded.destroy());
  req.pipe(forwarded);
}

async function handle(req, res, secure = false) {
  try {
    if (secure ? req.headers.host !== previewHost : !/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i.test(req.headers.host ?? "")) return res.writeHead(400).end();
    const origin = (secure ? "https://" : "http://") + req.headers.host;
    const url = new URL(req.url ?? "/", origin);
    if (url.origin !== origin || (req.headers.origin && req.headers.origin !== origin)) return res.writeHead(403).end();
    if (url.pathname === "/healthz" && req.method === "GET") {
      const healthy = await fetch(upstream, { signal: AbortSignal.timeout(2500) }).then(async (response) => {
        await response.arrayBuffer();
        return response.ok;
      }).catch(() => false);
      return res.writeHead(healthy ? 200 : 503, { "Cache-Control": "no-store" }).end();
    }
    if (previewHost && !secure) {
      if (req.method === "GET" || req.method === "HEAD") return res.writeHead(308, { Location: "https://" + previewHost + url.pathname + url.search }).end();
      return res.writeHead(426, { "Content-Type": "text/plain; charset=utf-8" }).end("Используйте HTTPS для офисного режима.");
    }
    if (req.method === "GET" && ["/signin-with-chatgpt", "/signout-with-chatgpt"].includes(url.pathname)) {
      const target = url.searchParams.get("return_to") ?? "";
      return res.writeHead(302, { Location: target.startsWith("/admin") ? "/admin/login" : target.startsWith("/agents") ? "/agents/login" : "/" }).end();
    }
    return proxy(req, res, url);
  } catch {
    if (res.headersSent) res.destroy();
    else res.writeHead(400).end();
  }
}
const server = createServer((req, res) => handle(req, res));
const secureServer = tlsOptions && createTlsServer(tlsOptions, (req, res) => handle(req, res, true));

// One local consumer. Jobs and the last committed row survive restarts.
async function processQueue(){
  let delay=15000;
  try {
    const response=await fetch(new URL("/api/crm/jobs",upstream),{method:"POST",headers:{"x-crm-job":jobSecret},signal:AbortSignal.timeout(60000)});
    if(response.ok){const result=await response.json(); if(result.more) delay=35;}
    else console.warn("CRM queue",response.status);
  } catch { /* worker may still be starting */ }
  setTimeout(processQueue,delay).unref();
}
setTimeout(processQueue,7000).unref();

const backupTimer = setInterval(() => {
  dailyBackup().catch(error => console.error("VIP TOURS · ошибка резервного копирования",error.message));
}, 60 * 60 * 1000);
backupTimer.unref();

secureServer?.listen(8443, "0.0.0.0", () => console.log("VIP TOURS · HTTPS для офиса на 8443"));
server.listen(8080, "0.0.0.0", () => console.log("VIP TOURS · контейнер слушает порт 8080"));
worker.on("error", (error) => { console.error(error.message); process.exit(1); });
worker.on("exit", (code) => process.exit(code ?? 1));
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => {
    server.close();
    secureServer?.close();
    worker.kill(signal);
  });
}
