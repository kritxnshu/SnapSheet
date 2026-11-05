import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getAsset, getProcessedPreview } from '../lib/assets';
import { getEffectParams } from '../lib/filters';
import { drawSheet } from '../lib/render';

export function useElementSize(ref) {
  const [size, setSize] = useState({ width: 0, height: 0 });

  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [ref]);

  return size;
}

// A static, to-scale preview of one page of a sheet.
export function SheetPreview({ doc, sheet, assetsVersion, maxHeight = 420, pageIndex = 0 }) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const { width } = useElementSize(containerRef);
  const { widthMm, heightMm } = sheet.page;
  const displayWidth = Math.min(width, (maxHeight * widthMm) / heightMm);
  const displayHeight = (displayWidth * heightMm) / widthMm;

  useEffect(() => {
    const canvas = canvasRef.current;

    if (!canvas || !displayWidth) {
      return undefined;
    }

    const frameId = requestAnimationFrame(() => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(displayWidth * ratio);
      canvas.height = Math.round(displayHeight * ratio);
      drawSheet(canvas.getContext('2d'), {
        doc,
        sheet,
        pageIndex,
        preview: true,
        pxPerMm: canvas.width / widthMm,
        getSource: (entry) => getProcessedPreview(getAsset(entry.assetId), getEffectParams(entry)),
      });
    });

    return () => cancelAnimationFrame(frameId);
  }, [assetsVersion, displayHeight, displayWidth, doc, pageIndex, sheet, widthMm]);

  return (
    <div ref={containerRef} className="flex w-full flex-col items-center">
      <canvas ref={canvasRef} className="block bg-white shadow-paper" style={{ width: displayWidth, height: displayHeight }} aria-label="Sheet preview" />
    </div>
  );
}
