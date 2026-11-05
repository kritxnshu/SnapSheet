import { getCollage, resolveCollage } from './collages';
import { getPageSizeMm } from './paper';
import { clamp, degreesToRadians, inchesToMm, toNumber } from './units';

export const GRID_MAX = 12;
export const MARGIN_MAX_MM = 40;
export const GAP_MAX_MM = 30;
export const MIN_PHOTO_MM = 5;
export const ZOOM_MIN = 0.4;
export const ZOOM_MAX = 5;

export const PHOTO_SIZES = [
  { key: 'passport', label: 'Passport', widthMm: 35, heightMm: 45 },
  { key: 'us-2x2', label: '2 × 2 in', widthMm: inchesToMm(2), heightMm: inchesToMm(2) },
  { key: 'stamp', label: 'Stamp', widthMm: 20, heightMm: 25 },
  { key: 'wallet', label: 'Wallet', widthMm: inchesToMm(2.5), heightMm: inchesToMm(3.5) },
  { key: 'instax', label: 'Instax mini card', widthMm: 54, heightMm: 86 },
  { key: '3.5x5', label: '3.5 × 5 in', widthMm: inchesToMm(3.5), heightMm: inchesToMm(5) },
  { key: '4x6', label: '4 × 6 in', widthMm: inchesToMm(4), heightMm: inchesToMm(6) },
  { key: '5x7', label: '5 × 7 in', widthMm: inchesToMm(5), heightMm: inchesToMm(7) },
  { key: 'square-10', label: 'Square 10 cm', widthMm: 100, heightMm: 100 },
];

export const getPhotoSize = (key) => PHOTO_SIZES.find((size) => size.key === key) ?? null;

const hasCaptions = (style) => Boolean(style?.captions) && style.captions !== 'off';
const getCaptionSize = (style) => clamp(toNumber(style?.captionSizeMm, 3.2), 1.5, 12);

// Space a frame style adds around the photo, relative to a reference width.
// Captions printed on the photo itself take no extra space.
export const getDecor = (style, referenceWidth) => {
  if (style?.frame === 'polaroid') {
    const side = referenceWidth * 0.055;
    return { top: side, side, bottom: referenceWidth * 0.26 };
  }

  if (hasCaptions(style) && style.captionPosition !== 'inside') {
    return { top: 0, side: 0, bottom: getCaptionSize(style) * 2 };
  }

  return { top: 0, side: 0, bottom: 0 };
};

const buildSlot = (rect, index, style, photoRect) => {
  const decor = getDecor(style, photoRect ? photoRect.w : rect.w);
  const photo = photoRect ?? {
    x: rect.x + decor.side,
    y: rect.y + decor.top,
    w: Math.max(1, rect.w - decor.side * 2),
    h: Math.max(1, rect.h - decor.top - decor.bottom),
  };
  let caption = null;

  if (decor.bottom > 0) {
    caption = { x: photo.x, y: photo.y + photo.h, w: photo.w, h: Math.max(0, rect.y + rect.h - (photo.y + photo.h)) };
  } else if (hasCaptions(style)) {
    const height = Math.min(getCaptionSize(style) * 1.7, photo.h * 0.3);
    caption = { x: photo.x, y: photo.y + photo.h - height, w: photo.w, h: height, inside: true };
  }

  return { index, x: rect.x, y: rect.y, w: rect.w, h: rect.h, photo, caption };
};

const resolveGrid = (area, rows, columns, gap) => {
  const cellWidth = (area.w - gap * (columns - 1)) / columns;
  const cellHeight = (area.h - gap * (rows - 1)) / rows;

  return Array.from({ length: rows * columns }, (_, index) => {
    const row = Math.floor(index / columns);
    const column = index % columns;

    return {
      x: area.x + column * (cellWidth + gap),
      y: area.y + row * (cellHeight + gap),
      w: Math.max(1, cellWidth),
      h: Math.max(1, cellHeight),
    };
  });
};

export const getPhotoDimensions = (layout) => ({
  widthMm: Math.max(MIN_PHOTO_MM, toNumber(layout?.photo?.widthMm, 35)),
  heightMm: Math.max(MIN_PHOTO_MM, toNumber(layout?.photo?.heightMm, 45)),
});

