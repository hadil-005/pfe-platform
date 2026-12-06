// =====================================================
// backend/src/services/assignmentExport.service.js
// Builds the "état des affectations" as an Excel or a PDF file.
// Columns follow the specification: student (identity and number),
// formation (specialty, group), subject, supervisor, date, status.
// =====================================================

import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import { RULES } from "../config/constants.js";
import { INSTITUTION } from "../config/institution.js";
import { Teacher } from "../models/index.js";

// ---------- CONFIGURATION ----------
const YEAR = RULES.CURRENT_ACADEMIC_YEAR;
export const EXPORT_MAX_ROWS = 5000; // safety limit: refine the filters beyond this
const STATUS_LABELS = { assigned: "Affecté", pending: "En attente", unassigned: "Non affecté" };
const COLORS = {
  primary: "#101886", text: "#1b1d2a", muted: "#5c6075", border: "#e3e5ec",
  assigned: "#1a7f4b", pending: "#8a5300", unassigned: "#b42318",
};
const TITLE = "État des affectations des projets de fin d'études";

// Excel
const EXCEL_HEADER_ROW = 7; // rows 1 to 5: title and information, row 6 empty
const EXCEL_COLUMNS = [
  { header: "N° étudiant", width: 16 },
  { header: "Nom et prénom", width: 30 },
  { header: "E-mail", width: 34 },
  { header: "Formation", width: 24 },
  { header: "Spécialité", width: 24 },
  { header: "Groupe", width: 10 },
  { header: "Sujet de PFE", width: 50 },
  { header: "Encadrant", width: 26 },
  { header: "Date d'affectation", width: 18 },
  { header: "Statut", width: 14 },
];

// PDF (A4 landscape: 782 points of usable width)
const PDF_MARGIN = 30;
const PDF_COLUMNS = [
  { title: "Étudiant", width: 150 },
  { title: "Formation", width: 150 },
  { title: "Sujet de PFE", width: 215 },
  { title: "Encadrant", width: 115 },
  { title: "Date d'affectation", width: 75 },
  { title: "Statut", width: 65 },
];
// -----------------------------------

const pad = (number) => String(number).padStart(2, "0");
const formatDate = (date) =>
  date ? `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}` : "";
const formatDateTime = (date) => `${formatDate(date)} ${pad(date.getHours())}:${pad(date.getMinutes())}`;

// Excel could read a text starting with = + - @ as a FORMULA when the file is opened.
// A leading apostrophe turns it back into plain text.
export function neutralizeFormula(value) {
  const text = String(value ?? "");
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
}

// The standard PDF fonts only know Western European characters.
// Anything else (Arabic script, emoji...) is replaced by "?" instead of printing garbage.
const toPdfText = (value) => String(value ?? "").replace(/[^\u0000-\u00FF\u0152\u0153\u20AC]/g, "?");

// A sentence describing the filters used (printed at the top of the file)
export async function describeFilters(filters) {
  const parts = [];
  if (filters.q) parts.push(`recherche « ${filters.q} »`);
  if (filters.formation) parts.push(`formation : ${filters.formation}`);
  if (filters.specialty) parts.push(`spécialité : ${filters.specialty}`);
  if (filters.group) parts.push(`groupe : ${filters.group}`);
  if (filters.teacher) {
    const teacher = await Teacher.findById(filters.teacher).select("firstName lastName").lean();
    parts.push(`encadrant : ${teacher ? `${teacher.firstName} ${teacher.lastName}` : "inconnu"}`);
  }
  if (filters.status) parts.push(`statut : ${STATUS_LABELS[filters.status]}`);
  return parts.length > 0
    ? `Filtres appliqués — ${parts.join(" ; ")}`
    : "Aucun filtre appliqué (tous les étudiants)";
}

function summaryText(summary) {
  return `${summary.total} étudiant(s) : ${summary.assigned} affecté(s), ${summary.pending} en attente, ${summary.unassigned} non affecté(s)`;
}

