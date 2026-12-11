import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseRecord } from "@/lib/records/parse";
import { diffRecord, sortForReview, summarise } from "@/lib/records/diff";
import { runChecks } from "@/lib/records/checks";
import { findTranscriptLine } from "@/lib/records/files";
import type { PrReview, ReviewRecord, Quote } from "@/lib/github";

/** A made-up pull request that breaks every check rule, built from the test fixtures. Development only. */
export function fixtureReview(): PrReview {
  const dir = join(process.cwd(), "lib/records/__fixtures__");
  const fx = (n: string) => readFileSync(join(dir, n), "utf8");
  const transcript = fx("transcript.md");
  const DEC = "decisions/DEC-003-supplier-portal-phase-two.md";

  const changes = sortForReview([
    diffRecord(DEC, "modified", parseRecord(DEC, fx("DEC-003.base.md")), parseRecord(DEC, fx("DEC-003.head.md").replace(/\| 2026-12-11 \| Changed[^\n]*\n?/, ""))),
    diffRecord("decisions/DEC-010-no-source.md", "added", null, parseRecord("decisions/DEC-010-no-source.md", "---\nid: DEC-010\ntitle: A decision with no source\nstatus: agreed\ndate: 2026-12-11\nowner: AP lead (Mockco)\nsource:\naffects: []\n---\n\n## Decision\n\nExample only.\n")),
    diffRecord("requirements/REQ-001-reused.md", "added", null, parseRecord("requirements/REQ-001-reused.md", fx("REQ-014.md").replace("id: REQ-014", "id: REQ-001").replace("decisions: [DEC-003]", "decisions: []"))),
    diffRecord("requirements/REQ-099-gone.md", "removed", parseRecord("requirements/REQ-099-gone.md", fx("REQ-014.md").replace("id: REQ-014", "id: REQ-099")), null),
    diffRecord("design/solution/SD-002-exception-case-table.md", "modified", parseRecord("design/solution/SD-002-exception-case-table.md", fx("SD-002.base.md")), parseRecord("design/solution/SD-002-exception-case-table.md", fx("SD-002.head.md"))),
    diffRecord("design/process/PRC-002-supplier-enquiry.md", "added", null, parseRecord("design/process/PRC-002-supplier-enquiry.md", fx("PRC-002.md"))),
  ]);
  const mainIds = new Map([
    ["DEC-003", [DEC]],
    ["REQ-001", ["requirements/REQ-001-auto-case-creation.md"]],
  ]);
  const checks = runChecks(changes, mainIds);
  const records: ReviewRecord[] = changes.map((c) => {
    const quotes: Record<string, Quote> = {};
    for (const cit of [...(c.head ?? c.base)!.sources]) {
      quotes[cit.raw] = { citation: cit, line: cit.time ? findTranscriptLine(transcript, cit.time) : null, url: "#" };
    }
    return { ...c, fileUrl: "#", quotes, links: {}, warnings: checks.filter((w) => w.path === c.path) };
  });
  return {
    number: 0,
    title: "Test fixture: breaks every check",
    url: "#",
    author: "fixture",
    viewerIsAuthor: false,
    createdAt: new Date().toISOString(),
    closedAt: null,
    merge: "can-merge",
    mergeableState: "clean",
    headSha: "fixture",
    baseRef: "main",
    inputsAdded: [{ path: "inputs/meetings/2026-12-11-supplier-enquiry-portal.md", status: "added", additions: 30, deletions: 0, url: "#" }],
    citedInput: null,
    records,
    otherFiles: [{ path: "CLAUDE.md", status: "modified", additions: 1, deletions: 0, url: "#" }],
    checks,
    summary: summarise(changes),
  };
}
