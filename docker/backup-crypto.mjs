import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { readFileSync, createReadStream, createWriteStream } from "node:fs";
import { open, appendFile, rm } from "node:fs/promises";
import { pipeline } from "node:stream/promises";

const magic = Buffer.from("VTA1");
const prefixSize = magic.length + 12;
const tagSize = 16;

export function backupKey({ required = false } = {}) {
  let raw;
  try { raw = readFileSync("/run/secrets/viptours_backup_key", "utf8").trim(); }
  catch (error) {
    if (error.code === "ENOENT" && !required) return undefined;
    throw new Error("Не найден отдельный ключ шифрования резервных копий.");
  }
  if (!/^[A-Za-z0-9+/]{43}=$/.test(raw) || Buffer.from(raw, "base64").length !== 32)
    throw new Error("Ключ резервной копии должен содержать 32 байта в Base64.");
  return Buffer.from(raw, "base64");
}

export async function sealBackup(source, target, key) {
  const header = Buffer.concat([magic, randomBytes(12)]);
  const cipher = createCipheriv("aes-256-gcm", key, header.subarray(magic.length));
  cipher.setAAD(header);
  const out = await open(target, "wx", 0o600);
  try { await out.writeFile(header); } finally { await out.close(); }
  await pipeline(createReadStream(source), cipher, createWriteStream(target, { flags: "a" }));
  await appendFile(target, cipher.getAuthTag());
}

export async function openBackup(source, target, key) {
  const input = await open(source, "r");
  const header = Buffer.alloc(prefixSize);
  const tag = Buffer.alloc(tagSize);
  let length;
  try {
    length = (await input.stat()).size;
    if (length <= prefixSize + tagSize) throw new Error("Пустая или повреждённая резервная копия.");
    if ((await input.read(header, 0, prefixSize, 0)).bytesRead !== prefixSize ||
        !header.subarray(0, magic.length).equals(magic) ||
        (await input.read(tag, 0, tagSize, length - tagSize)).bytesRead !== tagSize)
      throw new Error("Неизвестный формат резервной копии.");
  } finally { await input.close(); }
  const decipher = createDecipheriv("aes-256-gcm", key, header.subarray(magic.length));
  decipher.setAAD(header);
  decipher.setAuthTag(tag);
  const out = await open(target, "wx", 0o600);
  await out.close();
  try {
    await pipeline(createReadStream(source, { start: prefixSize, end: length - tagSize - 1 }),
      decipher, createWriteStream(target));
  } catch (problem) {
    await rm(target, { force: true });
    throw new Error("Ключ не подходит или резервная копия повреждена.", { cause: problem });
  }
}
