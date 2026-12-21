import { Link } from 'react-router';

const VARIANTS = {
  primary: 'bg-emerald-700 text-white hover:bg-emerald-800 focus-visible:outline-emerald-700',
  secondary:
    'bg-white text-slate-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-50 focus-visible:outline-slate-500',
};

/** A router link that looks like a Button, for actions that navigate. */
export default function LinkButton({ variant = 'primary', className = '', ...props }) {
  return (
    <Link
      className={`inline-flex items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-semibold shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
}
