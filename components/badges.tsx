import type { RecordAction } from "@/lib/records/types";
import type { MergeStatus } from "@/lib/github";

const ACTION: Record<RecordAction, { label: string; cls: string }> = {
  new: { label: "New", cls: "bg-cyan/20 text-navy" },
  changed: { label: "Changed", cls: "bg-orange/15 text-orange" },
  withdrawn: { label: "Withdrawn", cls: "bg-gray-100 text-gray-500" },
  removed: { label: "Deleted", cls: "text-orange ring-1 ring-orange/40" },
};

export function ActionBadge({ action }: { action: RecordAction }) {
  const a = ACTION[action];
  return <span className={`inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${a.cls}`}>{a.label}</span>;
}

export function StatusPill({ status }: { status: string | null }) {
  if (!status) return null;
  const cls =
    status === "agreed" || status === "closed"
      ? "text-teal ring-teal/40"
      : status === "changed"
        ? "text-orange ring-orange/40"
        : status === "withdrawn"
          ? "text-gray-500 ring-gray-300"
          : "text-navy ring-navy/20";
  return <span className={`inline-flex rounded px-1.5 py-0.5 text-xs ring-1 ${cls}`}>{status}</span>;
}

const MERGE: Record<MergeStatus, { label: string; cls: string }> = {
  "can-merge": { label: "Ready", cls: "bg-teal/10 text-teal" },
  conflicts: { label: "Clash", cls: "bg-orange/10 text-orange" },
  blocked: { label: "On hold", cls: "bg-orange/10 text-orange" },
  checking: { label: "Checking", cls: "bg-gray-100 text-gray-600" },
  draft: { label: "Draft", cls: "bg-gray-100 text-gray-600" },
  merged: { label: "Approved", cls: "bg-teal/10 text-teal" },
  closed: { label: "Not approved", cls: "bg-gray-100 text-gray-600" },
};

export function MergeBadge({ status }: { status: MergeStatus }) {
  const m = MERGE[status];
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${m.cls}`}>{m.label}</span>;
}

export const MERGE_EXPLAIN: Record<MergeStatus, string> = {
  "can-merge": "Ready to approve.",
  conflicts: "This update clashes with items already agreed. The team needs to fix that before it can be approved.",
  blocked: "This update cannot be approved yet. It is waiting on another check.",
  checking: "Still being checked. Reload in a moment.",
  draft: "The team is still working on this. It cannot be approved yet.",
  merged: "Already approved. These items are agreed.",
  closed: "Closed without approval.",
};
