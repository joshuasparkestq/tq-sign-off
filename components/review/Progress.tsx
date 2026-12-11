"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";

export type Verdict = "ok" | "flagged";

interface Progress {
  verdicts: Readonly<Record<string, Verdict>>;
  notes: Readonly<Record<string, string>>;
  setVerdict: (key: string, verdict: Verdict | null, note?: string) => void;
  /** Records with an answer, either way. */
  checked: ReadonlySet<string>;
  toggle: (key: string) => void;
  total: number;
  enabled: boolean;
}

const Ctx = createContext<Progress>({
  verdicts: {},
  notes: {},
  setVerdict: () => {},
  checked: new Set(),
  toggle: () => {},
  total: 0,
  enabled: false,
});

export const useProgress = () => useContext(Ctx);

interface Saved {
  verdicts: Record<string, Verdict>;
  notes: Record<string, string>;
}

/**
 * The reviewer's own answers, record by record. Kept in this browser only, per pull request version,
 * so a new push to the pull request starts a fresh review.
 */
export function ProgressProvider({
  storageKey,
  total,
  enabled,
  children,
}: {
  storageKey: string;
  total: number;
  enabled: boolean;
  children: React.ReactNode;
}) {
  const [state, setState] = useState<Saved>({ verdicts: {}, notes: {} });

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null");
      if (saved && typeof saved === "object" && !Array.isArray(saved) && saved.verdicts) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- browser storage is only readable after hydration
        setState({ verdicts: saved.verdicts ?? {}, notes: saved.notes ?? {} });
      }
    } catch {
      /* ignore unreadable storage */
    }
  }, [storageKey]);

  const setVerdict = useCallback(
    (key: string, verdict: Verdict | null, note?: string) =>
      setState((prev) => {
        const verdicts = { ...prev.verdicts };
        const notes = { ...prev.notes };
        if (verdict) verdicts[key] = verdict;
        else delete verdicts[key];
        if (verdict === "flagged" && note) notes[key] = note;
        else delete notes[key];
        const next = { verdicts, notes };
        try {
          localStorage.setItem(storageKey, JSON.stringify(next));
        } catch {
          /* storage full or blocked: keep it in memory */
        }
        return next;
      }),
    [storageKey],
  );

  const toggle = useCallback(
    (key: string) => setVerdict(key, state.verdicts[key] ? null : "ok"),
    [setVerdict, state.verdicts],
  );

  const checked = new Set(Object.keys(state.verdicts));

  return (
    <Ctx.Provider value={{ verdicts: state.verdicts, notes: state.notes, setVerdict, checked, toggle, total, enabled }}>
      {children}
    </Ctx.Provider>
  );
}

export function Tick({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden>
      <path d="M3.5 8.5l3 3 6-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Flag({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden>
      <path d="M8 3.5v5.5M8 12v.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function CheckToggle({ recordKey, label }: { recordKey: string; label: string }) {
  const { verdicts, toggle, enabled } = useProgress();
  if (!enabled) return null;
  const v = verdicts[recordKey];
  const on = v === "ok";
  if (v === "flagged") {
    return (
      <span className="inline-flex shrink-0 items-center gap-2 rounded-full bg-orange/10 px-3 py-1 text-sm font-medium text-orange">
        <span className="grid h-4 w-4 place-items-center rounded-full bg-orange text-white">
          <Flag className="h-3 w-3" />
        </span>
        Flagged
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={() => toggle(recordKey)}
      aria-pressed={on}
      aria-label={on ? `${label} checked. Click to undo.` : `Mark ${label} as checked`}
      className={`inline-flex shrink-0 items-center gap-2 rounded-full px-3 py-1 text-sm transition ${
        on ? "bg-teal/10 font-medium text-teal" : "text-gray-400 hover:text-teal"
      }`}
    >
      <span className={`grid h-4 w-4 place-items-center rounded-full ${on ? "bg-teal text-white" : "ring-1 ring-current"}`}>
        {on && <Tick className="h-3 w-3" />}
      </span>
      {on ? "Checked" : "Looks right"}
    </button>
  );
}

export interface NavItem {
  key: string;
  id: string | null;
  title: string;
  action: "new" | "changed" | "withdrawn" | "removed";
  openQuestions: number;
  warnings: number;
}

export function RecordNav({ groups }: { groups: { label: string; items: NavItem[] }[] }) {
  const { verdicts, total, enabled } = useProgress();
  const done = groups.flatMap((g) => g.items).filter((i) => verdicts[i.key]).length;
  return (
    <nav aria-label="Items in this update" className="text-sm">
      {enabled && total > 0 && (
        <div className="mb-5">
          <div className="flex items-baseline justify-between">
            <span className="font-medium">{done === total ? "All items checked" : "Your review"}</span>
            <span className="text-gray-500">
              {done} of {total}
            </span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-mist">
            <div className="h-full rounded-full bg-teal transition-all" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
          </div>
        </div>
      )}
      {groups.map((g) => (
        <div key={g.label} className="mb-4">
          <div className="mb-1 px-2 text-xs text-gray-400">{g.label}</div>
          <ul className="space-y-0.5">
            {g.items.map((i) => {
              const v = verdicts[i.key];
              return (
                <li key={i.key}>
                  <a href={`#rec-${i.key}`} className="group flex items-start gap-2.5 rounded-md px-2 py-1.5 hover:bg-mist">
                    <span
                      className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full ${
                        v === "ok" ? "bg-teal text-white" : v === "flagged" ? "bg-orange text-white" : "ring-1 ring-gray-300"
                      }`}
                    >
                      {v === "ok" && <Tick className="h-3 w-3" />}
                      {v === "flagged" && <Flag className="h-3 w-3" />}
                    </span>
                    <span className={`min-w-0 truncate ${v ? "text-gray-400" : "text-gray-700"}`}>{i.title}</span>
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
