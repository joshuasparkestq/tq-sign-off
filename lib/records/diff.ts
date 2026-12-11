import { diffWordsWithSpace } from "diff";
import { fieldText } from "./parse";
import { diffTables, extractTable } from "./tables";
import { shortenCitations } from "./present";
import type {
  ChangeHistoryRow,
  FieldChange,
  ParsedRecord,
  RecordAction,
  RecordChange,
  Section,
  SectionChange,
  WordPart,
} from "./types";

export const PREAMBLE_HEADING = "Introduction";

function sameValue(a: ParsedRecord["fields"][string] | undefined, b: ParsedRecord["fields"][string] | undefined) {
  return fieldText(a ?? null) === fieldText(b ?? null);
}

export function diffFields(base: ParsedRecord | null, head: ParsedRecord | null): FieldChange[] {
  const before = base?.fields ?? {};
  const after = head?.fields ?? {};
  const keys = [...Object.keys(after), ...Object.keys(before).filter((k) => !(k in after))];
  return keys
    .filter((k) => !sameValue(before[k], after[k]))
    .map((k) => ({ field: k, before: before[k] ?? null, after: after[k] ?? null }));
}

export function wordDiff(before: string, after: string): WordPart[] {
  const raw: WordPart[] = diffWordsWithSpace(before, after).map((p) => {
    const part: WordPart = { value: p.value };
    if (p.added) part.added = true;
    if (p.removed) part.removed = true;
    return part;
  });
  // Merge changes split only by spaces into whole phrases: "out of scope", not "out" "of" "scope".
  const isChange = (p?: WordPart) => !!p && (p.added || p.removed);
  const out: WordPart[] = [];
  let removed = "";
  let added = "";
  const flush = () => {
    if (removed) out.push({ value: removed, removed: true });
    if (added) out.push({ value: added, added: true });
    removed = added = "";
  };
  raw.forEach((p, i) => {
    const bridging = !isChange(p) && /^\s+$/.test(p.value) && isChange(raw[i - 1]) && isChange(raw[i + 1]);
    if (p.removed) removed += p.value;
    else if (p.added) added += p.value;
    else if (bridging) {
      removed += p.value;
      added += p.value;
    } else {
      flush();
      out.push(p);
    }
  });
  flush();
  return out;
}

function withPreamble(r: ParsedRecord | null): Section[] {
  if (!r) return [];
  return r.preamble ? [{ heading: PREAMBLE_HEADING, body: r.preamble }, ...r.sections] : r.sections;
}

export function diffSections(base: ParsedRecord | null, head: ParsedRecord | null): SectionChange[] {
  const b = withPreamble(base);
  const h = withPreamble(head);
  const key = (s: Section) => s.heading.trim().toLowerCase();
  const baseByKey = new Map(b.map((s) => [key(s), s]));
  const headKeys = new Set(h.map(key));

  const out: SectionChange[] = h.map((s) => {
    const prev = baseByKey.get(key(s));
    if (!prev) {
      return { heading: s.heading, status: base ? "added" : "unchanged", before: null, after: s.body, words: [] };
    }
    if (prev.body === s.body) {
      return { heading: s.heading, status: "unchanged", before: prev.body, after: s.body, words: [] };
    }
    const change: SectionChange = {
      heading: s.heading,
      status: "changed",
      before: prev.body,
      after: s.body,
      // Citations are shortened first, so a reader sees "00:03:05", not a file path.
      words: wordDiff(shortenCitations(prev.body), shortenCitations(s.body)),
    };
    const tb = extractTable(prev.body);
    const ta = extractTable(s.body);
    if (tb && ta) {
      change.table = diffTables(tb.table, ta.table);
      change.textWords = tb.text === ta.text ? null : wordDiff(shortenCitations(tb.text), shortenCitations(ta.text));
    }
    return change;
  });

  for (const s of b) {
    if (!headKeys.has(key(s))) {
      out.push({ heading: s.heading, status: "removed", before: s.body, after: null, words: [] });
    }
  }
  return out;
}

const rowKey = (r: ChangeHistoryRow) => r.cells.join("\u0000");

export function newHistoryRows(base: ParsedRecord | null, head: ParsedRecord | null): ChangeHistoryRow[] {
  if (!head) return [];
  const seen = new Set((base?.changeHistory ?? []).map(rowKey));
  return head.changeHistory.filter((r) => !seen.has(rowKey(r)));
}

/** GitHub file status: added, modified, removed, renamed, copied, changed, unchanged. */
export function recordAction(
  fileStatus: string,
  base: ParsedRecord | null,
  head: ParsedRecord | null,
): RecordAction {
  if (fileStatus === "removed" || !head) return "removed";
  if (fileStatus === "added" || fileStatus === "copied" || !base) return "new";
  if (head.status === "withdrawn" && base.status !== "withdrawn") return "withdrawn";
  return "changed";
}

export function diffRecord(
  path: string,
  fileStatus: string,
  base: ParsedRecord | null,
  head: ParsedRecord | null,
  previousPath: string | null = null,
): RecordChange {
  const action = recordAction(fileStatus, base, head);
  const shown = head ?? base;
  const isNew = action === "new";
  return {
    path,
    previousPath,
    action,
    id: shown?.id ?? null,
    kind: shown?.kind ?? "other",
    title: shown?.title ?? null,
    base,
    head,
    fieldChanges: isNew ? [] : diffFields(base, head),
    sectionChanges: diffSections(isNew ? null : base, head),
    newHistoryRows: newHistoryRows(isNew ? null : base, head),
  };
}

export function summarise(changes: RecordChange[]) {
  const count = (a: RecordAction) => changes.filter((c) => c.action === a).length;
  return {
    changed: count("changed"),
    new: count("new"),
    withdrawn: count("withdrawn"),
    removed: count("removed"),
  };
}

const GROUP_ORDER = ["decision", "requirement", "process", "design", "epic", "story", "action", "other"] as const;

export const GROUP_LABEL: Record<(typeof GROUP_ORDER)[number], string> = {
  decision: "Decisions",
  requirement: "Requirements",
  process: "Process",
  design: "Design",
  epic: "Epics and stories",
  story: "Epics and stories",
  action: "Actions",
  other: "Other records",
};

/** Sort into review order: decisions, requirements, process, design, epics and stories, actions, then anything else. */
export function sortForReview(changes: RecordChange[]): RecordChange[] {
  const rank = (c: RecordChange) => {
    const i = GROUP_ORDER.indexOf(c.kind);
    // Epics and stories share a group; epics first.
    return i === GROUP_ORDER.indexOf("story") ? GROUP_ORDER.indexOf("epic") + 0.5 : i;
  };
  return [...changes].sort((a, b) => rank(a) - rank(b) || (a.id ?? a.path).localeCompare(b.id ?? b.path, "en", { numeric: true }));
}