// ---------- Excel ----------
export async function buildExcel({ rows, summary, filtersText, generatedAt }) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = INSTITUTION.NAME;
  workbook.created = generatedAt;

  const sheet = workbook.addWorksheet("Affectations", {
    views: [{ state: "frozen", ySplit: EXCEL_HEADER_ROW }],
  });
  const lastColumn = EXCEL_COLUMNS.length;
  EXCEL_COLUMNS.forEach((column, index) => { sheet.getColumn(index + 1).width = column.width; });

  const info = [
    TITLE,
    `${INSTITUTION.NAME} — ${INSTITUTION.DEPARTMENT} — Année universitaire ${YEAR}`,
    `Document généré le ${formatDateTime(generatedAt)}`,
    filtersText,
    summaryText(summary),
  ];
  info.forEach((line, index) => {
    const row = index + 1;
    sheet.mergeCells(row, 1, row, lastColumn);
    const cell = sheet.getCell(row, 1);
    cell.value = line;
    cell.font = index === 0
      ? { bold: true, size: 14, color: { argb: "FF101886" } }
      : { size: 10, color: { argb: "FF5C6075" } };
  });

  // Header row
  EXCEL_COLUMNS.forEach((column, index) => {
    const cell = sheet.getCell(EXCEL_HEADER_ROW, index + 1);
    cell.value = column.header;
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF101886" } };
    cell.alignment = { vertical: "middle", wrapText: true };
  });
  sheet.autoFilter = {
    from: { row: EXCEL_HEADER_ROW, column: 1 },
    to: { row: EXCEL_HEADER_ROW, column: lastColumn },
  };

  // Data rows (every text cell is neutralized against formula injection)
  rows.forEach((row, index) => {
    const excelRow = sheet.getRow(EXCEL_HEADER_ROW + 1 + index);
    excelRow.values = [
      neutralizeFormula(row.studentNumber),
      neutralizeFormula(row.name),
      neutralizeFormula(row.email),
      neutralizeFormula(row.formation),
      neutralizeFormula(row.specialty),
      neutralizeFormula(row.group),
      neutralizeFormula(row.subject ?? ""),
      neutralizeFormula(row.supervisor ?? ""),
      row.assignedAt ? new Date(row.assignedAt) : "",
      STATUS_LABELS[row.status],
    ];
    excelRow.getCell(9).numFmt = "dd/mm/yyyy";
    excelRow.getCell(10).font = { bold: true, color: { argb: `FF${COLORS[row.status].slice(1)}` } };
  });

  return Buffer.from(await workbook.xlsx.writeBuffer());
}

// ---------- PDF ----------
export function buildPdf({ rows, summary, filtersText, generatedAt }) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      layout: "landscape",
      margin: PDF_MARGIN,
      bufferPages: true,
      info: { Title: TITLE, Author: toPdfText(INSTITUTION.NAME) },
    });
    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const tableWidth = PDF_COLUMNS.reduce((sum, column) => sum + column.width, 0);
    const pageBottom = () => doc.page.height - PDF_MARGIN - 22; // room for the page number

    // Title block
    doc.font("Helvetica-Bold").fontSize(16).fillColor(COLORS.primary).text(toPdfText(TITLE));
    doc.moveDown(0.3).font("Helvetica").fontSize(10).fillColor(COLORS.text)
      .text(toPdfText(`${INSTITUTION.NAME} — ${INSTITUTION.DEPARTMENT} — Année universitaire ${YEAR}`));
    doc.fontSize(8.5).fillColor(COLORS.muted)
      .text(toPdfText(`Document généré le ${formatDateTime(generatedAt)}`))
      .text(toPdfText(filtersText))
      .text(toPdfText(summaryText(summary)));

    function drawTableHeader(y) {
      doc.rect(PDF_MARGIN, y, tableWidth, 20).fill(COLORS.primary);
      doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#ffffff");
      let x = PDF_MARGIN;
      for (const column of PDF_COLUMNS) {
        doc.text(toPdfText(column.title), x + 5, y + 6, { width: column.width - 10, lineBreak: false });
        x += column.width;
      }
      return y + 20;
    }

    let y = drawTableHeader(doc.y + 12);

    if (rows.length === 0) {
      doc.font("Helvetica").fontSize(10).fillColor(COLORS.muted)
        .text("Aucun étudiant ne correspond aux filtres.", PDF_MARGIN, y + 12);
    }

    for (const row of rows) {
      const cells = [
        `${row.name}\nN° ${row.studentNumber}`,
        `${row.formation}\n${row.specialty} · Groupe ${row.group}`,
        row.subject ?? "—",
        row.supervisor ?? "—",
        row.assignedAt ? formatDate(new Date(row.assignedAt)) : "—",
        STATUS_LABELS[row.status],
      ].map(toPdfText);

      // Row height = tallest cell
      doc.font("Helvetica").fontSize(8.5);
      const height = Math.max(
        ...cells.map((text, index) => doc.heightOfString(text, { width: PDF_COLUMNS[index].width - 10 }))
      ) + 10;

      if (y + height > pageBottom()) {
        doc.addPage();
        y = drawTableHeader(PDF_MARGIN);
      }

      let x = PDF_MARGIN;
      cells.forEach((text, index) => {
        const isStatus = index === PDF_COLUMNS.length - 1;
        doc.font(isStatus ? "Helvetica-Bold" : "Helvetica").fontSize(8.5)
          .fillColor(isStatus ? COLORS[row.status] : COLORS.text)
          .text(text, x + 5, y + 5, { width: PDF_COLUMNS[index].width - 10 });
        x += PDF_COLUMNS[index].width;
      });

      doc.moveTo(PDF_MARGIN, y + height).lineTo(PDF_MARGIN + tableWidth, y + height)
        .lineWidth(0.5).strokeColor(COLORS.border).stroke();
      y += height;
    }

    // Page numbers (the bottom margin is set to 0 while writing in it, so that
    // PDFKit does not open a new page)
    const range = doc.bufferedPageRange();
    for (let index = 0; index < range.count; index++) {
      doc.switchToPage(index);
      const originalBottom = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      doc.font("Helvetica").fontSize(8).fillColor(COLORS.muted).text(
        `Page ${index + 1} / ${range.count}`,
        PDF_MARGIN, doc.page.height - 24,
        { width: doc.page.width - 2 * PDF_MARGIN, align: "right", lineBreak: false }
      );
      doc.page.margins.bottom = originalBottom;
    }

    doc.end();
  });
}