import { signIn } from "@/auth";

export function SignIn({ callbackUrl = "/", again = false }: { callbackUrl?: string; again?: boolean }) {
  return (
    <main className="flex flex-1 items-center justify-center px-6 py-24">
      <div className="w-full max-w-md rounded-2xl border border-line bg-white p-10 shadow-[0_8px_32px_rgba(4,19,36,0.06)]">
        <h1 className="text-2xl font-semibold tracking-tight">{again ? "Please sign in again" : "Review what the team agreed"}</h1>
        <p className="mt-3 leading-relaxed text-gray-600">
          See each proposed decision, requirement and action in plain words, with the meeting quote behind it. Approve it, or ask for changes.
        </p>
        <form
          className="mt-8"
          action={async () => {
            "use server";
            await signIn("github", { redirectTo: callbackUrl });
          }}
        >
          <button className="w-full rounded-lg bg-orange px-4 py-3 font-semibold text-white hover:brightness-105">Sign in</button>
        </form>
        <p className="mt-4 text-center text-xs text-gray-500">Your approvals are made in your own name.</p>
      </div>
    </main>
  );
}
