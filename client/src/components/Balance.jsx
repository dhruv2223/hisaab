import { formatPaise } from '../lib/money.js';

/**
 * A net balance in words and colour: "gets back ₹500.00" in green, "owes ₹300.00"
 * in red, "settled up" in grey. The words carry the meaning; colour only
 * reinforces it.
 *
 * `you` switches to second person: "you get back", "you owe".
 */
export default function Balance({ netPaise, you = false, className = '' }) {
  if (netPaise === 0) {
    return <span className={`text-slate-500 ${className}`}>settled up</span>;
  }
  const owed = netPaise > 0;
  const verb = owed ? (you ? 'you get back' : 'gets back') : you ? 'you owe' : 'owes';
  return (
    <span className={`${owed ? 'text-emerald-700' : 'text-red-700'} ${className}`}>
      {verb} <span className="font-semibold tabular-nums">{formatPaise(Math.abs(netPaise))}</span>
    </span>
  );
}