export const computeSheet = (doc) => {
  const page = getPageSizeMm(doc.paper);
  const layout = doc.layout ?? {};
  const style = doc.style ?? {};
  const shortSide = Math.min(page.widthMm, page.heightMm);
  const margin = clamp(toNumber(layout.marginMm, 0), 0, Math.min(MARGIN_MAX_MM, shortSide / 2 - MIN_PHOTO_MM));
  const gap = clamp(toNumber(layout.gapMm, 0), 0, GAP_MAX_MM);
  const area = { x: margin, y: margin, w: page.widthMm - margin * 2, h: page.heightMm - margin * 2 };
  let slots = [];
  let fit = null;

  if (layout.mode === 'size') {
    const { widthMm, heightMm } = getPhotoDimensions(layout);
    const decor = getDecor(style, widthMm);
    const slotWidth = widthMm + decor.side * 2;
    const slotHeight = heightMm + decor.top + decor.bottom;
    const columns = Math.floor((area.w + gap + 1e-6) / (slotWidth + gap));
    const rows = Math.floor((area.h + gap + 1e-6) / (slotHeight + gap));

    fit = { rows: Math.max(0, rows), columns: Math.max(0, columns) };

    if (rows > 0 && columns > 0) {
      const blockWidth = columns * slotWidth + (columns - 1) * gap;
      const blockHeight = rows * slotHeight + (rows - 1) * gap;
      const originX = area.x + (area.w - blockWidth) / 2;
      const originY = area.y + (area.h - blockHeight) / 2;

      for (let row = 0; row < rows; row += 1) {
        for (let column = 0; column < columns; column += 1) {
          const rect = {
            x: originX + column * (slotWidth + gap),
            y: originY + row * (slotHeight + gap),
            w: slotWidth,
            h: slotHeight,
          };
          const photo = { x: rect.x + decor.side, y: rect.y + decor.top, w: widthMm, h: heightMm };
          slots.push(buildSlot(rect, slots.length, style, photo));
        }
      }
    }
  } else if (layout.mode === 'collage') {
    slots = resolveCollage(getCollage(layout.collage), area, gap).map((rect, index) => buildSlot(rect, index, style));
  } else {
    const rows = clamp(Math.round(toNumber(layout.rows, 2)), 1, GRID_MAX);
    const columns = clamp(Math.round(toNumber(layout.columns, 2)), 1, GRID_MAX);
    fit = { rows, columns };
    slots = resolveGrid(area, rows, columns, gap).map((rect, index) => buildSlot(rect, index, style));
  }

  return {
    page,
    margin,
    gap,
    area,
    slots,
    fit,
    perPage: slots.length,
    error: slots.length === 0 ? 'photo-too-large' : null,
  };
};

export const getPageCount = (imageCount, perPage) =>
  perPage > 0 ? Math.max(1, Math.ceil(imageCount / perPage)) : 1;

export const getPageImages = (images, pageIndex, perPage) =>
  perPage > 0 ? images.slice(pageIndex * perPage, pageIndex * perPage + perPage) : [];

// Where a photo sits inside its frame. Everything is in millimetres; `scale`
// is millimetres per source pixel. Crop offsets are stored as a fraction of the
// drawn image size so they survive layout changes.
export const getPlacement = (image, rect, fitMode = 'cover') => {
  const imageWidth = Math.max(1, image.width || 1);
  const imageHeight = Math.max(1, image.height || 1);
  const angle = degreesToRadians(image.rotation ?? 0);
  const cos = Math.abs(Math.cos(angle));
  const sin = Math.abs(Math.sin(angle));
  // The frame's bounding box measured in the photo's own (rotated) axes.
  const boxWidth = rect.w * cos + rect.h * sin;
  const boxHeight = rect.w * sin + rect.h * cos;
  const baseScale = fitMode === 'contain'
    ? Math.min(rect.w / (imageWidth * cos + imageHeight * sin), rect.h / (imageWidth * sin + imageHeight * cos))
    : Math.max(boxWidth / imageWidth, boxHeight / imageHeight);
  const zoom = clamp(toNumber(image.zoom, 1), ZOOM_MIN, ZOOM_MAX);
  const scale = baseScale * zoom;
  const drawWidth = imageWidth * scale;
  const drawHeight = imageHeight * scale;
  const maxOffsetX = Math.abs(drawWidth - boxWidth) / 2;
  const maxOffsetY = Math.abs(drawHeight - boxHeight) / 2;
  const offsetX = clamp(toNumber(image.cropX, 0) * drawWidth, -maxOffsetX, maxOffsetX);
  const offsetY = clamp(toNumber(image.cropY, 0) * drawHeight, -maxOffsetY, maxOffsetY);

  return {
    centerX: rect.x + rect.w / 2,
    centerY: rect.y + rect.h / 2,
    angle,
    flipX: Boolean(image.flipX),
    flipY: Boolean(image.flipY),
    drawWidth,
    drawHeight,
    offsetX,
    offsetY,
    maxOffsetX,
    maxOffsetY,
    baseScale,
    scale,
    dpi: 25.4 / scale,
  };
};

// Converts a pointer movement on the page into a new crop offset for the photo.
export const applyPanDelta = (image, placement, deltaXmm, deltaYmm) => {
  const cos = Math.cos(-placement.angle);
  const sin = Math.sin(-placement.angle);
  let localX = deltaXmm * cos - deltaYmm * sin;
  let localY = deltaXmm * sin + deltaYmm * cos;

  if (placement.flipX) localX = -localX;
  if (placement.flipY) localY = -localY;

  const offsetX = clamp(placement.offsetX + localX, -placement.maxOffsetX, placement.maxOffsetX);
  const offsetY = clamp(placement.offsetY + localY, -placement.maxOffsetY, placement.maxOffsetY);

  return {
    cropX: offsetX / placement.drawWidth,
    cropY: offsetY / placement.drawHeight,
  };
};

export const getQuality = (dpi) => {
  if (dpi >= 220) return { level: 'great', label: 'Prints sharp' };
  if (dpi >= 150) return { level: 'good', label: 'Prints well' };
  if (dpi >= 100) return { level: 'soft', label: 'May print soft' };
  return { level: 'poor', label: 'Will print blurry' };
};

export const isLowQuality = (dpi) => dpi < 150;

export const hitTestSlot = (sheet, xMm, yMm) =>
  sheet.slots.find((slot) => xMm >= slot.x && xMm <= slot.x + slot.w && yMm >= slot.y && yMm <= slot.y + slot.h) ?? null;
