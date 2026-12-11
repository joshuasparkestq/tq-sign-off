import { idFromPath } from "./parse";

export type FileRole = "record" | "input" | "other";

/** Folders that never hold records, even when a file name looks like one. */
const NON_RECORD_ROOTS = new Set(["inputs", "build", "docs", "templates", ".claude", ".github", "tools", "tests", "runbook", "data"]);

export function fileRole(path: string): FileRole {
  const root = path.split("/")[0];
  if (root === "inputs") return "input";
  if (path.endsWith(".md") && !NON_RECORD_ROOTS.has(root) && idFromPath(path)) return "record";
  return "other";
}

/** Find the transcript line for a time, such as "[00:05:30] AP lead: ...". */
export function findTranscriptLine(text: string, time: string): string | null {
  const wanted = `[${time}]`;
  for (const line of text.split(/\r?\n/)) {
    if (line.trimStart().startsWith(wanted)) return line.trim();
  }
  return null;
}

/** Parse a transcript line into its parts. */
export function splitTranscriptLine(line: string): { time: string; speaker: string | null; text: string } | null {
  const m = /^\[(\d{1,2}:\d{2}:\d{2})\]\s*(?:([^:]{1,80}):\s*)?(.*)$/.exec(line.trim());
  if (!m) return null;
  return { time: m[1], speaker: m[2]?.trim() ?? null, text: m[3] };
}
