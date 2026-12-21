/** A centred status line for whole-page waits, announced politely. */
export default function FullPageStatus({ children }) {
  return (
    <div role="status" className="flex min-h-dvh items-center justify-center px-4 text-sm text-slate-600">
      {children}
    </div>
  );
}
