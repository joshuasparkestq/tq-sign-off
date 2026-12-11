import { renderMarkdown } from "@/lib/markdown";
import { KIND_LABEL, LINK_FIELDS, fieldText } from "@/lib/records/parse";
import { splitTranscriptLine } from "@/lib/records/files";
import {
  describeInput,
  gistSection,
  shortenCitations,
} from "@/lib/records/present";
import type {
  ChangeHistoryRow,
  FieldValue,
  SectionChange,
  WordPart,
} from "@/lib/records/types";
import type { TableDiff, TableRowChange } from "@/lib/records/tables";
import type { ReviewRecord, Quote, LinkTarget } from "@/lib/github";
import { ActionBadge } from "./badges";
import { CheckToggle } from "./review/Progress";
import { CardFooter } from "./review/CardFooter";

const FIELD_LABEL: Record<string, string> = {
  id: "ID",
  spm_number: "SPM number",
  miro: "Miro",
  as_is_frame: "As-is frame",
  to_be_frame: "To-be frame",
  fit: "Platform fit",
};

export function fieldLabel(key: string) {
  return (
    FIELD_LABEL[key] ??
    key.charAt(0).toUpperCase() + key.slice(1).replace(/_/g, " ")
  );
}

/** Shown elsewhere on the card, so not repeated in the field list. */
const HIDDEN_FIELDS = new Set<string>([
  "id",
  "title",
  "source",
  ...LINK_FIELDS,
]);
const SPECIAL = /^(open questions|change history)$/i;

export const recordKey = (r: ReviewRecord) => r.id ?? r.path;

function FieldValueView({ value }: { value: FieldValue }) {
  const text = fieldText(value);
  if (!text) return <span className="text-gray-400">Not set</span>;
  if (/^https?:\/\/\S+$/.test(text)) {
    return (
      <a className="link" href={text} target="_blank" rel="noreferrer">
        Open link
      </a>
    );
  }
  return <span>{text}</span>;
}

function Md({ text, className = "" }: { text: string; className?: string }) {
  return (
    <div
      className={`md ${className}`}
      dangerouslySetInnerHTML={{ __html: renderMarkdown(text) }}
    />
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <h4 className="mb-2 text-xs font-medium uppercase tracking-wider text-gray-400">
      {children}
    </h4>
  );
}

/* ---------- Changes ---------- */

function Words({
  parts,
  side,
  plain = false,
}: {
  parts: WordPart[];
  side: "before" | "after";
  plain?: boolean;
}) {
  return (
    <div className="words">
      {parts.map((p, i) => {
        if (p.added)
          return side === "after" ? (
            plain ? (
              <span key={i}>{p.value}</span>
            ) : (
              <ins key={i}>{p.value}</ins>
            )
          ) : null;
        if (p.removed)
          return side === "before" ? (
            plain ? (
              <span key={i}>{p.value}</span>
            ) : (
              <del key={i}>{p.value}</del>
            )
          ) : null;
        return <span key={i}>{p.value}</span>;
      })}
    </div>
  );
}

/** True when most of the new text is new: highlighting every word then adds noise, not meaning. */
function isRewrite(parts: WordPart[]) {
  const after = parts
    .filter((p) => !p.removed)
    .reduce((n, p) => n + p.value.length, 0);
  const added = parts
    .filter((p) => p.added)
    .reduce((n, p) => n + p.value.length, 0);
  return after > 0 && added / after > 0.6;
}

function OldNewTag({ kind }: { kind: "old" | "new" }) {
  return kind === "old" ? (
    <span className="inline-block rounded bg-gray-200 px-1.5 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wider text-gray-600">
      Old
    </span>
  ) : (
    <span className="inline-block rounded bg-teal px-1.5 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wider text-white">
      New
    </span>
  );
}

