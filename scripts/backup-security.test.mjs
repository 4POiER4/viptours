import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sealBackup, openBackup } from "../docker/backup-crypto.mjs";

test("encrypted backup round trip and independent nonces", async () => {
  const dir = await mkdtemp(join(tmpdir(),"vip-vta-"));
  try {
    const source=join(dir,"input"), first=join(dir,"first"), second=join(dir,"second"), restored=join(dir,"restored");
    const key=randomBytes(32), data=randomBytes(190000);
    await writeFile(source,data);
    await sealBackup(source,first,key);
    await sealBackup(source,second,key);
    assert.notDeepEqual(await readFile(first),await readFile(second));
    await openBackup(first,restored,key);
    assert.deepEqual(await readFile(restored),data);
  } finally { await rm(dir,{recursive:true,force:true}); }
});

test("wrong restoration key leaves no readable temporary file", async () => {
  const dir=await mkdtemp(join(tmpdir(),"vip-vta-"));
  try {
    const source=join(dir,"input"), sealed=join(dir,"sealed"), restored=join(dir,"restored");
    const key=randomBytes(32);
    await writeFile(source,"Synthetic CRM snapshot");
    await sealBackup(source,sealed,key);
    await assert.rejects(openBackup(sealed,restored,randomBytes(32)));
    await assert.rejects(stat(restored),{code:"ENOENT"});
  } finally { await rm(dir,{recursive:true,force:true}); }
});
