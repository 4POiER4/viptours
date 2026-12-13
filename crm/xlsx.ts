import { unzipSync, strFromU8 } from "fflate";

// Read values only, without executing formulas or following external workbook links.
export async function sheetRows(file: File) {
  if (file.size > 15_000_000) throw new Error("Выберите XLSX до 15 МБ");
  let total = 0;
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter: (entry) => {
      if (
        !["xl/sharedStrings.xml", "xl/worksheets/sheet1.xml"].includes(
          entry.name,
        )
      )
        return false;
      total += entry.originalSize;
      if (total > 30_000_000)
        throw new Error("Для больших таблиц используйте CSV");
      return true;
    },
  });
  function xml(name: string) {
    const bytes = files[name];
    if (!bytes) throw new Error("Не найден первый лист XLSX");
    const source = strFromU8(bytes);
    if (/<!DOCTYPE|<!ENTITY/i.test(source))
      throw new Error("Неподдерживаемая структура XLSX");
    const doc = new DOMParser().parseFromString(source, "application/xml");
    if (doc.querySelector("parsererror")) throw new Error("Ошибка чтения XLSX");
    return doc;
  }
  const strings = files["xl/sharedStrings.xml"]
    ? Array.from(
        xml("xl/sharedStrings.xml").getElementsByTagName("si"),
        (item) => item.textContent ?? "",
      )
    : [];
  return Array.from(
    xml("xl/worksheets/sheet1.xml").getElementsByTagName("row"),
    (row) => {
      const result: string[] = [];
      for (const cell of Array.from(row.getElementsByTagName("c"))) {
        const col = (cell.getAttribute("r") ?? "").match(/^[A-Z]+/)?.[0] ?? "";
        const n =
          [...col].reduce((i, c) => i * 26 + c.charCodeAt(0) - 64, 0) - 1;
        if (n < 0 || n > 250) continue;
        const val = cell.getElementsByTagName("v")[0]?.textContent ?? "";
        const type = cell.getAttribute("t");
        result[n] =
          type === "s"
            ? (strings[Number(val)] ?? "")
            : type === "inlineStr"
              ? (cell.textContent ?? "")
              : val;
      }
      return result;
    },
  );
}
