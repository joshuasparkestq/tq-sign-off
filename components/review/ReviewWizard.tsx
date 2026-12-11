"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { approveAndMerge, commentOnRecord, mergeOnly, requestChanges, type ActionResult } from "@/app/update/[number]/actions";
import { Modal } from "../ReviewFooter";
import { Flag, Tick, useProgress, type Verdict } from "./Progress";

export interface WizardStep {
  key: string;
  id: string | null;
  title: string;
  path: string;
  /** One line that says what this kind of record is, for someone new to the method. */
  help: string;
  /** False for a deleted file: it cannot be commented on. */
  canComment: boolean;
  node: React.ReactNode;
}

export interface WizardIntro {
  kind: string | null;
  title: string;
  /** For example "the meeting on 11 Dec 2026". */
  from: { text: string; url: string } | null;
  recordCount: number;
  counts: string;
  openQuestions: number;
  checks: string[];
}

interface Props {
  intro: WizardIntro;
  steps: WizardStep[];
  prNumber: number;
  headSha: string;
  canMerge: boolean;
  mergeNote: string | null;
  viewerIsAuthor: boolean;
  /** The whole review on one page, for people who know the method. */
  allOnOnePage: React.ReactNode;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function ReviewWizard(props: Props) {
  const { steps } = props;
  const [step, setStep] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const finish = steps.length + 1;

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [step, showAll]);

  if (showAll) {
    return (
      <div className="flex flex-1 flex-col">
        <div className="mx-auto w-full max-w-6xl px-6 pt-6">
          <button onClick={() => setShowAll(false)} className="text-sm text-gray-500 hover:text-teal">
            &larr; Back to the guided review
          </button>
        </div>
        {props.allOnOnePage}
      </div>
    );
  }

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 pb-24 pt-10">
      {step === 0 && <Intro {...props} onStart={() => setStep(1)} onShowAll={() => setShowAll(true)} />}
      {step > 0 && step < finish && (
        <RecordStep
          {...props}
          index={step - 1}
          onBack={() => setStep(step - 1)}
          onNext={() => setStep(step + 1)}
          onJump={(i) => setStep(i + 1)}
        />
      )}
      {step === finish && <Finish {...props} onJump={(i) => setStep(i + 1)} />}
    </main>
  );
}

/* ---------- Start ---------- */

function Intro({ intro, steps, onStart, onShowAll }: Props & { onStart: () => void; onShowAll: () => void }) {
  return (
    <div>
      <Link href="/" className="text-sm text-gray-400 hover:text-teal">
        &larr; All updates
      </Link>
      <h1 className="mt-6 text-3xl font-semibold tracking-tight">{intro.title}</h1>
      <p className="mt-4 text-lg leading-relaxed text-gray-700">
        {intro.from ? (
          <>
            The team has written up{" "}
            <a href={intro.from.url} target="_blank" rel="noreferrer" className="underline decoration-line underline-offset-4 hover:text-teal">
              {intro.from.text}
            </a>{" "}
            as {plural(intro.recordCount, "item")}.
          </>
        ) : (
          <>The team has prepared {plural(intro.recordCount, "item")} for you.</>
        )}{" "}
        Your job is to read each one and say whether it matches what was agreed.
      </p>

      <ol className="mt-8 space-y-4 text-[0.95rem]">
        <li className="flex gap-4">
          <StepNumber n={1} />
          <span>
            Read each item. There {steps.length === 1 ? "is" : "are"} {plural(steps.length, "item")}: {intro.counts}.
          </span>
        </li>
        <li className="flex gap-4">
          <StepNumber n={2} />
          <span>Answer one question for each: does it match what was agreed? If not, say what is wrong.</span>
        </li>
        <li className="flex gap-4">
          <StepNumber n={3} />
          <span>At the end, approve them, or send them back to be fixed.</span>
        </li>
      </ol>

      {(intro.openQuestions > 0 || intro.checks.length > 0) && (
        <div className="mt-8 space-y-2 text-sm text-gray-600">
          {intro.openQuestions > 0 && (
            <p>
              <span className="font-medium text-orange">{plural(intro.openQuestions, "open question")}.</span> These are
              things nobody has decided yet. You do not need to answer them. Just check they are the right questions.
            </p>
          )}
          {intro.checks.length > 0 && (
            <p>
              <span className="font-medium text-orange">{plural(intro.checks.length, "thing")} worth a look.</span> The
              app spotted possible slips. They are shown on the items concerned.
            </p>
          )}
        </div>
      )}

      <div className="mt-10 flex items-center gap-6">
        <button onClick={onStart} className="rounded-lg bg-orange px-6 py-3 font-semibold text-white shadow-sm hover:brightness-105">
          Start review
        </button>
      </div>
      <button onClick={onShowAll} className="mt-12 text-sm text-gray-400 underline decoration-line underline-offset-4 hover:text-teal">
        Know the method? See everything on one page
      </button>
    </div>
  );
}

