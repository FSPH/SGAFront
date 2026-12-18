/** Planilha (.xlsx) -> texto CSV (separador `;`), para reaproveitar a prévia/importação de CSV do back. */
type Cell = string | number | boolean | Date | null | undefined;

const cellText = (c: Cell): string => {
  if (c === null || c === undefined) return "";
  const text = c instanceof Date ? c.toISOString().slice(0, 10) : String(c);
  return /[;,"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export const rowsToCsv = (rows: readonly (readonly Cell[])[]): string =>
  rows.map((r) => r.map(cellText).join(";")).filter((l) => l.replace(/;/g, "").trim() !== "").join("\n");

export const isXlsx = (file: File): boolean => /\.xlsx$/i.test(file.name);

/** Lê a 1ª aba do .xlsx (biblioteca carregada só quando preciso). */
export async function xlsxToCsv(file: File): Promise<string> {
  const { readSheet } = await import("read-excel-file/browser");
  return rowsToCsv(await readSheet(file));
}
