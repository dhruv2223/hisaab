/** A white panel with an optional heading and actions on the right. */
export default function Card({ title, actions, children, className = '', as: Tag = 'section', ...props }) {
  return (
    // min-w-0: a grid or flex item otherwise refuses to shrink below its content
    // (such as the chart), which pushes the page sideways on a phone.
    <Tag className={`min-w-0 rounded-lg border border-slate-200 bg-white shadow-sm ${className}`} {...props}>
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
          {title && <h2 className="text-base font-semibold text-slate-900">{title}</h2>}
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className="p-4">{children}</div>
    </Tag>
  );
}
