import { strToU8, zipSync } from "fflate";
import type { ClientOverview } from "@/src/entities/client";

type ScheduleSheet = {
  name: string;
  rows: ClientOverview[];
};

const columns = [
  { title: "№ системы", width: 16 },
  { title: "Фамилия", width: 20 },
  { title: "Имя", width: 18 },
  { title: "Отчество", width: 20 },
  { title: "Телефон", width: 20 },
  { title: "Метро / район", width: 22 },
  { title: "Адрес", width: 34 },
  { title: "Последнее ТО", width: 16 },
  { title: "Интервал, мес.", width: 14 },
  { title: "ТО по регламенту", width: 18 },
  { title: "Договорились", width: 16 },
  { title: "Дата и время визита", width: 24 },
  { title: "Вид работ", width: 34 },
  { title: "Принудительно на следующую неделю", width: 32 },
];

const columnLetters = "ABCDEFGHIJKLMN";
const excelEpoch = Date.UTC(1899, 11, 30);

function escapeXml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function inlineStringCell(reference: string, value: string, style?: number) {
  const styleAttribute = style ? ` s="${style}"` : "";
  return `<c r="${reference}"${styleAttribute} t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
}

function numberCell(reference: string, value: number) {
  return `<c r="${reference}"><v>${value}</v></c>`;
}

function dateCell(reference: string, value: string | null, style: number, dateTime = false) {
  if (!value) return inlineStringCell(reference, "");

  if (dateTime) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return inlineStringCell(reference, value);
    const localDate = Date.UTC(
      date.getFullYear(),
      date.getMonth(),
      date.getDate(),
      date.getHours(),
      date.getMinutes(),
    );
    return `<c r="${reference}" s="${style}"><v>${(localDate - excelEpoch) / 86_400_000}</v></c>`;
  }

  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return inlineStringCell(reference, value);
  const serial = (Date.UTC(year, month - 1, day) - excelEpoch) / 86_400_000;
  return `<c r="${reference}" s="${style}"><v>${serial}</v></c>`;
}

function rowXml(rowNumber: number, cells: string[]) {
  const height = rowNumber === 1 ? ' ht="28" customHeight="1"' : "";
  return `<row r="${rowNumber}"${height}>${cells.join("")}</row>`;
}

function clientRow(client: ClientOverview, rowNumber: number) {
  const textValues = [
    client.system_number ?? "",
    client.last_name,
    client.first_name,
    client.middle_name ?? "",
    client.phone,
    client.district ?? "",
    client.address ?? "",
  ];

  const cells = textValues.map((value, index) =>
    inlineStringCell(`${columnLetters[index]}${rowNumber}`, value),
  );
  cells.push(dateCell(`H${rowNumber}`, client.last_service_date, 2));
  cells.push(numberCell(`I${rowNumber}`, client.service_interval_months));
  cells.push(dateCell(`J${rowNumber}`, client.next_service_date, 2));
  cells.push(inlineStringCell(`K${rowNumber}`, client.visit_confirmed ? "Да" : "Нет"));
  cells.push(dateCell(`L${rowNumber}`, client.scheduled_at, 3, true));
  cells.push(inlineStringCell(`M${rowNumber}`, client.planned_work ?? ""));
  cells.push(inlineStringCell(`N${rowNumber}`, client.force_next_week ? "Да" : "Нет"));

  return rowXml(rowNumber, cells);
}

function worksheetXml({ rows }: ScheduleSheet) {
  const headerCells = columns.map((column, index) =>
    inlineStringCell(`${columnLetters[index]}1`, column.title, 1),
  );
  const dataRows = rows.map((client, index) => clientRow(client, index + 2));
  const lastRow = Math.max(1, rows.length + 1);
  const columnXml = columns
    .map((column, index) => `<col min="${index + 1}" max="${index + 1}" width="${column.width}" customWidth="1"/>`)
    .join("");

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
  <sheetFormatPr defaultRowHeight="18"/>
  <cols>${columnXml}</cols>
  <sheetData>${rowXml(1, headerCells)}${dataRows.join("")}</sheetData>
  <autoFilter ref="A1:N${lastRow}"/>
  <pageMargins left="0.3" right="0.3" top="0.5" bottom="0.5" header="0.2" footer="0.2"/>
</worksheet>`;
}

function worksheetNameXml(name: string) {
  return escapeXml(name);
}

function openXmlFiles(sheets: ScheduleSheet[]) {
  const contentTypeSheets = sheets
    .map((_, index) =>
      `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    )
    .join("");
  const workbookSheets = sheets
    .map((sheet, index) =>
      `<sheet name="${worksheetNameXml(sheet.name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`,
    )
    .join("");
  const worksheetRelationships = sheets
    .map((_, index) =>
      `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`,
    )
    .join("");
  const styleRelationshipId = `rId${sheets.length + 1}`;

  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  ${contentTypeSheets}
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`,
    ),
    "_rels/.rels": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`,
    ),
    "xl/workbook.xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <bookViews><workbookView/></bookViews>
  <sheets>${workbookSheets}</sheets>
</workbook>`,
    ),
    "xl/_rels/workbook.xml.rels": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${worksheetRelationships}
  <Relationship Id="${styleRelationshipId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`,
    ),
    "xl/styles.xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="2">
    <numFmt numFmtId="164" formatCode="dd.mm.yyyy"/>
    <numFmt numFmtId="165" formatCode="dd.mm.yyyy hh:mm"/>
  </numFmts>
  <fonts count="2">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF087F8C"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="4">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
    <xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`,
    ),
  };

  sheets.forEach((sheet, index) => {
    files[`xl/worksheets/sheet${index + 1}.xml`] = strToU8(worksheetXml(sheet));
  });

  return files;
}

export function createClientScheduleXlsx(
  dueClients: ClientOverview[],
  overdueClients: ClientOverview[],
) {
  const sheets: ScheduleSheet[] = [
    { name: "Следующая неделя", rows: dueClients },
    { name: "Просрочено", rows: overdueClients },
  ];

  return zipSync(openXmlFiles(sheets), { level: 6 });
}
