import { connection } from "next/server";
import Link from "next/link";
import { Suspense } from "react";
import { Loading } from "@/components/Loading";
import { auth } from "@/auth";
import { ConfigError, describeError, devReadOctokit, listPulls, userOctokit, type PrListItem } from "@/lib/github";
import { age } from "@/lib/age";
import { MergeBadge } from "@/components/badges";
import { cleanTitle, describeInput, prKind } from "@/lib/records/present";
import { SignIn } from "@/components/SignIn";
import { ErrorPanel } from "@/components/ErrorPanel";
import { DevBanner } from "@/components/DevBanner";

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <Suspense fallback={<Loading text="Loading updates" />}>
      <HomeContent searchParams={searchParams} />
    </Suspense>
  );
}

async function HomeContent({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  await connection();
  const { show } = await searchParams;
  const showClosed = show === "closed";
  const session = await auth();
  const userKit = session ? await userOctokit() : null;
  // A session without a GitHub token cannot act for the person: ask them to sign in again, never read anonymously.
  if (session && !userKit) return <SignIn again />;
  const octokit = userKit ?? devReadOctokit();
  if (!octokit) return <SignIn />;

  let open: PrListItem[];
  let closed: PrListItem[] = [];
  try {
    [open, closed] = await Promise.all([listPulls(octokit, "open"), showClosed ? listPulls(octokit, "closed") : Promise.resolve([])]);
  } catch (e) {
    if (e instanceof ConfigError) return <ErrorPanel title="The app is not set up" message={e.message} />;
    return <ErrorPanel title="Could not load updates" message={describeError(e, "read this project").message} />;
  }

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-12">
      {!userKit && <DevBanner />}
      <h1 className="text-3xl font-semibold tracking-tight">
        {open.length ? `${open.length} waiting for your sign-off` : "All caught up"}
      </h1>
      <p className="mt-2 text-gray-600">
        {open.length
          ? "After each meeting, the team writes up what was agreed. You check it and approve it, or send it back."
          : "Nothing is waiting for you. When the team writes up a meeting, it will show here."}
      </p>

      <ul className="mt-8 space-y-4">
        {open.map((pr) => (
          <PrCard key={pr.number} pr={pr} />
        ))}
      </ul>

      <div className="mt-14 border-t border-line pt-6">
        <Link href={showClosed ? "/" : "/?show=closed"} className="text-sm font-medium text-teal hover:underline">
          {showClosed ? "Hide past updates" : "Show past updates"}
        </Link>
        {showClosed && (
          <ul className="mt-4 divide-y divide-line">
            {closed.length === 0 && <li className="py-3 text-sm text-gray-500">None.</li>}
            {closed.map((pr) => (
              <li key={pr.number}>
                <Link href={`/update/${pr.number}`} className="flex items-center justify-between gap-4 py-3 text-sm hover:text-teal">
                  <span className="min-w-0 truncate">
                    {cleanTitle(pr.title)}
                    <span className="ml-2 text-gray-400">#{pr.number}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-4 text-gray-500">
                    <span>{pr.recordCount ? `${pr.recordCount} ${pr.recordCount === 1 ? "item" : "items"}` : "No items"}</span>
                    <span className="w-24 text-right">{pr.closedAt ? age(pr.closedAt) : ""}</span>
                    <MergeBadge status={pr.merge} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}

function PrCard({ pr }: { pr: PrListItem }) {
  const kind = prKind(pr.title);
  const input = pr.inputs[0] ? describeInput(pr.inputs[0]) : null;
  const parts = [
    pr.newCount ? `${pr.newCount} new` : null,
    pr.changedCount ? `${pr.changedCount} changed` : null,
  ].filter(Boolean);
  return (
    <li>
      <Link
        href={`/update/${pr.number}`}
        className="group flex items-center justify-between gap-6 rounded-2xl border border-line bg-white p-6 transition hover:border-teal/40 hover:shadow-[0_4px_16px_rgba(4,19,36,0.06)]"
      >
        <div className="min-w-0">
          {kind && <div className="text-sm font-medium text-teal">{kind}</div>}
          <h2 className="mt-0.5 text-xl font-semibold">{cleanTitle(pr.title)}</h2>
          <p className="mt-1.5 text-sm text-gray-500">
            {input && (
              <>
                {input.kind}
                {input.date ? ` on ${input.date}` : ""}.{" "}
              </>
            )}
            Opened by {pr.author} {age(pr.createdAt)}.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <span className="rounded-full bg-mist px-3 py-1">
              {pr.recordCount} {pr.recordCount === 1 ? "item" : "items"}
              {parts.length ? `: ${parts.join(", ")}` : ""}
            </span>
            {pr.merge !== "can-merge" && <MergeBadge status={pr.merge} />}
          </div>
        </div>
        <span className="shrink-0 rounded-lg bg-orange px-5 py-2.5 text-sm font-semibold text-white group-hover:brightness-105">
          Start
        </span>
      </Link>
    </li>
  );
}