function StepNumber({ n }: { n: number }) {
  return (
    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-mist text-sm font-semibold text-navy">{n}</span>
  );
}

/* ---------- One record ---------- */

function ProgressDots({ steps, index, onJump }: { steps: WizardStep[]; index: number; onJump: (i: number) => void }) {
  const { verdicts } = useProgress();
  return (
    <div className="flex gap-1.5" aria-label="Progress">
      {steps.map((s, i) => {
        const v: Verdict | undefined = verdicts[s.key];
        const cls = v === "ok" ? "bg-teal" : v === "flagged" ? "bg-orange" : i === index ? "bg-navy" : "bg-line";
        return (
          <button
            key={s.key}
            onClick={() => onJump(i)}
            aria-label={`Item ${i + 1}: ${s.title}`}
            aria-current={i === index ? "step" : undefined}
            className={`h-1.5 flex-1 rounded-full transition ${cls} ${i === index ? "" : "hover:opacity-70"}`}
          />
        );
      })}
    </div>
  );
}

function RecordStep({
  steps,
  index,
  prNumber,
  headSha,
  onBack,
  onNext,
  onJump,
}: Props & { index: number; onBack: () => void; onNext: () => void; onJump: (i: number) => void }) {
  const s = steps[index];
  const { verdicts, notes, setVerdict } = useProgress();
  const verdict = verdicts[s.key];
  const [flagging, setFlagging] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const last = index === steps.length - 1;

  const sendFlag = () =>
    start(async () => {
      setError(null);
      const r = await commentOnRecord(prNumber, headSha, s.path, s.id, text);
      if (!r.ok) {
        setError(r.message);
        if (r.code === "head-moved") router.refresh();
        return;
      }
      setVerdict(s.key, "flagged", text.trim());
      setFlagging(false);
      setText("");
      onNext();
    });

  return (
    <div key={s.key}>
      <div className="flex items-center justify-between text-sm">
        <button onClick={onBack} className="text-gray-400 hover:text-teal">
          &larr; {index === 0 ? "Start" : "Previous"}
        </button>
        <span className="text-gray-500">
          Item {index + 1} of {steps.length}
        </span>
      </div>
      <div className="mt-3">
        <ProgressDots steps={steps} index={index} onJump={onJump} />
      </div>

      <p className="mt-8 text-sm text-gray-500">{s.help}</p>
      <div className="mt-3">{s.node}</div>

      <div className="mt-6 rounded-xl bg-mist p-6">
        {verdict && !flagging ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className={`flex items-center gap-2 font-medium ${verdict === "ok" ? "text-teal" : "text-orange"}`}>
              {verdict === "ok" ? <Tick className="h-4 w-4" /> : <Flag className="h-4 w-4" />}
              {verdict === "ok" ? "You said this looks right." : "You flagged this."}
              {verdict === "flagged" && notes[s.key] && <span className="font-normal text-gray-600">&ldquo;{notes[s.key]}&rdquo;</span>}
            </p>
            <div className="flex gap-3">
              <button onClick={() => setVerdict(s.key, null)} className="text-sm text-gray-500 hover:text-teal">
                Change answer
              </button>
              <button onClick={onNext} className="rounded-lg bg-navy px-5 py-2.5 text-sm font-semibold text-white">
                {last ? "Finish" : "Next item"}
              </button>
            </div>
          </div>
        ) : flagging ? (
          <div>
            <label htmlFor="flag" className="font-semibold">
              What is wrong?
            </label>
            <p className="text-sm text-gray-500">The team sees this as a comment on {s.id ?? "this item"}.</p>
            <textarea
              id="flag"
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={3}
              className="mt-3 w-full rounded-lg border border-line bg-white p-3 text-sm focus:border-teal focus:outline-none focus:ring-2 focus:ring-teal/20"
              placeholder="For example: we agreed three enquiry types, not four."
            />
            {error && <p className="mt-2 text-sm text-orange">{error}</p>}
            <div className="mt-3 flex gap-3">
              <button
                disabled={pending || !text.trim()}
                onClick={sendFlag}
                className="rounded-lg bg-navy px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
              >
                {pending ? "Sending" : "Send and continue"}
              </button>
              <button onClick={() => setFlagging(false)} className="px-3 text-sm text-gray-500 hover:text-teal">
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div>
            <p className="text-lg font-semibold">Does this match what was agreed?</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button
                onClick={() => {
                  setVerdict(s.key, "ok");
                  onNext();
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-teal px-5 py-3 font-semibold text-white hover:brightness-105"
              >
                <Tick className="h-4 w-4" /> Yes, looks right
              </button>
              {s.canComment && (
                <button
                  onClick={() => setFlagging(true)}
                  className="rounded-lg bg-white px-5 py-3 font-semibold text-navy ring-1 ring-navy/20 hover:bg-white/60"
                >
                  No, something is wrong
                </button>
              )}
              <button onClick={onNext} className="px-3 text-sm text-gray-500 hover:text-teal">
                Not sure, skip for now
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- Finish ---------- */

function Finish({
  steps,
  prNumber,
  headSha,
  canMerge,
  mergeNote,
  viewerIsAuthor,
  onJump,
}: Props & { onJump: (i: number) => void }) {
  const { verdicts, notes } = useProgress();
  const flagged = steps.filter((s) => verdicts[s.key] === "flagged");
  const unanswered = steps.filter((s) => !verdicts[s.key]);
  const [dialog, setDialog] = useState<"approve" | "send" | "approved" | "sent" | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [selfAuthored, setSelfAuthored] = useState(viewerIsAuthor);
  const [pending, start] = useTransition();
  const router = useRouter();

  const run = (fn: () => Promise<ActionResult>, done: "approved" | "sent") =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (r.ok) {
        // No refresh here: the page would switch to its merged state and close this message.
        setDialog(done);
        return;
      }
      if (r.code === "self-approval") setSelfAuthored(true);
      setError(r.message);
      if (r.code === "head-moved" || r.code === "approved-not-merged") router.refresh();
    });

  const openSend = () => {
    setMessage(
      flagged.length
        ? `Please look at my comments on ${flagged.map((s) => s.id ?? s.title).join(", ")}.`
        : "",
    );
    setError(null);
    setDialog("send");
  };
  const close = () => !pending && (setDialog(null), setError(null));

  const heading =
    unanswered.length > 0
      ? `${plural(unanswered.length, "item")} still to check`
      : flagged.length > 0
        ? `You flagged ${plural(flagged.length, "item")}`
        : "Everything looks right";

  return (
    <div>
      <h1 className="text-3xl font-semibold tracking-tight">{heading}</h1>

      <ul className="mt-8 divide-y divide-line border-y border-line">
        {steps.map((s, i) => {
          const v = verdicts[s.key];
          return (
            <li key={s.key} className="flex items-start gap-3 py-3 text-sm">
              <span
                className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full ${
                  v === "ok" ? "bg-teal text-white" : v === "flagged" ? "bg-orange text-white" : "ring-1 ring-gray-300"
                }`}
              >
                {v === "ok" && <Tick className="h-3 w-3" />}
                {v === "flagged" && <Flag className="h-3 w-3" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="text-gray-800">{s.title}</span>
                {v === "flagged" && notes[s.key] && <span className="block text-gray-500">&ldquo;{notes[s.key]}&rdquo;</span>}
              </span>
              {!v && (
                <button onClick={() => onJump(i)} className="shrink-0 text-teal hover:underline">
                  Check it
                </button>
              )}
            </li>
          );
        })}
      </ul>

      <div className="mt-10">
        {flagged.length > 0 ? (
          <>
            <p className="text-gray-700">
              Send the update back so the team can fix what you flagged. They will come back to you for another look.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-4">
              <button onClick={openSend} className="rounded-lg bg-orange px-6 py-3 font-semibold text-white hover:brightness-105">
                Send back for changes
              </button>
              <button
                disabled={!canMerge}
                onClick={() => setDialog("approve")}
                className="text-sm text-gray-500 hover:text-teal disabled:opacity-40"
              >
                Approve anyway
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="text-gray-700">
              Approving makes these items the agreed version. The team builds from them.
              {unanswered.length > 0 && " You can approve now, or check the rest first."}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-4">
              <button
                disabled={!canMerge}
                onClick={() => setDialog("approve")}
                className="rounded-lg bg-orange px-6 py-3 font-semibold text-white hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Approve
              </button>
              <button onClick={openSend} className="text-sm text-gray-500 hover:text-teal">
                Send back for changes instead
              </button>
            </div>
          </>
        )}
        {mergeNote && <p className="mt-4 text-sm text-orange">{mergeNote}</p>}
        {selfAuthored && canMerge && (
          <p className="mt-4 text-sm text-gray-500">
            You prepared this update yourself. Approving it makes it the agreed version straight away.
          </p>
        )}
      </div>

      {dialog === "approve" && (
        <Modal onClose={close} label="Approve">
          <h2 className="text-lg font-semibold">Approve this update?</h2>
          <p className="mt-2 text-sm leading-relaxed text-gray-600">
            They become the agreed version and the team builds from them. This cannot be undone from this app.
          </p>
          {error && <p className="mt-3 rounded-lg bg-orange/10 px-3 py-2 text-sm text-orange">{error}</p>}
          <div className="mt-6 flex justify-end gap-3">
            <button onClick={close} className="rounded-lg px-4 py-2.5 text-sm text-gray-600 hover:bg-mist">
              Not yet
            </button>
            <button
              autoFocus
              disabled={pending}
              onClick={() => run(() => (selfAuthored ? mergeOnly(prNumber, headSha) : approveAndMerge(prNumber, headSha)), "approved")}
              className="rounded-lg bg-orange px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
            >
              {pending ? "Approving" : "Yes, approve"}
            </button>
          </div>
        </Modal>
      )}

      {dialog === "send" && (
        <Modal onClose={close} label="Send back for changes">
          <h2 className="text-lg font-semibold">Send back for changes</h2>
          <p className="mt-1 text-sm text-gray-600">A short note for the team. Nothing is approved until the team fixes it.</p>
          <textarea
            autoFocus
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={4}
            className="mt-4 w-full rounded-lg border border-line p-3 text-sm focus:border-teal focus:outline-none focus:ring-2 focus:ring-teal/20"
            placeholder="What needs another look?"
          />
          {error && <p className="mt-3 rounded-lg bg-orange/10 px-3 py-2 text-sm text-orange">{error}</p>}
          <div className="mt-5 flex justify-end gap-3">
            <button onClick={close} className="rounded-lg px-4 py-2.5 text-sm text-gray-600 hover:bg-mist">
              Cancel
            </button>
            <button
              disabled={pending || !message.trim()}
              onClick={() => run(() => requestChanges(prNumber, headSha, message), "sent")}
              className="rounded-lg bg-navy px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
            >
              {pending ? "Sending" : "Send"}
            </button>
          </div>
        </Modal>
      )}

      {(dialog === "approved" || dialog === "sent") && (
        <Modal onClose={close} label="Done">
          <div className="text-center">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-teal text-white">
              <Tick className="h-7 w-7" />
            </div>
            <h2 className="mt-4 text-xl font-semibold">{dialog === "approved" ? "Approved" : "Sent back"}</h2>
            <p className="mt-2 text-sm text-gray-600">
              {dialog === "approved"
                ? "Thank you. These items are now the agreed version."
                : "Thank you. The team will fix them and send the update back to you."}
            </p>
            <Link href="/" className="mt-6 inline-block rounded-lg bg-navy px-5 py-2.5 text-sm font-semibold text-white">
              Back to all updates
            </Link>
          </div>
        </Modal>
      )}
    </div>
  );
}
