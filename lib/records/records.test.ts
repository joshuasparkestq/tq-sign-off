import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseCitations, parseRecord, idFromPath } from "./parse";
import { diffRecord, sortForReview, summarise } from "./diff";
import { runChecks } from "./checks";
import { cleanTitle, describeInput, gistSection, prKind, shortenCitations as shortenCitationsFn } from "./present";
import { fileRole, findTranscriptLine, splitTranscriptLine } from "./files";

const fx = (name: string) => readFileSync(join(__dirname, "__fixtures__", name), "utf8");

const DEC_PATH = "decisions/DEC-003-supplier-portal-phase-two.md";
const REQ_PATH = "requirements/REQ-014-supplier-enquiry-form.md";

describe("parseRecord", () => {
  it("reads a requirement's fields, sections, open questions and links", () => {
    const r = parseRecord(REQ_PATH, fx("REQ-014.md"));
    expect(r.id).toBe("REQ-014");
    expect(r.kind).toBe("requirement");
    expect(r.status).toBe("agreed");
    expect(r.fields.priority).toBe("must");
    expect(r.fields.design).toEqual([]);
    expect(r.sections.map((s) => s.heading)).toEqual([
      "Statement",
      "Rationale",
      "Open questions",
      "Change history",
    ]);
    expect(r.openQuestions).toHaveLength(6);
    expect(r.openQuestions[0]).toMatch(/^Which AP team/);
    expect(r.links).toEqual({ decisions: ["DEC-003"] });
    expect(r.sources).toEqual([
      {
        raw: "inputs/meetings/2026-12-11-supplier-enquiry-portal.md#00:05:30",
        path: "inputs/meetings/2026-12-11-supplier-enquiry-portal.md",
        time: "00:05:30",
      },
    ]);
    expect(r.changeHistory).toHaveLength(1);
    expect(r.changeHistory[0].change).toBe("Created");
  });

  it("keeps the text before the first section and reads a note source", () => {
    const r = parseRecord("design/process/PRC-002-supplier-enquiry.md", fx("PRC-002.md"));
    expect(r.kind).toBe("process");
    expect(r.preamble).toMatch(/^Step lists as stated/);
    expect(r.sources[0]).toMatchObject({ path: "inputs/meetings/2026-12-11-supplier-enquiry-portal.md", time: null });
    expect(r.links.requirements).toEqual(["REQ-014", "REQ-015"]);
    expect(r.openQuestions).toHaveLength(2);
  });

  it("treats 'None' as no open questions and normalises dates", () => {
    const text = `---\nid: DEC-009\ntitle: T\nstatus: agreed\ndate: 2026-12-01\nsource:\naffects: []\n---\n\n## Decision\n\nX.\n\n## Open questions\n\n- None\n`;
    const r = parseRecord("decisions/DEC-009-t.md", text);
    expect(r.fields.date).toBe("2026-12-01");
    expect(r.fields.source).toBeNull();
    expect(r.openQuestions).toEqual([]);
    expect(r.sources).toEqual([]);
  });

  it("survives broken front matter and unknown prefixes", () => {
    const text = `---\nid: [unclosed\n---\n\n## Body\n\nHello.\n`;
    const r = parseRecord("risks/RSK-001-something.md", text);
    expect(r.parseError).not.toBeNull();
    expect(r.id).toBe("RSK-001");
    expect(r.kind).toBe("other");
    expect(r.sections[0]).toEqual({ heading: "Body", body: "Hello." });
  });

  it("does not split on headings inside code blocks", () => {
    const text = "---\nid: US-099\n---\n\n## Notes\n\n```\n## not a heading\n```\n\n## Open questions\n\n- One\n";
    const r = parseRecord("stories/US-099-x.md", text);
    expect(r.sections.map((s) => s.heading)).toEqual(["Notes", "Open questions"]);
  });

  it("collects links from any field that holds only IDs", () => {
    const text = "---\nid: US-050\nepic: EP-001\nrequirements: [REQ-001, REQ-002]\ndesign: [SD-002]\nrisks: [RSK-001]\nspm_number: STRY0010019\n---\n";
    const r = parseRecord("stories/US-050-x.md", text);
    expect(r.links).toEqual({
      epic: ["EP-001"],
      requirements: ["REQ-001", "REQ-002"],
      design: ["SD-002"],
      risks: ["RSK-001"],
    });
  });
});

