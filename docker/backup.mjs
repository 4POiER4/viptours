import { backup, DatabaseSync } from "node:sqlite";
import { copyFile, mkdir, readdir, rename, rm, stat, mkdtemp } from "node:fs/promises";
import { join, dirname } from "node:path";
import { pathToFileURL } from "node:url";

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

export async function dailyBackup() {
  const date = day();
  if (!await exists(join(live,"d1")) || await exists(join(root,date))) return;
  const temp = await mkdtemp(join(root,".partial-"));
  try {
    await snapshot(live,temp);
    if(await exists("/data/crm-file.key"))await copyFile("/data/crm-file.key",join(temp,"crm-file.key"));
    await rename(temp,join(root,date));
    console.log("VIP TOURS · создана и проверена резервная копия", date);
    const dates = (await readdir(root)).filter(key=>stamp.test(key)).sort();
    for (const key of dates.slice(0,-7)) await rm(join(root,key),{recursive:true});
  } finally { await rm(temp,{recursive:true,force:true}); }
}

async function restore(date) {
  if (!stamp.test(date) || !await exists(join(root,date))) throw new Error("Specify an existing YYYY-MM-DD backup");
  if (await exists(live)) throw new Error("Restore requires a new, empty data volume");
  await mkdir(dirname(live),{recursive:true});
  const temp = await mkdtemp(join(dirname(live),".restore-"));
  try {
    await snapshot(join(root,date),temp);
    const fileKey=join(root,date,"crm-file.key")
    if(await exists(fileKey))await copyFile(fileKey,"/data/crm-file.key",1)
    await rename(temp,live);
    console.log("VIP TOURS · восстановление проверено",date);
  } finally { await rm(temp,{recursive:true,force:true}); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === "restore") await restore(process.argv[3]);
  else if (process.argv[2] === "list") console.log((await readdir(root)).filter(key=>stamp.test(key)).sort().join("\n"));
  else await dailyBackup();
}
