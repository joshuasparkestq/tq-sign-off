export function Loading({ text }: { text: string }) {
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-16">
      <p className="animate-pulse text-gray-500">{text}</p>
    </main>
  );
}
