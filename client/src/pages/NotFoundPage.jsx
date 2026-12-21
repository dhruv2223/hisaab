import { Link } from 'react-router';

export default function NotFoundPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center gap-3 px-4 text-center">
      <p className="text-sm font-semibold text-emerald-700">404</p>
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="text-slate-600">There's nothing at this address.</p>
      <Link to="/" className="font-medium text-emerald-700 underline underline-offset-2">
        Go home
      </Link>
    </main>
  );
}
