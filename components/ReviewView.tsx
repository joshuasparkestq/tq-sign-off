import Link from "next/link";
import type { PrReview } from "@/lib/github";
import { GROUP_LABEL } from "@/lib/records/diff";
import { cleanTitle, describeInput, prKind } from "@/lib/records/present";
import { age } from "@/lib/age";
import { MERGE_EXPLAIN } from "./badges";
import { RecordCard, recordKey } from "./RecordCard";
import { ReviewFooter } from "./ReviewFooter";
import { ProgressProvider, RecordNav, Tick, type NavItem } from "./review/Progress";
import { ReviewWizard, type WizardStep } from "./review/ReviewWizard";

const STATUS_WORD: Record<string, string> = {
  added: "Added",
  modified: "Changed",
  removed: "Deleted",
  renamed: "Renamed",
  copied: "Copied",
  changed: "Changed",
};

export function ReviewView({ review, readOnly, banner }: { review: PrReview; readOnly: boolean; banner?: React.ReactNode }) {
  const { summary } = review;
  const open = review.merge !== "merged" && review.merge !== "closed";
  const canAct = !readOnly && open;

  const groups: { label: string; records: PrReview["records"] }[] = [];
  for (const r of review.records) {
    const label = GROUP_LABEL[r.kind];
    const last = groups[groups.length - 1];
    if (last?.label === label) last.records.push(r);
    else groups.push({ label, records: [r] });
  }
  const navGroups = groups.map((g) => ({
    label: g.label,
    items: g.records.map(
      (r): NavItem => ({
        key: recordKey(r),
        id: r.id,
        title: r.title ?? r.id ?? r.path,
        action: r.action,
        openQuestions: (r.head ?? r.base)?.openQuestions.length ?? 0,
        warnings: r.warnings.length,
      }),
    ),
  }));
  const checkable = review.records.filter((r) => r.action !== "removed").length;
  const openQuestions = review.records.reduce((n, r) => n + (r.head?.openQuestions.length ?? 0), 0);
  const kind = prKind(review.title);
  const input = review.inputsAdded[0] ?? review.citedInput;
  const inputDesc = input ? describeInput(input.path) : null;

  const provider = (children: React.ReactNode) => (
    <ProgressProvider storageKey={`po-review:${review.number}:${review.headSha}`} total={checkable} enabled={canAct}>
      {children}
    </ProgressProvider>
  );

  const allView = (
    <>
      <div className="mx-auto grid w-full max-w-6xl flex-1 gap-10 px-6 pb-20 pt-8 lg:grid-cols-[15rem_1fr]">
        <aside className="hidden lg:block">
          <div className="sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto pb-6">
            <Link href="/" className="mb-6 inline-block text-sm text-gray-500 hover:text-teal">
              &larr; All updates
            </Link>
            <RecordNav groups={navGroups} />
          </div>
        </aside>

        <main className="min-w-0">
          {banner}
          <Link href="/" className="mb-4 inline-block text-sm text-gray-500 hover:text-teal lg:hidden">
            &larr; All updates
          </Link>

          {/* What this is */}
          <section>
            {kind && <div className="text-xs font-medium uppercase tracking-wider text-gray-400">{kind}</div>}
            <h1 className="mt-1 text-3xl font-semibold leading-tight tracking-tight">{cleanTitle(review.title)}</h1>
            <p className="mt-2 text-sm text-gray-400">
              Prepared by {review.author} {age(review.createdAt)}.
            </p>

            {review.merge === "merged" && (
              <p className="mt-5 flex items-center gap-2 text-sm font-medium text-teal">
                <Tick className="h-4 w-4" /> Approved{review.closedAt ? ` ${age(review.closedAt)}` : ""}. These items are agreed.
              </p>
            )}
            {review.merge === "closed" && (
              <p className="mt-5 text-sm text-gray-500">Closed without merging. Nothing here was agreed.</p>
            )}

            <div className="mt-6 space-y-1.5 text-[0.95rem]">
              {inputDesc && input && (
                <p>
                  <span className="text-gray-500">From </span>
                  {inputDesc.kind === "Meeting" ? "the meeting" : inputDesc.kind === "Note" ? "the note" : "the input"}
                  {inputDesc.date ? ` on ${inputDesc.date}` : ""}: {inputDesc.name}.{" "}
                  <a className="text-sm text-gray-500 underline decoration-line underline-offset-2 hover:text-teal" href={input.url} target="_blank" rel="noreferrer">
                    {inputDesc.kind === "Meeting" ? "Transcript" : "Source"}
                  </a>
                </p>
              )}
              <p>
                {[
                  summary.new ? `${summary.new} new` : null,
                  summary.changed ? `${summary.changed} changed` : null,
                  summary.withdrawn ? `${summary.withdrawn} withdrawn` : null,
                  summary.removed ? `${summary.removed} deleted` : null,
                ]
                  .filter(Boolean)
                  .join(", ") || "No items"}
                {openQuestions > 0 && (
                  <span className="text-orange">
                    {" "}
                    &middot; {openQuestions} open {openQuestions === 1 ? "question" : "questions"}
                  </span>
                )}
              </p>
              <p className="sr-only">
                {summary.changed} changed, {summary.new} new, {summary.withdrawn} withdrawn
              </p>
            </div>

            {review.checks.length === 0 ? (
              <p className="mt-3 flex items-center gap-2 text-sm text-teal">
                <Tick className="h-3.5 w-3.5" /> All checks passed
              </p>
            ) : (
              <div className="mt-5 border-l-2 border-orange pl-4">
                <h2 className="text-sm font-medium text-orange">
                  {review.checks.length} {review.checks.length === 1 ? "thing" : "things"} worth a look
                </h2>
                <ul className="mt-1.5 space-y-1 text-sm text-gray-700">
                  {review.checks.map((w, i) => (
                    <li key={i}>
                      <a href={`#rec-${w.recordId ?? w.path}`} className="hover:underline">
                        {w.message}
                      </a>
                    </li>
                  ))}
                </ul>
                <p className="mt-1.5 text-xs text-gray-400">Pointers, not blockers.</p>
              </div>
            )}

            {open && review.merge !== "can-merge" && (
              <p className="mt-3 text-sm text-gray-500">{MERGE_EXPLAIN[review.merge]}</p>
            )}
          </section>

          {review.records.length === 0 && <p className="mt-12 text-gray-600">This update has no items to check.</p>}

          {groups.map((g) => (
            <section key={g.label} className="mt-14">
              <h2 className="mb-4 text-xs font-medium uppercase tracking-wider text-gray-400">{g.label}</h2>
              <div className="space-y-6">
                {g.records.map((r) => (
                  <RecordCard key={r.path} r={r} prNumber={review.number} headSha={review.headSha} readOnly={!canAct} />
                ))}
              </div>
            </section>
          ))}

          {review.otherFiles.length > 0 && (
            <details className="mt-14">
              <summary className="cursor-pointer text-sm text-gray-400 hover:text-gray-600">
                Other files ({review.otherFiles.length}). Technical, not records. No need to review.
              </summary>
              <table className="w-full border-collapse text-sm">
                <tbody>
                  {review.otherFiles.map((f) => (
                    <tr key={f.path} className="border-t border-line">
                      <td className="px-5 py-2">
                        <a className="link" href={f.url} target="_blank" rel="noreferrer">
                          {f.path}
                        </a>
                      </td>
                      <td className="px-5 py-2 text-gray-600">{STATUS_WORD[f.status] ?? f.status}</td>
                      <td className="px-5 py-2 text-right font-mono text-xs">
                        <span className="text-teal">+{f.additions}</span> <span className="text-orange">&minus;{f.deletions}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          )}
        </main>
      </div>

      {!readOnly && (
        <ReviewFooter
          prNumber={review.number}
          headSha={review.headSha}
          canMerge={review.merge === "can-merge"}
          viewerIsAuthor={review.viewerIsAuthor}
          mergeNote={review.merge === "can-merge" ? null : MERGE_EXPLAIN[review.merge]}
          recordCount={review.records.length}
          open={open}
        />
      )}
    </>
  );

  if (!canAct) return provider(allView);

  const steps: WizardStep[] = review.records.map((r) => ({
    key: recordKey(r),
    id: r.id,
    title: r.title ?? r.id ?? r.path,
    path: r.path,
    help: stepHelp(r.kind, r.action),
    canComment: r.action !== "removed",
    node: <RecordCard r={r} prNumber={review.number} headSha={review.headSha} readOnly={false} guided />,
  }));
  const counts = [
    summary.new ? `${summary.new} new` : null,
    summary.changed ? `${summary.changed} updated` : null,
    summary.withdrawn ? `${summary.withdrawn} withdrawn` : null,
    summary.removed ? `${summary.removed} deleted` : null,
  ]
    .filter(Boolean)
    .join(", ");
  const fromText = inputDesc
    ? `${inputDesc.kind === "Meeting" ? "the meeting" : inputDesc.kind === "Note" ? "the note" : "the input"}${inputDesc.date ? ` on ${inputDesc.date}` : ""}`
    : null;

  return provider(
    <ReviewWizard
      intro={{
        kind,
        title: cleanTitle(review.title),
        from: fromText && input ? { text: fromText, url: input.url } : null,
        recordCount: review.records.length,
        counts,
        openQuestions,
        checks: review.checks.map((c) => c.message),
      }}
      steps={steps}
      prNumber={review.number}
      headSha={review.headSha}
      canMerge={review.merge === "can-merge"}
      mergeNote={review.merge === "can-merge" ? null : MERGE_EXPLAIN[review.merge]}
      viewerIsAuthor={review.viewerIsAuthor}
      allOnOnePage={allView}
    />,
  );
}

const KIND_HELP: Record<string, string> = {
  decision: "decision: something the client agreed",
  requirement: "requirement: something the new system must do",
  process: "process: the steps people will follow",
  design: "design choice: how the platform will do it",
  epic: "epic: a large piece of work for the build team",
  story: "story: a piece of work for the build team",
  action: "action: a task someone has agreed to do",
  other: "item",
};

function stepHelp(kind: string, action: string): string {
  const what = KIND_HELP[kind] ?? "item";
  switch (action) {
    case "new":
      return `New ${what}.`;
    case "changed":
      return `Updated ${what}. It was agreed before. Check what has changed.`;
    case "withdrawn":
      return `Withdrawn ${what}. It stays on file as no longer applying.`;
    default:
      return `Deleted ${what}. Items should be withdrawn, not deleted.`;
  }
}