describe("citations and transcripts", () => {
  it("finds several citations in one cell", () => {
    const c = parseCitations(
      "inputs/meetings/a.md#00:03:05, inputs/meetings/a.md#00:07:50 and (inputs/manual/b.md)",
    );
    expect(c.map((x) => x.raw)).toEqual([
      "inputs/meetings/a.md#00:03:05",
      "inputs/meetings/a.md#00:07:50",
      "inputs/manual/b.md",
    ]);
  });

  it("finds the quoted transcript line", () => {
    const line = findTranscriptLine(fx("transcript.md"), "00:05:30");
    expect(line).toMatch(/^\[00:05:30\] AP lead: The form should ask/);
    expect(splitTranscriptLine(line!)).toMatchObject({ time: "00:05:30", speaker: "AP lead" });
    expect(findTranscriptLine(fx("transcript.md"), "09:99:99")).toBeNull();
  });

  it("classifies files", () => {
    expect(fileRole("decisions/DEC-003-x.md")).toBe("record");
    expect(fileRole("risks/RSK-001-x.md")).toBe("record");
    expect(fileRole("inputs/meetings/a.md")).toBe("input");
    expect(fileRole("CLAUDE.md")).toBe("other");
    expect(fileRole("decisions/README.md")).toBe("other");
    expect(fileRole("docs/REQ-001-generated.md")).toBe("other");
    expect(fileRole(".claude/skills/x.md")).toBe("other");
    expect(idFromPath("stories/EP-001-capture.md")).toBe("EP-001");
  });
});

describe("diffRecord", () => {
  const base = parseRecord(DEC_PATH, fx("DEC-003.base.md"));
  const head = parseRecord(DEC_PATH, fx("DEC-003.head.md"));
  const change = diffRecord(DEC_PATH, "modified", base, head);

  it("marks a modified file as changed", () => {
    expect(change.action).toBe("changed");
    expect(change.id).toBe("DEC-003");
  });

  it("lists front matter changes including the title", () => {
    const fields = change.fieldChanges.map((f) => f.field);
    expect(fields).toEqual(expect.arrayContaining(["title", "status", "date", "affects"]));
    expect(fields).not.toContain("owner");
    const title = change.fieldChanges.find((f) => f.field === "title")!;
    expect(title.before).toBe("Supplier portal access is out of scope for phase one");
  });

  it("gives a word level change for the Decision section", () => {
    const decision = change.sectionChanges.find((s) => s.heading === "Decision")!;
    expect(decision.status).toBe("changed");
    expect(decision.words.some((w) => w.added)).toBe(true);
    expect(decision.words.some((w) => w.removed)).toBe(true);
    // Rebuilding the after text from the parts gives the head text.
    expect(decision.words.filter((w) => !w.removed).map((w) => w.value).join("")).toBe(decision.after);
  });

  it("finds the new change history row", () => {
    expect(change.newHistoryRows).toHaveLength(1);
    expect(change.newHistoryRows[0].date).toBe("2026-12-11");
  });

  it("marks withdrawn and removed records", () => {
    const withdrawnText = fx("REQ-014.md").replace("status: agreed", "status: withdrawn");
    const w = diffRecord(REQ_PATH, "modified", parseRecord(REQ_PATH, fx("REQ-014.md")), parseRecord(REQ_PATH, withdrawnText));
    expect(w.action).toBe("withdrawn");
    const r = diffRecord(REQ_PATH, "removed", parseRecord(REQ_PATH, fx("REQ-014.md")), null);
    expect(r.action).toBe("removed");
    expect(r.sectionChanges.every((s) => s.status === "removed")).toBe(true);
  });

  it("new records have no field or section changes to show", () => {
    const n = diffRecord(REQ_PATH, "added", null, parseRecord(REQ_PATH, fx("REQ-014.md")));
    expect(n.action).toBe("new");
    expect(n.fieldChanges).toEqual([]);
    expect(n.newHistoryRows).toHaveLength(1);
  });

  it("sorts and summarises for review", () => {
    const req = diffRecord(REQ_PATH, "added", null, parseRecord(REQ_PATH, fx("REQ-014.md")));
    const prc = diffRecord("design/process/PRC-002-x.md", "added", null, parseRecord("design/process/PRC-002-x.md", fx("PRC-002.md")));
    const sorted = sortForReview([prc, req, change]);
    expect(sorted.map((c) => c.id)).toEqual(["DEC-003", "REQ-014", "PRC-002"]);
    expect(summarise(sorted)).toEqual({ changed: 1, new: 2, withdrawn: 0, removed: 0 });
  });
});

