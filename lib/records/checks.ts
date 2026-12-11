import type { CheckWarning, RecordChange } from "./types";

/** Record types whose template carries a source field. */
const SOURCED_PREFIXES = new Set(["DEC", "ACT", "REQ", "PRC"]);

/**
 * Warnings for the product owner. Never blocking.
 * @param mainIds record ID to the file paths that hold it on main.
 */
export function runChecks(changes: RecordChange[], mainIds: Map<string, string[]>): CheckWarning[] {
  const out: CheckWarning[] = [];
  for (const c of changes) {
    const label = c.id ?? c.path;
    const warn = (rule: CheckWarning["rule"], message: string) =>
      out.push({ rule, recordId: c.id, path: c.path, message });

    if (c.action === "removed") {
      warn(
        "record-deleted",
        `${label} was deleted. Items should be marked withdrawn, not deleted.`,
      );
      continue;
    }
    const head = c.head;
    if (!head) continue;

    if (head.prefix && SOURCED_PREFIXES.has(head.prefix) && head.sources.length === 0) {
      warn("no-source", `${label} does not say which meeting or note it came from.`);
    }

    if (head.status === "changed" && c.newHistoryRows.length === 0) {
      warn(
        "changed-without-history",
        `${label} is marked as updated, but does not say why it changed.`,
      );
    }

    if (c.action === "new" && c.id) {
      const others = (mainIds.get(c.id) ?? []).filter((p) => p !== c.path && p !== c.previousPath);
      if (others.length) {
        warn(
          "id-reused",
          `${c.id} is already the number of another item. Each item needs its own number.`,
        );
      }
    }

    if (head.prefix === "REQ") {
      const decisions = head.fields.decisions;
      const empty = decisions === null || decisions === undefined || (Array.isArray(decisions) && decisions.length === 0);
      if (empty) {
        warn("requirement-without-decisions", `${label} is not linked to any decision.`);
      }
    }
  }
  return out;
}
