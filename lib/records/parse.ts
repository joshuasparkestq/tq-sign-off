import matter from "gray-matter";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import { toString as mdToString } from "mdast-util-to-string";
import type { Root, RootContent, Table } from "mdast";
import type {
  ChangeHistoryRow,
  Citation,
  FieldValue,
  ParsedRecord,
  RecordKind,
  Section,
} from "./types";

const PREFIX_KIND: Record<string, RecordKind> = {
  DEC: "decision",
  REQ: "requirement",
  PRC: "process",
  SD: "design",
  EP: "epic",
  US: "story",
  ACT: "action",
};

export const KIND_LABEL: Record<RecordKind, string> = {
  decision: "Decision",
  requirement: "Requirement",
  process: "Process",
  design: "Solution design",
  epic: "Epic",
  story: "Story",
  action: "Action",
  other: "Record",
};

/** Front matter fields that hold links to other records. */
export const LINK_FIELDS = [
  "decisions",
  "requirements",
  "design",
  "stories",
  "epic",
  "affects",
] as const;

export const ID_PATTERN = /\b([A-Z]{2,5})-(\d{3,})\b/;
const ID_ONLY = /^[A-Z]{2,5}-\d{3,}$/;
const FILE_ID = /^([A-Z]{2,5}-\d{3,})(?:-.*)?\.md$/;
const CITATION = /inputs\/[^\s,;()[\]|`]+?\.md(?:#\d{1,2}:\d{2}:\d{2})?/g;

export function kindForPrefix(prefix: string | null): RecordKind {
  return (prefix && PREFIX_KIND[prefix]) || "other";
}

/** The record ID in a file name such as REQ-014-supplier-enquiry-form.md, or null. */
export function idFromPath(path: string): string | null {
  const base = path.split("/").pop() ?? "";
  const m = FILE_ID.exec(base);
  return m ? m[1] : null;
}

export function prefixOf(id: string | null): string | null {
  if (!id) return null;
  const m = /^([A-Z]{2,5})-/.exec(id);
  return m ? m[1] : null;
}

function normaliseValue(value: unknown): FieldValue {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) {
    return isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10);
  }
  if (Array.isArray(value)) {
    return value
      .map((v) => normaliseValue(v))
      .flatMap((v) => (v === null ? [] : Array.isArray(v) ? v : [v]));
  }
  if (typeof value === "object") return JSON.stringify(value);
  const s = String(value).trim();
  return s === "" ? null : s;
}

export function fieldText(value: FieldValue): string {
  if (value === null) return "";
  return Array.isArray(value) ? value.join(", ") : value;
}

export function parseCitations(text: string | null | undefined): Citation[] {
  if (!text) return [];
  const out: Citation[] = [];
  const seen = new Set<string>();
  for (const m of text.matchAll(CITATION)) {
    const raw = m[0];
    if (seen.has(raw)) continue;
    seen.add(raw);
    const [path, time] = raw.split("#");
    out.push({ raw, path, time: time ? padTime(time) : null });
  }
  return out;
}

function padTime(t: string): string {
  return t.length === 7 ? `0${t}` : t;
}

/** Split raw front matter off by hand when the YAML cannot be read. */
function splitFrontMatter(text: string): { yaml: string; body: string } {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  if (!m) return { yaml: "", body: text };
  return { yaml: m[1], body: text.slice(m[0].length) };
}

const parser = unified().use(remarkParse).use(remarkGfm);

function splitSections(body: string): {
  preamble: string;
  sections: Section[];
  nodesBySection: Map<number, RootContent[]>;
} {
  const tree = parser.parse(body) as Root;
  const headings: { index: number; node: RootContent }[] = [];
  tree.children.forEach((node, index) => {
    if (node.type === "heading" && node.depth === 2) headings.push({ index, node });
  });

  const offset = (n: RootContent, which: "start" | "end") =>
    n.position?.[which].offset ?? (which === "start" ? 0 : body.length);

  const preambleEnd = headings.length ? offset(headings[0].node, "start") : body.length;
  const preamble = body.slice(0, preambleEnd).trim();

  const sections: Section[] = [];
  const nodesBySection = new Map<number, RootContent[]>();
  headings.forEach((h, i) => {
    const next = headings[i + 1];
    const start = offset(h.node, "end");
    const end = next ? offset(next.node, "start") : body.length;
    sections.push({
      heading: mdToString(h.node).trim(),
      body: body.slice(start, end).trim(),
    });
    nodesBySection.set(
      i,
      tree.children.slice(h.index + 1, next ? next.index : tree.children.length),
    );
  });
  return { preamble, sections, nodesBySection };
}

function isNone(text: string): boolean {
  return /^(none|n\/a|none\.?)$/i.test(text.trim().replace(/\.$/, ""));
}

function readOpenQuestions(nodes: RootContent[]): string[] {
  const out: string[] = [];
  for (const node of nodes) {
    if (node.type === "list") {
      for (const item of node.children) {
        const t = mdToString(item).trim();
        if (t && !isNone(t)) out.push(t);
      }
    } else if (node.type === "paragraph") {
      const t = mdToString(node).trim();
      if (t && !isNone(t)) out.push(t);
    }
  }
  return out;
}

function readHistory(nodes: RootContent[]): ChangeHistoryRow[] {
  const table = nodes.find((n): n is Table => n.type === "table");
  if (!table) return [];
  return table.children.slice(1).map((row) => {
    const cells = row.children.map((c) => mdToString(c).trim());
    return { date: cells[0] ?? "", change: cells[1] ?? "", source: cells[2] ?? "", cells };
  });
}

export function parseRecord(path: string, text: string): ParsedRecord {
  let data: Record<string, unknown> = {};
  let body: string;
  let parseError: string | null = null;
  try {
    // Passing options turns off gray-matter's shared cache.
    const parsed = matter(text, {});
    data = (parsed.data ?? {}) as Record<string, unknown>;
    body = parsed.content;
  } catch (e) {
    parseError = e instanceof Error ? e.message : "The record header could not be read.";
    body = splitFrontMatter(text).body;
  }

  const fields: Record<string, FieldValue> = {};
  for (const [k, v] of Object.entries(data)) fields[k] = normaliseValue(v);

  const fmId = typeof fields.id === "string" ? fields.id : null;
  const id = fmId ?? idFromPath(path);
  const prefix = prefixOf(id);

  const { preamble, sections, nodesBySection } = splitSections(body);
  const findSection = (re: RegExp) => sections.findIndex((s) => re.test(s.heading));

  const oqIndex = findSection(/^open questions$/i);
  const openQuestions = oqIndex >= 0 ? readOpenQuestions(nodesBySection.get(oqIndex) ?? []) : [];

  const chIndex = findSection(/^change history$/i);
  const changeHistory = chIndex >= 0 ? readHistory(nodesBySection.get(chIndex) ?? []) : [];

  const links: Record<string, string[]> = {};
  for (const [k, v] of Object.entries(fields)) {
    if (k === "id" || v === null) continue;
    const values = Array.isArray(v) ? v : [v];
    const ids = values.filter((x) => ID_ONLY.test(x));
    const isLinkField = (LINK_FIELDS as readonly string[]).includes(k);
    // Known link fields, or any field whose values are all record IDs.
    if (ids.length && (isLinkField || ids.length === values.length)) links[k] = ids;
  }

  const source = typeof fields.source === "string" ? fields.source : fieldText(fields.source ?? null);

  return {
    path,
    id,
    prefix,
    kind: kindForPrefix(prefix),
    title: typeof fields.title === "string" ? fields.title : null,
    status: typeof fields.status === "string" ? fields.status.toLowerCase() : null,
    fields,
    preamble,
    sections,
    changeHistory,
    openQuestions,
    links,
    sources: parseCitations(source),
    parseError,
  };
}
