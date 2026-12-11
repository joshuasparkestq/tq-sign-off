import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Loading } from "@/components/Loading";
import { auth } from "@/auth";
import { ConfigError, describeError, devReadOctokit, loadReview, userOctokit, type PrReview } from "@/lib/github";
import { ReviewView } from "@/components/ReviewView";
import { SignIn } from "@/components/SignIn";
import { ErrorPanel } from "@/components/ErrorPanel";
import { DevBanner } from "@/components/DevBanner";

export default function PrPage({ params }: PageProps<"/update/[number]">) {
  return (
    <Suspense fallback={<Loading text="Loading the update" />}>
      <PrContent params={params} />
    </Suspense>
  );
}

async function PrContent({ params }: { params: PageProps<"/update/[number]">["params"] }) {
  await connection();
  const { number } = await params;
  const n = Number(number);
  if (!Number.isInteger(n) || n <= 0) notFound();

  const session = await auth();
  const userKit = session ? await userOctokit() : null;
  // A session without a GitHub token cannot act for the person: ask them to sign in again, never read anonymously.
  if (session && !userKit) return <SignIn again />;
  const octokit = userKit ?? devReadOctokit();
  if (!octokit) return <SignIn callbackUrl={`/update/${n}`} />;

  let review: PrReview;
  try {
    review = await loadReview(octokit, n, session?.login ?? null);
  } catch (e) {
    if (e instanceof ConfigError) return <ErrorPanel title="The app is not set up" message={e.message} />;
    const d = describeError(e, "read this update");
    if (d.status === 404) return <ErrorPanel title={`Update #${n} was not found`} message={d.message} />;
    return <ErrorPanel title="Could not load this update" message={d.message} />;
  }

  return <ReviewView review={review} readOnly={!userKit} banner={!userKit ? <DevBanner /> : undefined} />;
}