describe("runChecks", () => {
  const mainIds = new Map([
    ["DEC-003", ["decisions/DEC-003-supplier-portal-phase-two.md"]],
    ["REQ-001", ["requirements/REQ-001-auto-case-creation.md"]],
  ]);

  it("raises nothing for the PR #24 records", () => {
    const changes = [
      diffRecord(DEC_PATH, "modified", parseRecord(DEC_PATH, fx("DEC-003.base.md")), parseRecord(DEC_PATH, fx("DEC-003.head.md"))),
      diffRecord(REQ_PATH, "added", null, parseRecord(REQ_PATH, fx("REQ-014.md"))),
      diffRecord("design/process/PRC-002-x.md", "added", null, parseRecord("design/process/PRC-002-x.md", fx("PRC-002.md"))),
    ];
    expect(runChecks(changes, mainIds)).toEqual([]);
  });

  it("flags a fixture that breaks each rule", () => {
    const noSource = parseRecord(
      "decisions/DEC-010-x.md",
      "---\nid: DEC-010\ntitle: X\nstatus: agreed\nsource:\n---\n## Decision\n\nX.\n",
    );
    const changedNoRow = parseRecord(DEC_PATH, fx("DEC-003.head.md").replace(/\| 2026-12-11 \| Changed[^\n]*\n?/, ""));
    const reused = parseRecord(
      "requirements/REQ-001-reused.md",
      fx("REQ-014.md").replace("id: REQ-014", "id: REQ-001"),
    );
    const noDecisions = parseRecord(REQ_PATH, fx("REQ-014.md").replace("decisions: [DEC-003]", "decisions: []"));

    const changes = [
      diffRecord("decisions/DEC-010-x.md", "added", null, noSource),
      diffRecord(DEC_PATH, "modified", parseRecord(DEC_PATH, fx("DEC-003.base.md")), changedNoRow),
      diffRecord("requirements/REQ-001-reused.md", "added", null, reused),
      diffRecord("requirements/REQ-099-gone.md", "removed", parseRecord("requirements/REQ-099-gone.md", fx("REQ-014.md")), null),
      diffRecord(REQ_PATH, "added", null, noDecisions),
    ];
    const rules = runChecks(changes, mainIds).map((w) => `${w.rule}:${w.recordId}`);
    expect(rules).toEqual([
      "no-source:DEC-010",
      "changed-without-history:DEC-003",
      "id-reused:REQ-001",
      "record-deleted:REQ-014",
      "requirement-without-decisions:REQ-014",
    ]);
  });
});

