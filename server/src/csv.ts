/**
 * Minimal RFC 4180 CSV writer.
 * Also guards against "CSV / formula injection": a lead named `=HYPERLINK(...)`
 * would otherwise run as a formula when a manager opens the export in Excel.
 */
export function escapeCsvCell(value: string): string {
  let v = value;
  if (/^[=+\-@\t\r]/.test(v)) v = `'${v}`;
  if (/[",\r\n]/.test(v)) v = `"${v.replace(/"/g, '""')}"`;
  return v;
}

export function toCsv(header: string[], rows: string[][]): string {
  return [header, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\r\n') + '\r\n';
}
