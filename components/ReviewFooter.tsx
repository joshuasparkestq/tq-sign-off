"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { approveAndMerge, mergeOnly, requestChanges, type ActionResult } from "@/app/update/[number]/actions";
import { Tick, useProgress } from "./review/Progress";

type Dialog = "merge" | "changes" | "merged" | "sent" | null;

export function Modal({ onClose, children, label }: { onClose: () => void; children: React.ReactNode; label: string }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-navy/40 p-6" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-white p-7 shadow-xl"
      >
        {children}
      </div>
    </div>
  );
}

export function ReviewFooter({
  prNumber,
  headSha,
  canMerge,
  viewerIsAuthor,
  mergeNote,
  recordCount,
  open,
}: {
  prNumber: number;
  headSha: string;
  canMerge: boolean;
  viewerIsAuthor: boolean;
  mergeNote: string | null;
  recordCount: number;
  /** False once merged or closed: the bar goes, but a success message stays on screen. */
  open: boolean;
}) {
  const [dialog, setDialog] = useState<Dialog>(null);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [selfAuthored, setSelfAuthored] = useState(viewerIsAuthor);
  const [pending, start] = useTransition();
  const router = useRouter();
  const { checked, total } = useProgress();
  const done = checked.size;
  const allDone = total > 0 && done >= total;
  const records = `${recordCount} ${recordCount === 1 ? "item" : "items"}`;

  const run = (fn: () => Promise<ActionResult>, success: Dialog) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (r.ok) {
        setDialog(success);
        router.refresh();
        return;
      }
      if (r.code === "self-approval") setSelfAuthored(true);
      setError(r.message);
      if (r.code === "head-moved" || r.code === "approved-not-merged") router.refresh();
    });

  const close = () => {
    if (!pending) {
      setDialog(null);
      setError(null);
    }
  };

  return (
    <>
      {open && (
      <div className="sticky bottom-0 z-20 border-t border-line bg-white shadow-[0_-4px_16px_rgba(4,19,36,0.04)]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-6 px-6 py-4">
          <div className="text-sm">
            {mergeNote ? (
              <span className="text-orange">{mergeNote}</span>
            ) : allDone ? (
              <span className="flex items-center gap-2 font-medium text-teal">
                <span className="grid h-5 w-5 place-items-center rounded-full bg-teal text-white">
                  <Tick className="h-3 w-3" />
                </span>
                All {total} checked. Ready when you are.
              </span>
            ) : (
              <span className="text-gray-600">
                {done} of {total} checked. Tick each item as you go, or approve when you are happy.
              </span>
            )}
          </div>
          <div className="flex shrink-0 gap-3">
            <button
              onClick={() => setDialog("changes")}
              className="rounded-lg px-4 py-2.5 text-sm font-medium text-navy ring-1 ring-navy/20 hover:bg-mist"
            >
              Ask for changes
            </button>
            <button
              disabled={!canMerge}
              onClick={() => setDialog("merge")}
              className="rounded-lg bg-orange px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Approve
            </button>
          </div>
        </div>
      </div>
      )}

      {dialog === "merge" && (
        <Modal onClose={close} label="Approve">
          <h2 className="text-lg font-semibold">{selfAuthored ? "Merge" : "Approve and merge"}?</h2>
          <p className="mt-2 text-sm leading-relaxed text-gray-600">
            The {records} in this update become agreed, and everyone works from them. This cannot be undone from this app.
          </p>
          {!allDone && total > 0 && (
            <p className="mt-2 text-sm text-gray-600">
              You have ticked {done} of the {total} you can check.
            </p>
          )}
          {selfAuthored && (
            <p className="mt-2 text-sm text-gray-600">
              You prepared this update yourself. Approving it makes it the agreed version straight away.
            </p>
          )}
          {error && <p className="mt-3 rounded-lg bg-orange/10 px-3 py-2 text-sm text-orange">{error}</p>}
          <div className="mt-6 flex justify-end gap-3">
            <button onClick={close} className="rounded-lg px-4 py-2.5 text-sm text-gray-600 hover:bg-mist">
              Not yet
            </button>
            <button
              autoFocus
              disabled={pending}
              onClick={() => run(() => (selfAuthored ? mergeOnly(prNumber, headSha) : approveAndMerge(prNumber, headSha)), "merged")}
              className="rounded-lg bg-orange px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
            >
              {pending ? "Approving" : "Yes, approve"}
            </button>
          </div>
        </Modal>
      )}

      {dialog === "changes" && (
        <Modal onClose={close} label="Ask for changes">
          <h2 className="text-lg font-semibold">Ask for changes</h2>
          <p className="mt-1 text-sm text-gray-600">The team sees this straight away. Nothing is approved until they fix it.</p>
          <textarea
            autoFocus
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            rows={4}
            className="mt-4 w-full rounded-lg border border-line p-3 text-sm focus:border-teal focus:outline-none focus:ring-2 focus:ring-teal/20"
            placeholder="Which items need another look, and why?"
          />
          {error && <p className="mt-3 rounded-lg bg-orange/10 px-3 py-2 text-sm text-orange">{error}</p>}
          <div className="mt-5 flex justify-end gap-3">
            <button onClick={close} className="rounded-lg px-4 py-2.5 text-sm text-gray-600 hover:bg-mist">
              Cancel
            </button>
            <button
              disabled={pending || !comment.trim()}
              onClick={() => run(() => requestChanges(prNumber, headSha, comment), "sent")}
              className="rounded-lg bg-navy px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
            >
              {pending ? "Sending" : "Send to the team"}
            </button>
          </div>
        </Modal>
      )}

      {(dialog === "merged" || dialog === "sent") && (
        <Modal onClose={close} label="Done">
          <div className="text-center">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-teal text-white">
              <Tick className="h-7 w-7" />
            </div>
            <h2 className="mt-4 text-xl font-semibold">{dialog === "merged" ? "Approved" : "Sent back to the team"}</h2>
            <p className="mt-2 text-sm text-gray-600">
              {dialog === "merged"
                ? `Thank you. The ${records} are now agreed.`
                : "Thank you. The team will fix them and send the update back to you."}
            </p>
            <div className="mt-6 flex justify-center gap-3">
              <Link href="/" className="rounded-lg bg-navy px-5 py-2.5 text-sm font-semibold text-white">
                Back to all updates
              </Link>
              <button onClick={close} className="rounded-lg px-4 py-2.5 text-sm text-gray-600 hover:bg-mist">
                Stay here
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