function BeforeAfter({ parts }: { parts: WordPart[] }) {
  const plain = isRewrite(parts);
  return (
    <div className="space-y-2">
      <div className="rounded-r-lg border-l-4 border-gray-300 bg-mist px-4 py-3 text-gray-500">
        <div className="mb-1.5">
          <OldNewTag kind="old" />
        </div>
        <Words parts={parts} side="before" plain={plain} />
      </div>
      <div className="rounded-r-lg border-l-4 border-teal bg-cyan/10 px-4 py-3">
        <div className="mb-1.5 flex items-center gap-2">
          <OldNewTag kind="new" />
          {plain && <span className="text-xs text-gray-500">Rewritten in full</span>}
        </div>
        <Words parts={parts} side="after" plain={plain} />
      </div>
    </div>
  );
}

const ROW_STYLE: Record<TableRowChange["status"], string> = {
  added: "",
  removed: "text-gray-400",
  changed: "",
  unchanged: "",
};
const ROW_LABEL: Record<TableRowChange["status"], string | null> = {
  added: "Added",
  removed: "Removed",
  changed: "Changed",
  unchanged: null,
};

function DiffRow({ row }: { row: TableRowChange }) {
  return (
    <tr className={`border-b border-line align-top ${ROW_STYLE[row.status]}`}>
      <td className="px-2 py-2 text-xs text-gray-400">
        {ROW_LABEL[row.status]}
      </td>
      {row.cells.map((cell, j) => (
        <td
          key={j}
          className={`words px-2 py-2 ${row.status === "removed" ? "line-through" : ""}`}
        >
          {cell.map((p, k) =>
            p.added ? (
              <ins key={k}>{shortenCitations(p.value)}</ins>
            ) : p.removed ? (
              <del key={k}>{shortenCitations(p.value)}</del>
            ) : (
              <span key={k}>{shortenCitations(p.value)}</span>
            ),
          )}
        </td>
      ))}
    </tr>
  );
}

function TableDiffView({ table }: { table: TableDiff }) {
  const changedOnly = table.rows.filter((r) => r.status !== "unchanged");
  const unchanged = table.rows.length - changedOnly.length;
  const head = (
    <thead>
      <tr className="text-left text-xs text-gray-500">
        <th className="w-20 px-2 py-1.5 font-medium" />
        {table.header.map((h, i) => (
          <th key={i} className="px-2 py-1.5 font-medium">
            {h}
          </th>
        ))}
      </tr>
    </thead>
  );
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        {head}
        <tbody>
          {changedOnly.map((row, i) => (
            <DiffRow key={i} row={row} />
          ))}
        </tbody>
      </table>
      {unchanged > 0 && (
        <details className="mt-2 text-sm">
          <summary className="cursor-pointer text-gray-500 hover:text-teal">
            Show the whole table ({unchanged} unchanged{" "}
            {unchanged === 1 ? "row" : "rows"})
          </summary>
          <table className="mt-2 w-full border-collapse text-sm">
            {head}
            <tbody>
              {table.rows.map((row, i) => (
                <DiffRow key={i} row={row} />
              ))}
            </tbody>
          </table>
        </details>
      )}
    </div>
  );
}

function ChangedSection({ s }: { s: SectionChange }) {
  if (s.status === "added") {
    return (
      <div>
        <Label>{s.heading} (new section)</Label>
        <Md text={s.after ?? ""} />
      </div>
    );
  }
  if (s.status === "removed") {
    return (
      <div>
        <Label>{s.heading} (section removed)</Label>
        <div className="text-gray-400 line-through">
          <Md text={s.before ?? ""} />
        </div>
      </div>
    );
  }
  return (
    <div>
      <Label>{s.heading}</Label>
      {s.table ? (
        <div className="space-y-3">
          {s.textWords && <BeforeAfter parts={s.textWords} />}
          <TableDiffView table={s.table} />
        </div>
      ) : (
        <BeforeAfter parts={s.words} />
      )}
    </div>
  );
}

