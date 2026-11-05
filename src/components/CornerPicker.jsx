import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { clamp } from '../lib/units';

const LOUPE_SIZE = 116;
const LOUPE_ZOOM = 3;
const CORNER_NAMES = ['top-left', 'top-right', 'bottom-right', 'bottom-left'];

// Four draggable corners over a photo, with a magnifier while dragging, for
// marking the edges of a card so it can be straightened.
export function CornerPicker({ source, corners, onChange, onCommit, maxHeight = 440 }) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const loupeRef = useRef(null);
  const dragRef = useRef(null);
  const [containerWidth, setContainerWidth] = useState(0);
  const [active, setActive] = useState(-1);
  const scale = source ? Math.min(containerWidth / source.width, maxHeight / source.height, 1) : 0;
  const width = source ? source.width * scale : 0;
  const height = source ? source.height * scale : 0;

  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setContainerWidth(entry.contentRect.width));
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;

    if (!canvas || !source || !scale) {
      return;
    }

    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
  }, [height, scale, source, width]);

  useEffect(() => {
    const loupe = loupeRef.current;

    if (!loupe || active < 0 || !source) {
      return;
    }

    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    loupe.width = LOUPE_SIZE * ratio;
    loupe.height = LOUPE_SIZE * ratio;
    const context = loupe.getContext('2d');
    const point = corners[active];
    const region = LOUPE_SIZE / (scale * LOUPE_ZOOM);
    context.fillStyle = '#0e0f12';
    context.fillRect(0, 0, loupe.width, loupe.height);
    context.drawImage(source, point.x - region / 2, point.y - region / 2, region, region, 0, 0, loupe.width, loupe.height);
    context.strokeStyle = 'rgba(64, 172, 240, 0.95)';
    context.lineWidth = 1.5 * ratio;
    context.beginPath();
    context.moveTo(loupe.width / 2, 0);
    context.lineTo(loupe.width / 2, loupe.height);
    context.moveTo(0, loupe.height / 2);
    context.lineTo(loupe.width, loupe.height / 2);
    context.stroke();
  }, [active, corners, scale, source]);

  const toSource = (event) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return {
      x: clamp((event.clientX - rect.left) / scale, 0, source.width),
      y: clamp((event.clientY - rect.top) / scale, 0, source.height),
    };
  };

  const move = (index, point) => {
    onChange(corners.map((corner, cornerIndex) => (cornerIndex === index ? point : corner)));
  };

  const points = corners.map((corner) => `${corner.x * scale},${corner.y * scale}`).join(' ');
  const loupeOnLeft = active >= 0 && corners[active].x * scale > width / 2;

  return (
    <div ref={containerRef} className="flex w-full justify-center">
      {source && scale > 0 && (
        <div className="relative touch-none select-none" style={{ width, height }}>
          <canvas ref={canvasRef} className="block h-full w-full rounded-sm shadow-paper" />
          <svg className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
            <path
              d={`M0 0H${width}V${height}H0Z M${points.split(' ').join(' L')} Z`}
              fillRule="evenodd"
              fill="rgb(12 13 16 / 0.5)"
            />
            <polygon points={points} fill="none" stroke="rgb(64 172 240)" strokeWidth="2" />
          </svg>
          {corners.map((corner, index) => (
            <button
              key={CORNER_NAMES[index]}
              type="button"
              aria-label={`Move the ${CORNER_NAMES[index]} corner. Use arrow keys.`}
              onPointerDown={(event) => {
                event.preventDefault();
                event.currentTarget.setPointerCapture(event.pointerId);
                dragRef.current = index;
                setActive(index);
              }}
              onPointerMove={(event) => {
                if (dragRef.current === index) {
                  move(index, toSource(event));
                }
              }}
              onPointerUp={() => {
                dragRef.current = null;
                setActive(-1);
                onCommit?.();
              }}
              onKeyDown={(event) => {
                const step = (event.shiftKey ? 10 : 1) / scale;
                const deltas = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };

                if (deltas[event.key]) {
                  event.preventDefault();
                  move(index, {
                    x: clamp(corner.x + deltas[event.key][0], 0, source.width),
                    y: clamp(corner.y + deltas[event.key][1], 0, source.height),
                  });
                }
              }}
              onKeyUp={(event) => event.key.startsWith('Arrow') && onCommit?.()}
              className="absolute flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 cursor-grab items-center justify-center rounded-full active:cursor-grabbing"
              style={{ left: corner.x * scale, top: corner.y * scale }}
            >
              <span className="h-5 w-5 rounded-full border-[2.5px] border-white bg-accent shadow-[0_1px_4px_rgb(0_0_0/0.4)]" />
            </button>
          ))}
          {active >= 0 && (
            <canvas
              ref={loupeRef}
              aria-hidden="true"
              className="pointer-events-none absolute top-2 rounded-full border-2 border-white shadow-pop"
              style={{ width: LOUPE_SIZE, height: LOUPE_SIZE, [loupeOnLeft ? 'left' : 'right']: 8 }}
            />
          )}
        </div>
      )}
    </div>
  );
}
