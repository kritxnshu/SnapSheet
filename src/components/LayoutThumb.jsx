import { useMemo } from 'react';
import { createDefaultDoc } from '../lib/doc';
import { computeSheet } from '../lib/layout';

// A miniature, to-scale drawing of a layout: the sheet, its photo frames and
// any frame or caption space. Used for template and collage pickers.
export function LayoutThumb({ paper, layout, style, className = '', tone = 'neutral', maxSlots = 60 }) {
  const sheet = useMemo(() => {
    const base = createDefaultDoc();
    return computeSheet({
      ...base,
      paper: { ...base.paper, ...paper },
      layout: { ...base.layout, ...layout, photo: { ...base.layout.photo, ...layout?.photo } },
      style: { ...base.style, ...style },
    });
  }, [layout, paper, style]);

  const { widthMm, heightMm } = sheet.page;
  const fills = tone === 'accent'
    ? ['rgb(var(--accent) / 0.55)', 'rgb(var(--accent) / 0.35)', 'rgb(var(--accent) / 0.45)']
    : ['#cdd2db', '#bfc5d0', '#d8dce3'];

  return (
    <svg
      viewBox={`0 0 ${widthMm} ${heightMm}`}
      className={className}
      role="img"
      aria-label={`${sheet.perPage} photo layout`}
      preserveAspectRatio="xMidYMid meet"
    >
      <rect width={widthMm} height={heightMm} fill="#ffffff" />
      {sheet.slots.slice(0, maxSlots).map((slot) => (
        <g key={slot.index}>
          {style?.frame === 'polaroid' && (
            <rect x={slot.x} y={slot.y} width={slot.w} height={slot.h} fill="#ffffff" stroke="#dfe2e7" strokeWidth={Math.max(widthMm / 300, 0.3)} />
          )}
          <rect
            x={slot.photo.x}
            y={slot.photo.y}
            width={slot.photo.w}
            height={slot.photo.h}
            rx={Math.min(style?.radiusMm ?? 0, slot.photo.w / 2)}
            fill={fills[slot.index % fills.length]}
          />
          {slot.caption && slot.caption.h > 0 && (
            <rect
              x={slot.caption.x + slot.caption.w * 0.3}
              y={slot.caption.y + slot.caption.h * 0.38}
              width={slot.caption.w * 0.4}
              height={slot.caption.h * 0.24}
              rx={slot.caption.h * 0.12}
              fill="#d5d9e0"
            />
          )}
        </g>
      ))}
    </svg>
  );
}