function HistoryTable({
  rows,
  highlight,
}: {
  rows: ChangeHistoryRow[];
  highlight: ChangeHistoryRow[];
}) {
  return (
    <table className="w-full border-collapse text-sm">
      <thead>
        <tr className="text-left text-xs text-gray-500">
          <th className="w-28 px-2 py-1.5 font-medium">Date</th>
          <th className="px-2 py-1.5 font-medium">Change</th>
          <th className="w-40 px-2 py-1.5 font-medium">Source</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => {
          const isNew = highlight.includes(r);
          return (
            <tr
              key={i}
              className={`border-t border-line align-top ${isNew ? "bg-orange/5" : ""}`}
            >
              <td className="px-2 py-1.5 whitespace-nowrap">
                {r.date}
                {isNew && (
                  <span className="ml-2 rounded bg-orange px-1 text-[10px] font-semibold text-white">
                    NEW
                  </span>
                )}
              </td>
              <td className="px-2 py-1.5">{r.change}</td>
              <td className="px-2 py-1.5">
                <Md text={r.source} />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/* ---------- Sources and links ---------- */

function QuoteView({ q }: { q: Quote }) {
  const parts = q.line ? splitTranscriptLine(q.line) : null;
  const input = describeInput(q.citation.path);
  const where = `${input.kind}${input.date ? `, ${input.date}` : ""}`;
  return (
    <figure className="border-l-2 border-teal/40 pl-4">
      {parts ? (
        <blockquote className="text-sm leading-relaxed text-gray-700">
          &ldquo;{parts.text}&rdquo;
        </blockquote>
      ) : q.citation.time ? (
        <p className="text-sm text-orange">
          The line at {q.citation.time} could not be found in this input.
        </p>
      ) : (
        <p className="text-sm text-gray-600">{input.name}, cited as a whole.</p>
      )}
      <figcaption className="mt-1 text-xs text-gray-400">
        {parts?.speaker && (
          <span className="text-gray-600">{parts.speaker}</span>
        )}
        {parts?.speaker && ", "}
        {where}
        {q.citation.time && ` at ${q.citation.time}`}.{" "}
        <a
          className="text-gray-500 underline decoration-line underline-offset-2 hover:text-teal"
          href={q.url}
          target="_blank"
          rel="noreferrer"
        >
          {input.kind === "Meeting" ? "Transcript" : "Source"}
        </a>
      </figcaption>
    </figure>
  );
}

function LinkChip({ t }: { t: LinkTarget }) {
  if (t.anchor) {
    return (
      <a
        href={`#${t.anchor}`}
        className="rounded-md bg-cyan/15 px-1.5 py-0.5 font-mono text-xs hover:bg-cyan/30"
        title="Also in this update"
      >
        {t.id}
      </a>
    );
  }
  if (t.url) {
    return (
      <a
        href={t.url}
        target="_blank"
        rel="noreferrer"
        className="rounded-md bg-mist px-1.5 py-0.5 font-mono text-xs hover:bg-line"
        title="Agreed version"
      >
        {t.id}
      </a>
    );
  }
  return (
    <span
      className="rounded-md bg-orange/10 px-1.5 py-0.5 font-mono text-xs text-orange"
      title="Not found"
    >
      {t.id}?
    </span>
  );
}

/* ---------- Card ---------- */

export function RecordCard({
  r,
  prNumber,
  headSha,
  readOnly,
  guided = false,
}: {
  r: ReviewRecord;
  prNumber: number;
  headSha: string;
  readOnly: boolean;
  /** In the guided review the answer buttons sit under the card, so the card has no tick or comment of its own. */
  guided?: boolean;
}) {
  const rec = r.head ?? r.base!;
  const isNew = r.action === "new";
  const isRemoved = r.action === "removed";
  const gist = gistSection(rec);
  const changedSections = r.sectionChanges.filter(
    (s) => s.status !== "unchanged" && !SPECIAL.test(s.heading),
  );
  const unchangedSections = r.sectionChanges.filter(
    (s) => s.status === "unchanged" && !SPECIAL.test(s.heading),
  );
  const sourceQuotes = rec.sources.map((c) => r.quotes[c.raw]).filter(Boolean);
  const changeQuotes = r.newHistoryRows
    .flatMap((row) =>
      Object.values(r.quotes).filter((q) =>
        row.source.includes(q.citation.raw),
      ),
    )
    .filter((q, i, all) => all.indexOf(q) === i && !sourceQuotes.includes(q));
  // For a change, the quote that matters is the one behind the change.
  const quotes = !isNew && changeQuotes.length ? changeQuotes : sourceQuotes;
  // Status and date move with every update, and the badge already says "Changed": only show what was decided.
  const fieldChanges = r.fieldChanges.filter(
    (f) => !(f.field === "date" || (f.field === "status" && (f.after === "changed" || f.after === "withdrawn"))),
  );
  const fields = Object.entries(rec.fields).filter(
    ([k]) => !HIDDEN_FIELDS.has(k),
  );
  const warnings = r.warnings.filter((w) => w.rule !== "record-deleted");
  const otherSections =
    isNew || isRemoved
      ? rec.sections.filter((s) => s !== gist && !SPECIAL.test(s.heading))
      : unchangedSections.map((s) => ({
          heading: s.heading,
          body: s.after ?? "",
        }));

  const full = (
    <div className="space-y-6">
      {fields.length > 0 && (
        <dl className="grid grid-cols-[max-content_1fr] gap-x-8 gap-y-1.5 text-sm">
          {fields.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-gray-500">{fieldLabel(k)}</dt>
              <dd>
                <FieldValueView value={v} />
              </dd>
            </div>
          ))}
        </dl>
      )}
      {rec.preamble && <Md text={rec.preamble} />}
      {otherSections.map((s) => (
        <section key={s.heading}>
          <Label>{s.heading}</Label>
          <Md text={s.body} />
        </section>
      ))}
      {!isNew && rec.changeHistory.length > 0 && (
        <section>
          <Label>Change history</Label>
          <HistoryTable rows={rec.changeHistory} highlight={r.newHistoryRows} />
        </section>
      )}
      {!isNew && changeQuotes.length > 0 && sourceQuotes.length > 0 && (
        <section>
          <Label>Where it first came from</Label>
          <div className="space-y-2">
            {sourceQuotes.map((q) => (
              <QuoteView key={q.citation.raw} q={q} />
            ))}
          </div>
        </section>
      )}
      {Object.keys(r.links).length > 0 && (
        <dl
          aria-label="Linked items"
          className="grid grid-cols-[max-content_1fr] gap-x-8 gap-y-1.5 text-sm"
        >
          {Object.entries(r.links).map(([field, targets]) => (
            <div key={field} className="contents">
              <dt className="text-gray-500">{fieldLabel(field)}</dt>
              <dd className="flex flex-wrap gap-1.5">
                {targets.map((t) => (
                  <LinkChip key={t.id} t={t} />
                ))}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );

  const notices = [
    ...(isRemoved
      ? [
          "This item was deleted. Items should be marked withdrawn, not deleted.",
        ]
      : []),
    ...(rec.parseError
      ? [
          "Part of this record could not be read, so some details may be missing.",
        ]
      : []),
    ...warnings.map((w) => w.message),
  ];

  return (
    <article
      id={`rec-${recordKey(r)}`}
      className="scroll-mt-24 rounded-xl border border-line bg-white"
    >
      <div className="px-7 pb-6 pt-6">
        <header className="flex items-start justify-between gap-6">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-gray-400">
              <ActionBadge action={r.action} />
              <span>
                {KIND_LABEL[r.kind]} {r.id}
              </span>
            </div>
            <h3 className="mt-2 text-lg font-semibold leading-snug">
              {r.title ?? "Untitled record"}
            </h3>
          </div>
          {!readOnly && !guided && !isRemoved && (
            <CheckToggle
              recordKey={recordKey(r)}
              label={r.id ?? "this record"}
            />
          )}
        </header>

        {notices.length > 0 && (
          <ul className="mt-3 space-y-1 text-sm text-orange">
            {notices.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        )}

        <div className="mt-5 space-y-7">
          {isNew && gist && <Md text={gist.body} />}

          {r.action === "withdrawn" && (
            <p className="text-sm text-gray-500">
              Being withdrawn. It stays on file, marked as no longer applying.
            </p>
          )}

          {!isNew && !isRemoved && (
            <>
              {r.newHistoryRows.length > 0 && (
                <div>
                  <Label>Why it changed</Label>
                  {r.newHistoryRows.map((row, i) => (
                    <p key={i} className="text-[0.95rem] leading-relaxed">
                      {shortenCitations(row.change)}
                    </p>
                  ))}
                </div>
              )}
              {fieldChanges.length > 0 && (
                <div>
                  <Label>Details that changed</Label>
                  <dl className="space-y-1.5 text-sm">
                    {fieldChanges.map((f) => (
                      <div
                        key={f.field}
                        className="grid grid-cols-[7rem_1fr] gap-4"
                      >
                        <dt className="text-gray-400">{fieldLabel(f.field)}</dt>
                        {fieldText(f.before).length + fieldText(f.after).length > 60 ? (
                          <dd className="space-y-1.5">
                            <div className="flex items-start gap-2 text-gray-500">
                              <OldNewTag kind="old" />
                              <span className="line-through decoration-orange/60">
                                <FieldValueView value={f.before} />
                              </span>
                            </div>
                            <div className="flex items-start gap-2">
                              <OldNewTag kind="new" />
                              <span>
                                <FieldValueView value={f.after} />
                              </span>
                            </div>
                          </dd>
                        ) : (
                          <dd className="flex flex-wrap items-center gap-2">
                            <span className="rounded bg-mist px-2 py-0.5 text-gray-500 line-through decoration-orange/60">
                              <span className="sr-only">Old: </span>
                              <FieldValueView value={f.before} />
                            </span>
                            <span className="text-gray-400" aria-hidden>
                              &rarr;
                            </span>
                            <span className="rounded bg-cyan/15 px-2 py-0.5">
                              <span className="sr-only">New: </span>
                              <FieldValueView value={f.after} />
                            </span>
                          </dd>
                        )}
                      </div>
                    ))}
                  </dl>
                </div>
              )}
              {changedSections.map((s) => (
                <ChangedSection key={s.heading} s={s} />
              ))}
              {fieldChanges.length === 0 &&
                changedSections.length === 0 &&
                r.newHistoryRows.length === 0 && (
                  <p className="text-sm text-gray-500">
                    Only layout or spacing changed. The wording is the same.
                  </p>
                )}
            </>
          )}

          {!isRemoved && rec.openQuestions.length > 0 && (
            <div>
              <h4 className="mb-2 text-xs font-medium uppercase tracking-wider text-orange">
                {rec.openQuestions.length} open{" "}
                {rec.openQuestions.length === 1 ? "question" : "questions"}
              </h4>
              <ul className="space-y-1.5 text-sm">
                {rec.openQuestions.map((q, i) => (
                  <li key={i} className="flex gap-3">
                    <span
                      className="mt-2 h-1 w-1 shrink-0 rounded-full bg-orange/60"
                      aria-hidden
                    />
                    <span>{q}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {quotes.length > 0 && (
            <div className="space-y-3">
              {quotes.map((q) => (
                <QuoteView key={q.citation.raw} q={q} />
              ))}
            </div>
          )}
          {quotes.length === 0 && !isRemoved && (
            <p className="text-xs text-gray-400">No source cited.</p>
          )}
        </div>
      </div>

      <CardFooter
        full={full}
        comment={
          !readOnly && !guided && !isRemoved
            ? { prNumber, headSha, path: r.path, recordId: r.id }
            : null
        }
      />
    </article>
  );
}
