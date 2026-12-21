import { useEffect, useRef, useState } from 'react';
import { categoryLabel } from '../../lib/categories.js';
import { formatMonthLong, formatMonthShort } from '../../lib/dates.js';
import { formatPaise, formatPaiseCompact } from '../../lib/money.js';

// One series (the user's share of spending per month), so one colour and no
// legend: the card's title says what is plotted. emerald-600 passes the palette
// validator against the white card (contrast >= 3:1, inside the lightness band).
const BAR_COLOR = '#059669';
const BAR_HOVER = '#10b981';
const GRID_COLOR = '#e2e8f0';
const TEXT_SECONDARY = '#64748b';

const HEIGHT = 220;
const MARGIN = { top: 24, right: 8, bottom: 28, left: 52 };
const MAX_BAR = 24; // bars are at most 24px thick; the rest of each slot is air
const RADIUS = 4;

/** A "nice" axis top and step (1, 2, 2.5 or 5 x a power of ten) covering `max`. */
export function niceScale(max, ticks = 4) {
  if (max <= 0) return { top: 10_000 * ticks, step: 10_000 }; // ₹100 steps when empty
  const rough = max / ticks;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= rough);
  return { top: step * ticks, step };
}

/** A column rounded at the data end (top) and square at the baseline. */
function barPath(x, y, width, height) {
  const r = Math.min(RADIUS, height, width / 2);
  return `M${x},${y + height}V${y + r}Q${x},${y} ${x + r},${y}H${x + width - r}Q${x + width},${y} ${x + width},${y + r}V${y + height}Z`;
}

function topCategories(byCategory, count = 3) {
  return Object.entries(byCategory)
    .filter(([, paise]) => paise > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, count);
}

