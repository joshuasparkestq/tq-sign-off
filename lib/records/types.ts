export type RecordKind =
  | "decision"
  | "requirement"
  | "process"
  | "design"
  | "epic"
  | "story"
  | "action"
  | "other";

export type FieldValue = string | string[] | null;

export interface Section {
  heading: string;
  /** Markdown body of the section, trimmed, without the heading line. */
  body: string;
}

export interface Citation {
  /** Full citation text as written, for example inputs/meetings/x.md#00:05:30 */
  raw: string;
  /** Repo path of the input file, for example inputs/meetings/x.md */
  path: string;
  /** hh:mm:ss, when the citation points at a transcript moment. */
  time: string | null;
}

export interface ChangeHistoryRow {
  date: string;
  change: string;
  source: string;
  /** All cells as written, in case the table has extra columns. */
  cells: string[];
}

export interface ParsedRecord {
  path: string;
  id: string | null;
  prefix: string | null;
  kind: RecordKind;
  title: string | null;
  status: string | null;
  /** Every front matter field, normalised to string, string list or null. */
  fields: Record<string, FieldValue>;
  /** Text between the front matter and the first section heading. */
  preamble: string;
  sections: Section[];
  changeHistory: ChangeHistoryRow[];
  openQuestions: string[];
  /** IDs this record links to, by field name. */
  links: Record<string, string[]>;
  sources: Citation[];
  /** Set when the front matter could not be read. The body is still split into sections. */
  parseError: string | null;
}

export type RecordAction = "new" | "changed" | "withdrawn" | "removed";

export interface FieldChange {
  field: string;
  before: FieldValue;
  after: FieldValue;
}

export interface WordPart {
  value: string;
  added?: boolean;
  removed?: boolean;
}

export type SectionChangeStatus = "added" | "removed" | "changed" | "unchanged";

export interface SectionChange {
  heading: string;
  status: SectionChangeStatus;
  before: string | null;
  after: string | null;
  /** Word level changes from before to after. Empty when unchanged. */
  words: WordPart[];
  /** Set when both versions hold a table: the table compared row by row. */
  table?: import("./tables").TableDiff;
  /** With table: word changes in the text around the table, or null when that text is unchanged. */
  textWords?: WordPart[] | null;
}

export interface RecordChange {
  path: string;
  previousPath: string | null;
  action: RecordAction;
  id: string | null;
  kind: RecordKind;
  title: string | null;
  base: ParsedRecord | null;
  head: ParsedRecord | null;
  fieldChanges: FieldChange[];
  sectionChanges: SectionChange[];
  /** Change history rows present at head but not at base. */
  newHistoryRows: ChangeHistoryRow[];
}

export type CheckRule =
  | "no-source"
  | "changed-without-history"
  | "id-reused"
  | "record-deleted"
  | "requirement-without-decisions";

export interface CheckWarning {
  rule: CheckRule;
  recordId: string | null;
  path: string;
  message: string;
}
