export default function GlobalLoading() {
  return (
    <div className="mx-auto max-w-[1360px] space-y-6 px-4 py-10 lg:px-6">
      <div className="h-9 w-64 animate-pulse rounded-token-md bg-subtle" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((n) => (
          <div
            key={n}
            className="h-72 animate-pulse rounded-token-lg border border-line bg-surface"
          />
        ))}
      </div>
    </div>
  );
}
