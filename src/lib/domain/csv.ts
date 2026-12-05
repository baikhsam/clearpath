const FORMULA_START = /^[=+\-@\t\r]/;

/**
 * Spreadsheet-safe CSV. Cells that start like a formula get a leading apostrophe,
 * so text written by an affiliate can't run as a formula when compliance opens the file.
 */
export function toCsv(rows: (string | number | null | undefined)[][]): string {
  const cell = (v: string | number | null | undefined) => {
    if (v === null || v === undefined) return "";
    if (typeof v === "number") return String(v);
    const s = FORMULA_START.test(v) ? `'${v}` : v;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map((r) => r.map(cell).join(",") + "\r\n").join("");
}
