import type { ParsedRecord, RecordKind, Section } from "./types";

const ID_RUN = /^(?:[A-Z]{2,5}-\d{3,}|to|and|,|\s)+$/;
const HAS_ID = /\b[A-Z]{2,5}-\d{3,}\b/;

const PR_KIND: Record<string, string> = {
  ingest: "New input",
  design: "Design",
  stories: "Stories",
  build: "Build",
  "publish-stories": "SPM update",
  config: "Setup",
};

function capitalise(s: string) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

/** The kind of pull request, from the "kind: title" convention in the engagement repo. */
export function prKind(title: string): string | null {
  const m = /^([a-z][\w-]*):\s/.exec(title.trim());
  if (!m) return null;
  return PR_KIND[m[1]] ?? capitalise(m[1].replace(/-/g, " "));
}

/**
 * A plain title for a pull request: no "kind:" prefix, and no list of record IDs.
 * "ingest: supplier enquiry portal (DEC-003, REQ-014)" becomes "Supplier enquiry portal".
 */
export function cleanTitle(title: string): string {
  const t = title.trim().replace(/^[a-z][\w-]*:\s+/, "");
  const m = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(t);
  if (m) {
    const [, main, paren] = m;
    if (!main.trim() || ID_RUN.test(main.trim())) return capitalise(paren.trim());
    if (HAS_ID.test(paren)) return capitalise(main.trim());
  }
  return capitalise(t);
}

export interface InputDescription {
  kind: "Meeting" | "Note" | "Input";
  /** For example "11 Dec 2026", or null when the file name has no date. */
  date: string | null;
  name: string;
}

/** Describe an input file such as inputs/meetings/2026-12-11-supplier-enquiry-portal.md in plain words. */
export function describeInput(path: string): InputDescription {
  const kind = path.includes("/meetings/") ? "Meeting" : path.includes("/manual/") ? "Note" : "Input";
  const base = (path.split("/").pop() ?? path).replace(/\.md$/, "");
  const m = /^(\d{4})-(\d{2})-(\d{2})-(.+)$/.exec(base);
  if (!m) return { kind, date: null, name: capitalise(base.replace(/-/g, " ")) };
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  const date = isNaN(d.getTime())
    ? null
    : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return { kind, date, name: capitalise(m[4].replace(/-/g, " ")) };
}

const GIST: Record<RecordKind, RegExp | null> = {
  decision: /^decision$/i,
  requirement: /^statement$/i,
  design: /^design decision$/i,
  epic: /^outcome$/i,
  story: /^story$/i,
  action: /^action$/i,
  process: /^(to-be|to-be steps)$/i,
  other: null,
};

const NOT_GIST = /^(open questions|change history)$/i;

/** The section that says what a record is about, in the record's own words. */
export function gistSection(r: ParsedRecord): Section | null {
  const re = GIST[r.kind];
  const found = re ? r.sections.find((s) => re.test(s.heading.trim())) : undefined;
  if (found) return found;
  return r.sections.find((s) => !NOT_GIST.test(s.heading.trim()) && s.body.trim()) ?? null;
}

const CITE = /inputs\/[^\s,;()<>|`]+?\.md(?:#(\d{1,2}:\d{2}:\d{2}))?/g;

/** Shorten citations in running text: a transcript moment becomes its time, a whole file its plain name. */
export function shortenCitations(text: string): string {
  return text.replace(CITE, (m, time?: string) => time ?? describeInput(m).name);
}
