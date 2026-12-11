import Link from "next/link";

export function ErrorPanel({ title, message }: { title: string; message: string }) {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-16">
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="mt-2 text-gray-600">{message}</p>
      <Link href="/" className="link mt-6 inline-block text-sm">
        Back to all updates
      </Link>
    </main>
  );
}