/** Tracks an element's width, so the chart is drawn in real pixels. */
function useWidth(fallback) {
  const ref = useRef(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

export default function SpendingChart({ spending }) {
  const [containerRef, width] = useWidth(600);
  const [active, setActive] = useState(null);

  const plotWidth = Math.max(width - MARGIN.left - MARGIN.right, 1);
  const plotHeight = HEIGHT - MARGIN.top - MARGIN.bottom;
  const { top, step } = niceScale(Math.max(...spending.map((m) => m.totalPaise)));
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const slot = plotWidth / spending.length;
  const barWidth = Math.min(MAX_BAR, slot * 0.6);
  const y = (paise) => MARGIN.top + plotHeight - (paise / top) * plotHeight;

  const bars = spending.map((m, i) => {
    const center = MARGIN.left + slot * i + slot / 2;
    const barTop = y(m.totalPaise);
    return { ...m, center, x: center - barWidth / 2, barTop, height: MARGIN.top + plotHeight - barTop };
  });
  const latest = bars.at(-1);
  const activeBar = active === null ? null : bars[active];

  return (
    <div>
      <div ref={containerRef} className="relative" onPointerLeave={() => setActive(null)}>
        <svg
          width={width}
          height={HEIGHT}
          role="img"
          aria-label={`Your share of spending per month. ${spending
            .map((m) => `${formatMonthLong(m.month)}: ${formatPaise(m.totalPaise)}`)
            .join('; ')}.`}
          className="block overflow-visible"
        >
          {ticks.map((tick) => (
            <g key={tick}>
              <line
                x1={MARGIN.left}
                x2={width - MARGIN.right}
                y1={y(tick)}
                y2={y(tick)}
                stroke={GRID_COLOR}
                strokeWidth="1"
                shapeRendering="crispEdges"
              />
              <text x={MARGIN.left - 8} y={y(tick)} dy="0.32em" textAnchor="end" fontSize="11" fill={TEXT_SECONDARY}>
                {formatPaiseCompact(tick)}
              </text>
            </g>
          ))}

          {bars.map((bar, i) => (
            <g key={bar.month}>
              {bar.height > 0 && (
                <path
                  d={barPath(bar.x, bar.barTop, barWidth, bar.height)}
                  fill={active === i ? BAR_HOVER : BAR_COLOR}
                />
              )}
              <text x={bar.center} y={HEIGHT - 8} textAnchor="middle" fontSize="11" fill={TEXT_SECONDARY}>
                {formatMonthShort(bar.month)}
              </text>
              {/* The hit target is the whole slot, not the thin bar. */}
              <rect
                x={MARGIN.left + slot * i}
                y={MARGIN.top}
                width={slot}
                height={plotHeight}
                fill="transparent"
                tabIndex={0}
                aria-label={`${formatMonthLong(bar.month)}: ${formatPaise(bar.totalPaise)}`}
                className="cursor-default outline-none focus-visible:stroke-emerald-700 focus-visible:stroke-2"
                onPointerEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
              />
            </g>
          ))}

          {/* One direct label: this month's total, the number the reader came for. */}
          {latest && latest.totalPaise > 0 && active === null && (
            <text
              x={latest.center}
              y={latest.barTop - 6}
              textAnchor="middle"
              fontSize="11"
              fontWeight="600"
              fill="#334155"
            >
              {formatPaiseCompact(latest.totalPaise)}
            </text>
          )}
        </svg>

        {activeBar && (
          <div
            role="status"
            className="pointer-events-none absolute z-10 w-48 -translate-x-1/2 -translate-y-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg"
            style={{
              left: Math.min(Math.max(activeBar.center, 96), width - 96),
              top: Math.max(activeBar.barTop - 8, 72),
            }}
          >
            <p className="font-semibold text-slate-900">{formatMonthLong(activeBar.month)}</p>
            <p className="tabular-nums text-slate-700">{formatPaise(activeBar.totalPaise)}</p>
            {topCategories(activeBar.byCategory).map(([category, paise]) => (
              <p key={category} className="flex justify-between gap-2 text-slate-500">
                <span>{categoryLabel(category)}</span>
                <span className="tabular-nums">{formatPaise(paise)}</span>
              </p>
            ))}
          </div>
        )}
      </div>

      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-slate-600 hover:text-slate-900">Show as a table</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-slate-500">
              <tr>
                <th scope="col" className="py-1 pr-4 font-medium">Month</th>
                <th scope="col" className="py-1 pr-4 text-right font-medium">Your share</th>
                <th scope="col" className="py-1 font-medium">Biggest categories</th>
              </tr>
            </thead>
            <tbody>
              {spending.map((m) => (
                <tr key={m.month} className="border-t border-slate-100">
                  <th scope="row" className="py-1 pr-4 font-normal">{formatMonthLong(m.month)}</th>
                  <td className="py-1 pr-4 text-right tabular-nums">{formatPaise(m.totalPaise)}</td>
                  <td className="py-1 text-slate-600">
                    {topCategories(m.byCategory)
                      .map(([category, paise]) => `${categoryLabel(category)} ${formatPaise(paise)}`)
                      .join(', ') || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

const share = (part, whole) => {
  const percent = (part / whole) * 100;
  return percent > 0 && percent < 1 ? '<1%' : `${Math.round(percent)}%`;
};

/** The six months' spending by category, largest first, as labelled bars. */
export function CategoryBreakdown({ spending }) {
  const totals = {};
  for (const month of spending) {
    for (const [category, paise] of Object.entries(month.byCategory)) {
      totals[category] = (totals[category] ?? 0) + paise;
    }
  }
  const rows = Object.entries(totals)
    .filter(([, paise]) => paise > 0)
    .sort((a, b) => b[1] - a[1]);
  const largest = rows[0]?.[1] ?? 0;
  const sum = rows.reduce((acc, [, paise]) => acc + paise, 0);

  if (rows.length === 0) {
    return <p className="text-sm text-slate-500">No spending in the last six months.</p>;
  }

  return (
    <ul className="space-y-3">
      {rows.map(([category, paise]) => (
        <li key={category}>
          <div className="flex items-baseline justify-between gap-2 text-sm">
            <span className="text-slate-700">{categoryLabel(category)}</span>
            <span className="tabular-nums text-slate-900">
              {formatPaise(paise)}{' '}
              <span className="text-xs text-slate-500">{share(paise, sum)}</span>
            </span>
          </div>
          <div className="mt-1 h-2 rounded-r bg-slate-100" aria-hidden="true">
            <div className="h-2 rounded-r" style={{ width: `${(paise / largest) * 100}%`, background: BAR_COLOR }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
