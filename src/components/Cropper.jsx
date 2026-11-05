import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { clamp } from '../lib/units';

const HANDLES = [
  { key: 'nw', x: 0, y: 0, cursor: 'nwse-resize' },
  { key: 'ne', x: 1, y: 0, cursor: 'nesw-resize' },
  { key: 'se', x: 1, y: 1, cursor: 'nwse-resize' },
  { key: 'sw', x: 0, y: 1, cursor: 'nesw-resize' },
];

// The largest crop of the given aspect ratio, centred in the source.
export const fullCrop = (width, height, aspect) => {
  const w = Math.min(width, height * aspect);
  const h = w / aspect;
  return { x: (width - w) / 2, y: (height - h) / 2, w, h };
};

// Fits a crop to the image bounds while keeping its aspect ratio.
export const constrainCrop = (crop, width, height, aspect) => {
  let w = Math.min(crop.w, width, height * aspect);
  w = Math.max(w, Math.min(24, width));
  const h = w / aspect;
  return { x: clamp(crop.x, 0, width - w), y: clamp(crop.y, 0, height - h), w, h };
};

// An aspect-locked crop box over an image: drag inside to move, drag a corner
// to resize, arrow keys to nudge.
export function Cropper({ source, aspect, crop, onChange, maxHeight = 460, label = 'Crop area' }) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const gestureRef = useRef(null);
  const [containerWidth, setContainerWidth] = useState(0);
  const scale = source ? Math.min(containerWidth / source.width, maxHeight / source.height, 1) : 0;
  const displayWidth = source ? source.width * scale : 0;
  const displayHeight = source ? source.height * scale : 0;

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
    canvas.width = Math.round(displayWidth * ratio);
    canvas.height = Math.round(displayHeight * ratio);
    const context = canvas.getContext('2d');
    context.imageSmoothingQuality = 'high';
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
  }, [displayHeight, displayWidth, scale, source]);

  const toSource = (event) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / scale, y: (event.clientY - rect.top) / scale };
  };

  const startMove = (event) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    gestureRef.current = { type: 'move', start: toSource(event), crop };
  };

  const startResize = (handle) => (event) => {
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    gestureRef.current = {
      type: 'resize',
      handle,
      anchor: { x: crop.x + (1 - handle.x) * crop.w, y: crop.y + (1 - handle.y) * crop.h },
    };
  };

  const handleMove = (event) => {
    const gesture = gestureRef.current;

    if (!gesture || !source) {
      return;
    }

    const point = toSource(event);

    if (gesture.type === 'move') {
      onChange(constrainCrop({
        ...gesture.crop,
        x: gesture.crop.x + point.x - gesture.start.x,
        y: gesture.crop.y + point.y - gesture.start.y,
      }, source.width, source.height, aspect));
      return;
    }

    const { anchor, handle } = gesture;
    const towardRight = handle.x === 1;
    const towardBottom = handle.y === 1;
    const maxWidth = Math.min(
      towardRight ? source.width - anchor.x : anchor.x,
      (towardBottom ? source.height - anchor.y : anchor.y) * aspect,
    );
    const width = clamp(Math.max(Math.abs(point.x - anchor.x), Math.abs(point.y - anchor.y) * aspect), Math.min(24, maxWidth), maxWidth);
    const height = width / aspect;

    onChange({
      x: towardRight ? anchor.x : anchor.x - width,
      y: towardBottom ? anchor.y : anchor.y - height,
      w: width,
      h: height,
    });
  };

  const handleKey = (event) => {
    const step = (event.shiftKey ? 0.05 : 0.01) * Math.max(source.width, source.height);
    const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };

    if (moves[event.key]) {
      event.preventDefault();
      const [dx, dy] = moves[event.key];
      onChange(constrainCrop({ ...crop, x: crop.x + dx, y: crop.y + dy }, source.width, source.height, aspect));
    }
  };

  return (
    <div ref={containerRef} className="flex w-full justify-center">
      {source && scale > 0 && (
        <div className="relative select-none overflow-hidden rounded-sm shadow-paper" style={{ width: displayWidth, height: displayHeight }}>
          <canvas ref={canvasRef} className="block h-full w-full" />
          <div
            role="slider"
            tabIndex={0}
            aria-label={`${label}. Use arrow keys to move it.`}
            aria-valuetext={`${Math.round(crop.w)} by ${Math.round(crop.h)} pixels`}
            onKeyDown={handleKey}
            onPointerDown={startMove}
            onPointerMove={handleMove}
            onPointerUp={() => { gestureRef.current = null; }}
            onPointerCancel={() => { gestureRef.current = null; }}
            className="absolute cursor-move touch-none border border-white/90 outline-none focus-visible:border-accent"
            style={{
              left: crop.x * scale,
              top: crop.y * scale,
              width: crop.w * scale,
              height: crop.h * scale,
              boxShadow: '0 0 0 9999px rgb(12 13 16 / 0.55)',
            }}
          >
            <span className="pointer-events-none absolute inset-0" aria-hidden="true">
              <span className="absolute inset-y-0 left-1/3 w-px bg-white/35" />
              <span className="absolute inset-y-0 left-2/3 w-px bg-white/35" />
              <span className="absolute inset-x-0 top-1/3 h-px bg-white/35" />
              <span className="absolute inset-x-0 top-2/3 h-px bg-white/35" />
            </span>
            {HANDLES.map((handle) => (
              <span
                key={handle.key}
                aria-hidden="true"
                onPointerDown={startResize(handle)}
                onPointerMove={handleMove}
                onPointerUp={() => { gestureRef.current = null; }}
                className="absolute h-5 w-5 touch-none rounded-full border-2 border-white bg-accent shadow"
                style={{
                  left: `calc(${handle.x * 100}% - 10px)`,
                  top: `calc(${handle.y * 100}% - 10px)`,
                  cursor: handle.cursor,
                }}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
