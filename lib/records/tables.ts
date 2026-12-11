import { wordDiff } from "./diff";
import { shortenCitations } from "./present";
import type { WordPart } from "./types";

export interface TableRowChange {
  status: "added" | "removed" | "changed" | "unchanged";
  /** One entry per column. For changed rows, the word parts of each cell. */
  cells: WordPart[][];
}

export interface TableDiff {
  header: string[];
  rows: TableRowChange[];
}

interface Table {
  header: string[];
  rows: string[][];
}

const isRow = (l: string) => l.trim().startsWith("|");
const isSeparator = (cells: string[]) => cells.every((c) => /^:?-{2,}:?$/.test(c.trim()) || c.trim() === "");

function cellsOf(line: string): string[] {
  let t = line.trim();
  if (t.startsWith("|")) t = t.slice(1);
  if (t.endsWith("|") && !t.endsWith("\\|")) t = t.slice(0, -1);
  return t.split(/(?<!\\)\|/).map((c) => c.trim());
}

/** Split a section into its first markdown table and the text around it. */
export function extractTable(body: string): { table: Table; text: string } | null {
  const lines = body.split(/\r?\n/);
  const start = lines.findIndex(isRow);
  if (start < 0) return null;
  let end = start;
  while (end < lines.length && isRow(lines[end])) end++;
  const block = lines.slice(start, end).map(cellsOf);
  if (block.length < 2 || !isSeparator(block[1])) return null;
  const text = [...lines.slice(0, start), ...lines.slice(end)].join("\n").trim();
  return { table: { header: block[0], rows: block.slice(2) }, text };
}

const parts = (cells: string[]): WordPart[][] => cells.map((c) => [{ value: shortenCitations(c) }]);

/**
 * Compare two tables row by row. Rows are matched on their first cell (for example
 * a field name or step ID), so a reworded row shows as changed, not removed and added.
 */
export function diffTables(before: Table, after: Table): TableDiff {
  const key = (r: string[]) => (r[0] ?? "").toLowerCase();
  const beforeByKey = new Map<string, string[]>();
  for (const r of before.rows) if (!beforeByKey.has(key(r))) beforeByKey.set(key(r), r);
  const afterKeys = new Set(after.rows.map(key));

  const rows: TableRowChange[] = [];
  const used = new Set<string>();
  for (const r of after.rows) {
    const k = key(r);
    const prev = used.has(k) ? undefined : beforeByKey.get(k);
    used.add(k);
    if (!prev) {
      rows.push({ status: "added", cells: parts(r) });
    } else if (prev.join("\u0000") === r.join("\u0000")) {
      rows.push({ status: "unchanged", cells: parts(r) });
    } else {
      const width = Math.max(prev.length, r.length);
      const cells = Array.from({ length: width }, (_, i) => wordDiff(shortenCitations(prev[i] ?? ""), shortenCitations(r[i] ?? "")));
      rows.push({ status: "changed", cells });
    }
  }
  // Removed rows go after the row that preceded them in the old table.
  before.rows.forEach((r, i) => {
    if (afterKeys.has(key(r))) return;
    const removed: TableRowChange = { status: "removed", cells: parts(r) };
    const prevKey = i > 0 ? key(before.rows[i - 1]) : null;
    const at = prevKey === null ? -1 : rows.findIndex((x) => key(x.cells.map((c) => c.filter((p) => !p.removed).map((p) => p.value).join(""))) === prevKey);
    rows.splice(at + 1, 0, removed);
  });
  return { header: after.header, rows };
}
