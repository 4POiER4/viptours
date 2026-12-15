import { backup, DatabaseSync } from "node:sqlite";
import { copyFile, mkdir, readdir, rename, rm, stat, mkdtemp } from "node:fs/promises";
import { join, dirname } from "node:path";
import { pathToFileURL } from "node:url";

import { spawn } from "node:child_process";
import { backupKey, sealBackup, openBackup } from "./backup-crypto.mjs";

const root = "/backups";
const live = "/data/wrangler/v3";
const day = () => new Date(Date.now() + 10800000).toISOString().slice(0,10);
const stamp = /^\d{4}-\d{2}-\d{2}$/;

async function exists(path) {
  try { await stat(path); return true; }
  catch (error) { if (error.code === "ENOENT") return false; throw error; }
}

async function snapshot(source, target) {
  let databases = 0;
  for (const section of ["d1","r2"]) {
    const base = join(source,section);
    if (!await exists(base)) continue;
    const entries = await readdir(base,{recursive:true,withFileTypes:true});
    for (const entry of entries) {
      if (!entry.isFile() || /\.sqlite-(wal|shm|journal)$/.test(entry.name)) continue;
      const file = join(entry.parentPath,entry.name);
      const dest = join(target,file.slice(source.length));
      await mkdir(dirname(dest),{recursive:true,mode:0o700});
      if (!file.endsWith(".sqlite")) {
        await copyFile(file,dest);
        continue;
      }
      if (source === live) {
        const db = new DatabaseSync(file,{readOnly:true});
        try { await backup(db,dest); } finally { db.close(); }
      } else {
        // Completed snapshots are closed, self-contained files on a read-only volume.
        await copyFile(file,dest);
      }
      const copy = new DatabaseSync(dest);
      try {
        copy.exec("PRAGMA journal_mode=DELETE");
        if (section === "d1" && entry.name !== "metadata.sqlite") {
          copy.prepare("SELECT count(*) FROM tour_requests").get();
          if (copy.prepare("SELECT 1 FROM sqlite_master WHERE name='site_sessions'").get()) {
            copy.exec("DELETE FROM site_sessions; DELETE FROM site_login_limits;");
          }
          databases++;
        }
        if (copy.prepare("PRAGMA integrity_check").get().integrity_check !== "ok") throw new Error("Invalid SQLite snapshot");
      } finally { copy.close(); }
    }
  }
  if (!databases) throw new Error("Missing VIP TOURS database");
}

async function archive(args) {
  await new Promise((resolve, reject) => {
    const child = spawn("tar", args, { stdio: ["ignore", "ignore", "inherit"] });
    child.on("error", reject);
    child.on("exit", (status) => status === 0 ? resolve() : reject(new Error("Не удалось обработать архив копии")));
  });
}

export async function dailyBackup() {
  const date = day();
  if (!await exists(join(live,"d1"))) return;
  const key = backupKey({ required: Boolean(process.env.VIPTOURS_LAN_IP) });
  const suffix = key ? ".vta" : "";
  const target = join(root, date + suffix);
  if (await exists(target)) return;
  const temp = await mkdtemp(key ? "/data/.backup-work-" : join(root,".partial-"));
  let sealed;
  try {
    const data = key ? join(temp, "snapshot") : temp;
    await mkdir(data, { recursive: true, mode: 0o700 });
    await snapshot(live,data);
    if(await exists("/data/crm-file.key"))await copyFile("/data/crm-file.key",join(data,"crm-file.key"));
    if (key) {
      const plain = join(temp,"snapshot.tar");
      await archive(["-cf", plain, "-C", data, "."]);
      sealed = await mkdtemp(join(root, ".partial-"));
      const file = join(sealed,"snapshot.vta");
      await sealBackup(plain,file,key);
      await rename(file,target);
    } else await rename(temp,target);
    console.log("VIP TOURS · создана и проверена резервная копия", date, key ? "(зашифровано)" : "(только локальное демо)");
    const names = (await readdir(root)).filter(name => suffix ? name.endsWith(suffix) && stamp.test(name.slice(0,-suffix.length)) : stamp.test(name)).sort();
    for (const name of names.slice(0,-7)) await rm(join(root,name),{recursive:!key,force:true});
  } finally {
    await rm(temp,{recursive:true,force:true});
    if (sealed) await rm(sealed,{recursive:true,force:true});
  }
}

async function restore(date) {
  if (!stamp.test(date)) throw new Error("Specify an existing YYYY-MM-DD backup");
  const encrypted = join(root,date+".vta");
  const legacy = join(root,date);
  const hasEncrypted = await exists(encrypted);
  if (!hasEncrypted && !await exists(legacy)) throw new Error("Backup not found");
  if (await exists(live) || await exists("/data/crm-file.key")) throw new Error("Restore requires a new, empty data volume");
  if (!hasEncrypted && process.env.VIPTOURS_LAN_IP) throw new Error("Офисный режим требует зашифрованную копию.");
  await mkdir(dirname(live),{recursive:true});
  const temp = await mkdtemp(join(dirname(live),".restore-"));
  let keyInstalled = false;
  try {
    let source = legacy;
    if (hasEncrypted) {
      const plain = join(temp, "snapshot.tar");
      await openBackup(encrypted,plain,backupKey({ required: true }));
      source = join(temp,"unpacked");
      await mkdir(source,{mode:0o700});
      await archive(["-xf",plain,"-C",source,"--no-same-owner","--no-same-permissions"]);
    }
    const restored = join(temp,"ready");
    await snapshot(source,restored);
    const fileKey=join(source,"crm-file.key");
    if(await exists(fileKey)) {
      await copyFile(fileKey,"/data/crm-file.key",1);
      keyInstalled = true;
    }
    await rename(restored,live);
    console.log("VIP TOURS · восстановление проверено",date);
  } catch (error) {
    if (keyInstalled && !await exists(live)) await rm("/data/crm-file.key",{force:true});
    throw error;
  } finally { await rm(temp,{recursive:true,force:true}); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === "restore") await restore(process.argv[3]);
  else if (process.argv[2] === "list") console.log([...new Set((await readdir(root)).map(name=>name.replace(/\.vta$/,"")).filter(name=>stamp.test(name)))].sort().join("\n"));
  else await dailyBackup();
}
