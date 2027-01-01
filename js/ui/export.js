// Xuất lịch sử đang hiển thị ra Excel (SheetJS) hoặc PDF (pdfmake, có sẵn font tiếng Việt).
import { state } from "../state.js";
import { onAction } from "./actions.js";
import { toast } from "./feedback.js";
import { dateText, money } from "./format.js";
import { historyRows } from "./history.js";
import { loadScript } from "./load-script.js";

const SHEET_JS = "https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js";
const PDF_MAKE = "https://cdn.jsdelivr.net/npm/pdfmake@0.3.16/build/pdfmake.min.js";
const PDF_FONTS = "https://cdn.jsdelivr.net/npm/pdfmake@0.3.16/build/vfs_fonts.js";
const HEADERS = ["Ngày", "Loại", "Nguồn", "Số tiền", "Ghi chú"];

const exportAs = (extension, build) => async (button) => {
  const rows = historyRows();
  if (!rows.length) return toast("Chưa có giao dịch để xuất.", "warning");
  button.disabled = true;
  try {
    await build(rows, `lich-su-no-${state.today}.${extension}`);
  } catch (error) {
    console.error(error);
    toast("Không xuất được file, hãy thử lại.", "danger");
  } finally {
    button.disabled = false;
  }
};

onAction("export-excel", exportAs("xlsx", async (rows, fileName) => {
  await loadScript(SHEET_JS);
  const sheet = XLSX.utils.aoa_to_sheet([
    HEADERS,
    ...rows.map((r) => [dateText(r.date), r.type, r.source, r.amount, r.note]),
  ]);
  rows.forEach((_, i) => (sheet[`D${i + 2}`].z = "#,##0"));
  sheet["!cols"] = [12, 8, 30, 16, 40].map((wch) => ({ wch }));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "Lịch sử");
  XLSX.writeFile(book, fileName);
}));

onAction("export-pdf", exportAs("pdf", async (rows, fileName) => {
  await loadScript(PDF_MAKE);
  await loadScript(PDF_FONTS);
  await pdfMake
    .createPdf({
      content: [
        { text: "Lịch sử mượn và trả nợ", fontSize: 16, bold: true },
        { text: `Xuất ngày ${dateText(state.today)}`, margin: [0, 4, 0, 12] },
        {
          table: {
            headerRows: 1,
            widths: ["auto", "auto", "*", "auto", "*"],
            body: [
              HEADERS.map((text) => ({ text, bold: true })),
              ...rows.map((r) => [dateText(r.date), r.type, r.source, { text: money(r.amount), alignment: "right" }, r.note]),
            ],
          },
          layout: "lightHorizontalLines",
        },
      ],
      defaultStyle: { fontSize: 10 },
    })
    .download(fileName);
}));
