import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getAsset, getProcessedPreview } from '../../lib/assets';
import { getEffectParams } from '../../lib/filters';
import { applyPanDelta, getPlacement, hitTestSlot, isLowQuality, ZOOM_MAX, ZOOM_MIN } from '../../lib/layout';
import { getPaperLabel } from '../../lib/paper';
import { MOD } from '../../lib/platform';
import { drawSheet } from '../../lib/render';
import { clamp, formatSize } from '../../lib/units';
import { Button, cx } from '../ui/controls';
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon, UploadIcon } from '../ui/icons';

const DRAG_THRESHOLD_PX = 6;

function CropMarks({ width, height }) {
  const gap = 6;
  const length = 12;
  const total = { w: width + (gap + length) * 2, h: height + (gap + length) * 2 };
  const o = gap + length;
  const lines = [
    [o, 0, o, length], [0, o, length, o],
    [o + width, 0, o + width, length], [total.w - length, o, total.w, o],
    [o, total.h - length, o, total.h], [0, o + height, length, o + height],
    [o + width, total.h - length, o + width, total.h], [total.w - length, o + height, total.w, o + height],
  ];

  return (
    <svg
      aria-hidden="true"
      width={total.w}
      height={total.h}
      className="pointer-events-none absolute text-ink-faint/50"
      style={{ left: -o, top: -o }}
    >
      {lines.map(([x1, y1, x2, y2]) => (
        <line key={`${x1}-${y1}-${x2}-${y2}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke="currentColor" strokeWidth="1" />
      ))}
    </svg>
  );
}

export function SheetCanvas({
  doc,
  sheet,
  pageIndex,
  pageCount,
  selection,
  cropId,
  assetsVersion,
  onPageChange,
  onSelect,
  onClearSelection,
  onSwap,
  onMove,
  onPan,
  onZoom,
  onCommit,
  onEnterCrop,
  onExitCrop,
  onAddPhotos,
  importing,
}) {
  const viewportRef = useRef(null);
  const pageRef = useRef(null);
  const canvasRef = useRef(null);
  const gestureRef = useRef(null);
  const pointersRef = useRef(new Map());
  const wheelTimerRef = useRef(null);
  const latest = useRef(null);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [hoverIndex, setHoverIndex] = useState(-1);
  const [drag, setDrag] = useState(null);

  latest.current = { doc, sheet, pageIndex, cropId };

  useLayoutEffect(() => {
    const element = viewportRef.current;
    const observer = new ResizeObserver(([entry]) => {
      setViewport({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const { widthMm, heightMm } = sheet.page;
  const compact = viewport.width < 640;
  const padX = compact ? 18 : 56;
  const padY = compact ? 22 : 64;
  const scale = viewport.width > 0
    ? Math.max(0.05, Math.min((viewport.width - padX * 2) / widthMm, (viewport.height - padY * 2) / heightMm))
    : 0;
  const pageWidth = widthMm * scale;
  const pageHeight = heightMm * scale;
  const selectedSet = new Set(selection);
  const pageStart = pageIndex * sheet.perPage;

  useEffect(() => {
    const canvas = canvasRef.current;

    if (!canvas || !scale) {
      return undefined;
    }

    const frame = requestAnimationFrame(() => {
      const ratio = Math.min(window.devicePixelRatio || 1, 3);
      const width = Math.max(1, Math.round(pageWidth * ratio));
      const height = Math.max(1, Math.round(pageHeight * ratio));

      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }

      drawSheet(canvas.getContext('2d'), {
        doc,
        sheet,
        pageIndex,
        pxPerMm: width / widthMm,
        preview: true,
        cropImageId: cropId,
        dimImageId: drag?.id ?? null,
        getSource: (image) => getProcessedPreview(getAsset(image.assetId), getEffectParams(image)),
      });
    });

    return () => cancelAnimationFrame(frame);
  }, [assetsVersion, cropId, doc, drag?.id, pageHeight, pageIndex, pageWidth, scale, sheet, widthMm]);

  useEffect(() => () => clearTimeout(wheelTimerRef.current), []);

  const toMm = (event) => {
    const rect = pageRef.current.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / scale, y: (event.clientY - rect.top) / scale };
  };

  const locate = (point) => {
    const state = latest.current;
    const slot = hitTestSlot(state.sheet, point.x, point.y);

    if (!slot) {
      return null;
    }

    const index = state.pageIndex * state.sheet.perPage + slot.index;
    return { slot, index, image: state.doc.images[index] ?? null };
  };

  const findImage = (id) => {
    const state = latest.current;
    const index = state.doc.images.findIndex((image) => image.id === id);

    if (index < 0) {
      return null;
    }

    const slot = state.sheet.slots[index - state.pageIndex * state.sheet.perPage];
    return slot ? { image: state.doc.images[index], slot } : null;
  };

  const pointerDistance = () => {
    const [a, b] = [...pointersRef.current.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  const handlePointerDown = (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) {
      return;
    }

    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (pointersRef.current.size === 2 && latest.current.cropId) {
      const target = findImage(latest.current.cropId);

      if (target) {
        gestureRef.current = { type: 'pinch', id: target.image.id, distance: pointerDistance(), zoom: target.image.zoom };
      }

      return;
    }

    if (pointersRef.current.size > 1) {
      return;
    }

    const point = toMm(event);
    const hit = locate(point);

    if (!hit) {
      gestureRef.current = { type: 'background' };
      return;
    }

    if (!hit.image) {
      gestureRef.current = { type: 'empty' };
      return;
    }

    event.currentTarget.setPointerCapture(event.pointerId);

    if (latest.current.cropId === hit.image.id) {
      gestureRef.current = { type: 'pan', id: hit.image.id, last: point };
      return;
    }

    gestureRef.current = {
      type: 'press',
      id: hit.image.id,
      index: hit.index,
      startX: event.clientX,
      startY: event.clientY,
      additive: event.shiftKey || event.metaKey || event.ctrlKey,
    };
  };

  const handlePointerMove = (event) => {
    if (pointersRef.current.has(event.pointerId)) {
      pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    }

    const gesture = gestureRef.current;
    const point = toMm(event);

    if (!gesture) {
      const hit = locate(point);
      setHoverIndex(hit ? hit.slot.index : -1);
      return;
    }

    if (gesture.type === 'pinch' && pointersRef.current.size === 2) {
      const ratio = pointerDistance() / Math.max(1, gesture.distance);
      onZoom(gesture.id, clamp(gesture.zoom * ratio, ZOOM_MIN, ZOOM_MAX));
      return;
    }

    if (gesture.type === 'pan') {
      const target = findImage(gesture.id);

      if (target) {
        const placement = getPlacement(target.image, target.slot.photo, latest.current.doc.style.fit);
        const next = applyPanDelta(target.image, placement, point.x - gesture.last.x, point.y - gesture.last.y);
        onPan(gesture.id, next.cropX, next.cropY);
      }

      gesture.last = point;
      return;
    }

    if (gesture.type === 'press') {
      if (Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY) < DRAG_THRESHOLD_PX) {
        return;
      }

      gesture.type = 'drag';
    }

    if (gesture.type === 'drag') {
      const hit = locate(point);
      const image = latest.current.doc.images[gesture.index];
      setDrag({
        id: gesture.id,
        fromIndex: gesture.index,
        x: event.clientX,
        y: event.clientY,
        targetIndex: hit ? hit.index : -1,
        thumbUrl: getAsset(image?.assetId)?.thumbUrl ?? null,
      });
    }
  };

  const finishGesture = (event, cancelled = false) => {
    pointersRef.current.delete(event.pointerId);
    const gesture = gestureRef.current;

    if (pointersRef.current.size > 0 && gesture?.type === 'pinch') {
      return;
    }

    gestureRef.current = null;

    if (!gesture) {
      return;
    }

    if (gesture.type === 'pan' || gesture.type === 'pinch') {
      onCommit();
      return;
    }

    if (cancelled) {
      setDrag(null);
      return;
    }

    if (gesture.type === 'press') {
      onSelect(gesture.id, { additive: gesture.additive });
      return;
    }

    if (gesture.type === 'drag') {
      const hit = locate(toMm(event));
      setDrag(null);

      if (!hit || hit.index === gesture.index) {
        return;
      }

      if (hit.image) {
        onSwap(gesture.index, hit.index);
      } else {
        onMove(gesture.index, latest.current.doc.images.length - 1);
      }

      return;
    }

    if (gesture.type === 'empty') {
      onAddPhotos();
      return;
    }

    if (gesture.type === 'background') {
      if (latest.current.cropId) {
        onExitCrop();
      } else {
        onClearSelection();
      }
    }
  };

  const handleDoubleClick = (event) => {
    const hit = locate(toMm(event));

    if (hit?.image) {
      onEnterCrop(hit.image.id);
    }
  };

  useEffect(() => {
    const element = pageRef.current;

    if (!element) {
      return undefined;
    }

    const handleWheel = (event) => {
      const state = latest.current;
      const rect = element.getBoundingClientRect();
      const point = { x: (event.clientX - rect.left) / scale, y: (event.clientY - rect.top) / scale };
      const slot = hitTestSlot(state.sheet, point.x, point.y);
      const image = slot ? state.doc.images[state.pageIndex * state.sheet.perPage + slot.index] : null;

      if (!image || !(event.ctrlKey || state.cropId === image.id)) {
        return;
      }

      event.preventDefault();
      const factor = Math.exp(-event.deltaY * (event.ctrlKey ? 0.012 : 0.0018));
      onZoom(image.id, clamp(image.zoom * factor, ZOOM_MIN, ZOOM_MAX));
      clearTimeout(wheelTimerRef.current);
      wheelTimerRef.current = setTimeout(onCommit, 350);
    };

    element.addEventListener('wheel', handleWheel, { passive: false });
    return () => element.removeEventListener('wheel', handleWheel);
  }, [onCommit, onZoom, scale]);

  const isEmpty = doc.images.length === 0;
  const cropTarget = cropId ? findImage(cropId) : null;

  return (
    <div ref={viewportRef} className="relative h-full w-full overflow-hidden">
      {scale > 0 && (
        <div
          className="absolute"
          style={{
            left: (viewport.width - pageWidth) / 2,
            top: (viewport.height - pageHeight) / 2,
            width: pageWidth,
            height: pageHeight,
          }}
        >
          {!compact && (
            <div className="pointer-events-none absolute -top-9 left-0 right-0 flex items-baseline justify-between text-xs text-ink-faint">
              <span className="num">
                {getPaperLabel(doc.paper)}, {formatSize(widthMm, heightMm)}
              </span>
              <span className="num">
                {sheet.perPage > 0 ? `${sheet.perPage} per page` : 'Nothing fits'}
                {pageCount > 1 ? `, page ${pageIndex + 1} of ${pageCount}` : ''}
              </span>
            </div>
          )}
          {!compact && <CropMarks width={pageWidth} height={pageHeight} />}

          <div
            ref={pageRef}
            className="relative h-full w-full touch-none select-none bg-white shadow-paper"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={(event) => finishGesture(event)}
            onPointerCancel={(event) => finishGesture(event, true)}
            onPointerLeave={() => !gestureRef.current && setHoverIndex(-1)}
            onDoubleClick={handleDoubleClick}
            style={{ cursor: cropId ? 'grab' : drag ? 'grabbing' : 'default' }}
          >
            <canvas ref={canvasRef} className="block h-full w-full" />

            {sheet.slots.map((slot) => {
              const index = pageStart + slot.index;
              const image = doc.images[index];
              const selected = image && selectedSet.has(image.id);
              const isCropping = image && image.id === cropId;
              const isTarget = drag && drag.targetIndex === index && drag.fromIndex !== index;
              const hovered = hoverIndex === slot.index && !drag && !cropId;
              const placement = image ? getPlacement(image, slot.photo, doc.style.fit) : null;
              const lowRes = placement && isLowQuality(placement.dpi);
              const radius = Math.min(doc.style.radiusMm ?? 0, slot.photo.w / 2) * scale;

              return (
                <button
                  key={slot.index}
                  type="button"
                  tabIndex={0}
                  aria-label={image ? `Photo ${index + 1}, ${image.name}${selected ? ', selected' : ''}` : `Empty frame ${index + 1}, add photos`}
                  aria-pressed={image ? Boolean(selected) : undefined}
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter' && event.key !== ' ') {
                      return;
                    }

                    event.preventDefault();
                    event.stopPropagation();

                    if (image) {
                      onSelect(image.id, { additive: event.shiftKey });
                    } else {
                      onAddPhotos();
                    }
                  }}
                  className="pointer-events-none absolute focus-visible:outline-offset-1"
                  style={{
                    left: slot.photo.x * scale,
                    top: slot.photo.y * scale,
                    width: slot.photo.w * scale,
                    height: slot.photo.h * scale,
                    borderRadius: radius,
                  }}
                >
                  {(selected || isCropping) && (
                    <span className="absolute -inset-[3px] rounded-[inherit] border-2 border-accent" style={{ borderRadius: radius + 3 }} />
                  )}
                  {hovered && image && !selected && (
                    <span className="absolute inset-0 border border-accent/60" style={{ borderRadius: radius }} />
                  )}
                  {isTarget && (
                    <span className="absolute inset-0 border-2 border-dashed border-accent bg-accent/10" style={{ borderRadius: radius }} />
                  )}
                  {!image && hovered && !isEmpty && (
                    <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-xs font-medium text-[#6b7080]">
                      <PlusIcon size={18} />
                      {slot.photo.w * scale > 80 && 'Add photo'}
                    </span>
                  )}
                  {lowRes && slot.photo.w * scale > 28 && (
                    <span
                      className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-warn text-[10px] font-bold text-white shadow"
                      title={`About ${Math.round(placement.dpi)} DPI at this size`}
                    >
                      !
                    </span>
                  )}
                </button>
              );
            })}

            {isEmpty && (
              <div className="absolute inset-0 flex items-center justify-center p-4">
                <div className="pointer-events-auto max-w-[19rem] animate-pop-in rounded-2xl border border-line bg-surface/95 p-5 text-center shadow-pop backdrop-blur" onPointerDown={(event) => event.stopPropagation()}>
                  <p className="text-[15px] font-semibold text-ink">Add photos to fill this sheet</p>
                  <p className="mt-1 text-[13px] leading-5 text-ink-soft">
                    Drop them anywhere, paste with {MOD}V or choose files. JPG, PNG, WebP and iPhone HEIC all work.
                  </p>
                  <Button variant="primary" className="mt-4" onClick={onAddPhotos} disabled={importing}>
                    <UploadIcon size={16} />
                    Choose photos
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {cropTarget && (
        <div className="absolute inset-x-0 bottom-4 flex justify-center px-4">
          <div className="flex animate-pop-in items-center gap-3 rounded-full border border-line bg-surface py-1.5 pl-4 pr-1.5 text-[13px] text-ink-soft shadow-pop">
            <span>Drag to move the photo. Scroll or pinch to zoom.</span>
            <Button size="sm" variant="primary" className="rounded-full" onClick={onExitCrop}>Done</Button>
          </div>
        </div>
      )}

      {!cropTarget && pageCount > 1 && (
        <div className="absolute inset-x-0 bottom-4 flex justify-center">
          <nav aria-label="Pages" className="flex items-center gap-1 rounded-full border border-line bg-surface p-1 shadow-pop">
            <button
              type="button"
              aria-label="Previous page"
              disabled={pageIndex === 0}
              onClick={() => onPageChange(pageIndex - 1)}
              className="flex h-8 w-8 items-center justify-center rounded-full text-ink-soft hover:bg-raised hover:text-ink disabled:opacity-30"
            >
              <ChevronLeftIcon size={16} />
            </button>
            <div className="flex items-center gap-1 px-1">
              {Array.from({ length: pageCount }, (_, index) => (
                <button
                  key={index}
                  type="button"
                  aria-label={`Page ${index + 1}`}
                  aria-current={index === pageIndex ? 'page' : undefined}
                  onClick={() => onPageChange(index)}
                  className={cx(
                    'num h-7 min-w-7 rounded-full px-2 text-xs font-medium transition-colors',
                    index === pageIndex ? 'bg-ink text-surface' : 'text-ink-soft hover:bg-raised hover:text-ink',
                    pageCount > 7 && Math.abs(index - pageIndex) > 2 && index !== 0 && index !== pageCount - 1 && 'hidden',
                  )}
                >
                  {index + 1}
                </button>
              ))}
            </div>
            <button
              type="button"
              aria-label="Next page"
              disabled={pageIndex >= pageCount - 1}
              onClick={() => onPageChange(pageIndex + 1)}
              className="flex h-8 w-8 items-center justify-center rounded-full text-ink-soft hover:bg-raised hover:text-ink disabled:opacity-30"
            >
              <ChevronRightIcon size={16} />
            </button>
          </nav>
        </div>
      )}

      {drag && (
        <div
          className="pointer-events-none fixed z-50 h-20 w-20 -translate-x-1/2 -translate-y-1/2 rotate-[-3deg] overflow-hidden rounded-lg border-2 border-white bg-raised shadow-pop"
          style={{ left: drag.x, top: drag.y }}
        >
          {drag.thumbUrl && <img src={drag.thumbUrl} alt="" className="h-full w-full object-cover" />}
        </div>
      )}
    </div>
  );
}
