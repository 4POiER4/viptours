import { zipSync, strToU8 } from "fflate";
function xml(value: unknown) {
  return Array.from(String(value ?? ""))
    .filter((c) => c.charCodeAt(0) >= 32 || "\n\t\r".includes(c))
    .join("")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
// Inline strings keep user-supplied values literal, including leading '='.
export function workbook(rows: Record<string, string | number>[]) {
  const rel =
    "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const relationships = (type: string, target: string) =>
    strToU8(
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/${type}" Target="${target}"/></Relationships>`,
    );
  const table = [Object.keys(rows[0]), ...rows.map((r) => Object.values(r))]
    .map(
      (r, i) =>
        `<row r="${i + 1}">${r
          .map((v, j) => {
            const a = String.fromCharCode(65 + j) + (i + 1);
            return typeof v === "number"
              ? `<c r="${a}"><v>${v}</v></c>`
              : `<c r="${a}" t="inlineStr"><is><t>${xml(v)}</t></is></c>`;
          })
          .join("")}</row>`,
    )
    .join("");
  const bytes = zipSync({
    "[Content_Types].xml": strToU8(
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    ),
    "_rels/.rels": relationships("officeDocument", "xl/workbook.xml"),
    "xl/workbook.xml": strToU8(
      `<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets><sheet name="VIP TOURS" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    ),
    "xl/_rels/workbook.xml.rels": relationships(
      "worksheet",
      "worksheets/sheet1.xml",
    ),
    "xl/worksheets/sheet1.xml": strToU8(
      `<worksheet xmlns="${ns}"><cols><col min="1" max="20" width="25" customWidth="1"/></cols><sheetData>${table}</sheetData></worksheet>`,
    ),
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([new Uint8Array(bytes)], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
  );
  a.download = "VIP-TOURS.xlsx";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
