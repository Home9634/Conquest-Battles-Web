export interface TooltipData {
  x: number;
  y: number;
  title: string;
  subtitle?: string;
  body: string;
}

export function CursorTooltip({ tooltip }: { tooltip: TooltipData | null }) {
  if (!tooltip) return null;

  // Keep tooltip inside viewport edges
  const width = 260;
  const left =
    typeof window !== 'undefined' && tooltip.x + width + 20 > window.innerWidth
      ? Math.max(8, tooltip.x - width - 12)
      : tooltip.x + 14;
  const top =
    typeof window !== 'undefined' && tooltip.y + 130 > window.innerHeight
      ? Math.max(8, tooltip.y - 110)
      : tooltip.y + 14;

  return (
    <div
      style={{ left, top, width }}
      className="fixed z-50 pointer-events-none border border-neutral-600 bg-neutral-950/95 p-2.5 text-xs shadow-lg space-y-1"
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-semibold text-neutral-100">{tooltip.title}</span>
        {tooltip.subtitle && <span className="text-[11px] text-neutral-400">{tooltip.subtitle}</span>}
      </div>
      <p className="text-neutral-300 leading-relaxed">{tooltip.body}</p>
    </div>
  );
}