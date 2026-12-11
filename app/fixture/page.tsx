import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { fixtureReview } from "@/lib/fixture";
import { ReviewView } from "@/components/ReviewView";
import { Loading } from "@/components/Loading";

export default function FixturePage() {
  return (
    <Suspense fallback={<Loading text="Loading the fixture" />}>
      <Fixture />
    </Suspense>
  );
}

async function Fixture() {
  // Render per request: the word diff reads the clock, which cannot be prerendered.
  await connection();
  if (process.env.NODE_ENV !== "development") notFound();
  return (
    <ReviewView
      review={fixtureReview()}
      readOnly={false}
      banner={<p className="mb-6 rounded bg-cyan/15 px-4 py-2 text-sm">Test fixture. Not a real update. Each item breaks one check.</p>}
    />
  );
}