describe("table sections", () => {
  const before = "Intro.\n\n| Element | Type | Notes |\n| --- | --- | --- |\n| a | field | old note |\n| b | field | keep |\n| c | table | gone |\n";
  const after = "Intro.\n\n| Element | Type | Notes |\n| --- | --- | --- |\n| a | field | new note |\n| b | field | keep |\n| d | flow | added |\n";

  it("compares tables row by row, matched on the first cell", () => {
    const base = parseRecord("design/solution/SD-001-x.md", `---\nid: SD-001\n---\n\n## ServiceNow elements\n\n${before}`);
    const head = parseRecord("design/solution/SD-001-x.md", `---\nid: SD-001\n---\n\n## ServiceNow elements\n\n${after}`);
    const s = diffRecord("design/solution/SD-001-x.md", "modified", base, head).sectionChanges[0];
    expect(s.table?.header).toEqual(["Element", "Type", "Notes"]);
    expect(s.table?.rows.map((r) => r.status)).toEqual(["changed", "unchanged", "removed", "added"]);
    const notes = s.table!.rows[0].cells[2];
    expect(notes.some((p) => p.added && p.value === "new")).toBe(true);
    expect(notes.some((p) => p.removed && p.value === "old")).toBe(true);
    expect(s.textWords).toBeNull();
  });
});

describe("plain presentation", () => {
  it("cleans pull request titles", () => {
    expect(cleanTitle("ingest: supplier enquiry portal (DEC-003, REQ-014, REQ-015, ACT-005, PRC-002)")).toBe("Supplier enquiry portal");
    expect(cleanTitle("ingest: process mapping workshop (PRC-001 as-is and to-be)")).toBe("Process mapping workshop");
    expect(cleanTitle("build: US-001 US-002 US-014 (app foundations)")).toBe("App foundations");
    expect(cleanTitle("stories: US-014 to US-017 (mock ERP)")).toBe("Mock ERP");
    expect(cleanTitle("ingest: AP lead email (9 December)")).toBe("AP lead email (9 December)");
    expect(cleanTitle("Fix typo")).toBe("Fix typo");
    expect(prKind("ingest: x")).toBe("New input");
    expect(prKind("publish-stories: x")).toBe("SPM update");
    expect(prKind("Fix typo")).toBeNull();
  });

  it("describes inputs", () => {
    expect(describeInput("inputs/meetings/2026-12-11-supplier-enquiry-portal.md")).toEqual({
      kind: "Meeting",
      date: "11 Dec 2026",
      name: "Supplier enquiry portal",
    });
    expect(describeInput("inputs/manual/notes.md")).toEqual({ kind: "Note", date: null, name: "Notes" });
  });

  it("finds the gist of a record", () => {
    expect(gistSection(parseRecord(REQ_PATH, fx("REQ-014.md")))?.heading).toBe("Statement");
    expect(gistSection(parseRecord("design/process/PRC-002-x.md", fx("PRC-002.md")))?.heading).toBe("To-be");
    expect(gistSection(parseRecord("x/RSK-001-x.md", "---\nid: RSK-001\n---\n\n## Risk\n\nR.\n"))?.heading).toBe("Risk");
  });
});

describe("shortenCitations", () => {
  it("keeps the time or the plain name", () => {
    expect(shortenCitationsFn("brought forward (inputs/meetings/2026-12-11-x-y.md#00:03:05).")).toBe("brought forward (00:03:05).");
    expect(shortenCitationsFn("see inputs/manual/2026-12-09-email-ap-lead.md")).toBe("see Email ap lead");
  });
});

describe("wordDiff", () => {
  it("groups neighbouring changes into phrases", async () => {
    const { wordDiff } = await import("./diff");
    const parts = wordDiff("access is out of scope for phase one", "enquiries come into phase one");
    expect(parts.filter((p) => p.removed).map((p) => p.value.trim())).toEqual(["access is out of scope for"]);
    expect(parts.filter((p) => p.added).map((p) => p.value.trim())).toEqual(["enquiries come into"]);
    expect(parts.filter((p) => !p.removed).map((p) => p.value).join("")).toBe("enquiries come into phase one");
    expect(parts.filter((p) => !p.added).map((p) => p.value).join("")).toBe("access is out of scope for phase one");
  });
});
