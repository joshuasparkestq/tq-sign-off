"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { commentOnRecord } from "@/app/update/[number]/actions";

export function CardFooter({
  full,
  comment,
}: {
  /** The full record, rendered on the server. */
  full: React.ReactNode;
  comment: { prNumber: number; headSha: string; path: string; recordId: string | null } | null;
}) {
  const [panel, setPanel] = useState<"full" | "comment" | null>(null);
  const [posted, setPosted] = useState<string | null>(null);
  const toggle = (p: "full" | "comment") => setPanel((cur) => (cur === p ? null : p));

  return (
    <div className="border-t border-line">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-7 py-3 text-sm">
        <button type="button" onClick={() => toggle("full")} aria-expanded={panel === "full"} className="text-gray-500 hover:text-teal">
          {panel === "full" ? "Hide full item" : "Show full item"}
        </button>
        {comment && (
          <button type="button" onClick={() => toggle("comment")} aria-expanded={panel === "comment"} className="text-gray-500 hover:text-teal">
            Comment
          </button>
        )}
        {posted && <span className="ml-auto text-teal">{posted}</span>}
      </div>
      {panel === "full" && <div className="border-t border-line px-7 py-6">{full}</div>}
      {panel === "comment" && comment && (
        <CommentForm
          {...comment}
          onDone={(msg) => {
            setPosted(msg);
            setPanel(null);
          }}
        />
      )}
    </div>
  );
}

function CommentForm({
  prNumber,
  headSha,
  path,
  recordId,
  onDone,
}: {
  prNumber: number;
  headSha: string;
  path: string;
  recordId: string | null;
  onDone: (message: string) => void;
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  return (
    <div className="border-t border-line px-7 py-5">
      <label className="block text-sm font-medium" htmlFor={`c-${path}`}>
        Your comment on {recordId ?? "this item"}
      </label>
      <p className="text-xs text-gray-500">The team sees it next to this item.</p>
      <textarea
        id={`c-${path}`}
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={3}
        className="mt-2 w-full rounded-lg border border-line p-3 text-sm focus:border-teal focus:outline-none focus:ring-2 focus:ring-teal/20"
        placeholder="For example: the AP team is the Payables team. Please add it."
      />
      <div className="mt-2 flex items-center gap-3">
        <button
          disabled={pending || !text.trim()}
          onClick={() =>
            start(async () => {
              const r = await commentOnRecord(prNumber, headSha, path, recordId, text);
              if (r.ok) onDone("Comment posted");
              else setError(r.message);
              if (r.code === "head-moved") router.refresh();
            })
          }
          className="rounded-lg bg-navy px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
        >
          {pending ? "Posting" : "Post comment"}
        </button>
        {error && <span className="text-sm text-orange">{error}</span>}
      </div>
    </div>
  );
}
