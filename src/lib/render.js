import { getPlacement } from './layout';

// One renderer for both the on-screen preview and the exported file, so what
// you see is exactly what prints. All geometry is in millimetres; `pxPerMm`
// maps it to canvas pixels.

const CAPTION_FONT = '"Instrument Sans Variable", ui-sans-serif, system-ui, sans-serif';
const EMPTY_FILL = '#f1f2f4';
const EMPTY_STROKE = '#c5c8cf';
const LOADING_FILL = '#e4e6ea';
const GUIDE_COLOR = '#2a2c33';
const LINE_COLOR = '#9ea2ab';

const roundedRect = (context, rect, radius) => {
  const r = Math.max(0, Math.min(radius, rect.w / 2, rect.h / 2));
  context.beginPath();

  if (r <= 0.01) {
    context.rect(rect.x, rect.y, rect.w, rect.h);
    return;
  }

  context.moveTo(rect.x + r, rect.y);
  context.arcTo(rect.x + rect.w, rect.y, rect.x + rect.w, rect.y + rect.h, r);
  context.arcTo(rect.x + rect.w, rect.y + rect.h, rect.x, rect.y + rect.h, r);
  context.arcTo(rect.x, rect.y + rect.h, rect.x, rect.y, r);
  context.arcTo(rect.x, rect.y, rect.x + rect.w, rect.y, r);
  context.closePath();
};

const relativeLuminance = (hex) => {
  const value = /^#?([0-9a-f]{6})$/i.exec(hex ?? '')?.[1];

  if (!value) {
    return 1;
  }

  const [r, g, b] = [0, 2, 4].map((offset) => Number.parseInt(value.slice(offset, offset + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export const getCaptionText = (image, style) => {
  if (style.captions === 'filename') {
    return (image.name ?? '').replace(/\.[a-z0-9]+$/i, '');
  }

  if (style.captions === 'custom') {
    return image.caption ?? '';
  }

  return '';
};

const drawImageInto = (context, image, rect, fit, source) => {
  const placement = getPlacement(image, rect, fit);
  context.translate(placement.centerX, placement.centerY);
  context.rotate(placement.angle);
  context.scale(placement.flipX ? -1 : 1, placement.flipY ? -1 : 1);
  context.drawImage(
    source,
    -placement.drawWidth / 2 + placement.offsetX,
    -placement.drawHeight / 2 + placement.offsetY,
    placement.drawWidth,
    placement.drawHeight,
  );
};

const drawPhoto = (context, image, rect, style, source, alpha = 1) => {
  context.save();
  context.globalAlpha = alpha;
  roundedRect(context, rect, style.radiusMm ?? 0);
  context.clip();

  if (!source) {
    context.fillStyle = LOADING_FILL;
    context.fill();
  } else {
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    drawImageInto(context, image, rect, style.fit, source);
  }

  context.restore();

  const border = Number(style.borderMm) || 0;

  if (border > 0) {
    context.save();
    context.globalAlpha = alpha;
    const inset = border / 2;
    roundedRect(
      context,
      { x: rect.x + inset, y: rect.y + inset, w: rect.w - border, h: rect.h - border },
      Math.max(0, (style.radiusMm ?? 0) - inset),
    );
    context.lineWidth = border;
    context.strokeStyle = style.borderColor ?? '#ffffff';
    context.stroke();
    context.restore();
  }
};

const fitText = (context, text, maxWidth) => {
  if (context.measureText(text).width <= maxWidth) {
    return text;
  }

  let end = text.length;

  while (end > 1 && context.measureText(`${text.slice(0, end)}…`).width > maxWidth) {
    end -= 1;
  }

  return `${text.slice(0, end)}…`;
};

const drawCaption = (context, text, slot, style, pxPerMm, onFrame) => {
  if (!text || !slot.caption || slot.caption.h <= 0) {
    return;
  }

  const sizePx = (Number(style.captionSizeMm) || 3.2) * pxPerMm;
  const area = slot.caption;
  const background = onFrame || area.inside ? '#ffffff' : style.background;

  if (area.inside) {
    // A white strip across the bottom of the photo, as photo studios print names.
    context.save();
    roundedRect(context, slot.photo, style.radiusMm ?? 0);
    context.clip();
    context.fillStyle = '#ffffff';
    context.fillRect(area.x, area.y, area.w, area.h);
    context.restore();
  }

  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.font = `500 ${sizePx}px ${CAPTION_FONT}`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = relativeLuminance(background) < 0.45 ? '#f4f4f5' : '#1f2025';
  context.fillText(
    fitText(context, text, area.w * pxPerMm * 0.94),
    (area.x + area.w / 2) * pxPerMm,
    (area.y + area.h / 2) * pxPerMm,
  );
  context.restore();
};

// Repeated diagonal text across a photo, e.g. "For bank KYC only" on ID copies,
// so a copy can't be reused for another purpose.
const drawWatermark = (context, rect, style, pxPerMm) => {
  const text = style.watermark?.trim();

  if (!text) {
    return;
  }

  const left = rect.x * pxPerMm;
  const top = rect.y * pxPerMm;
  const width = rect.w * pxPerMm;
  const height = rect.h * pxPerMm;
  const size = Math.max(2.2, Math.min(rect.w, rect.h) * 0.075) * pxPerMm;
  const opacity = Math.min(0.8, Math.max(0.1, Number(style.watermarkOpacity) || 0.35));

  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.beginPath();
  context.rect(left, top, width, height);
  context.clip();
  context.translate(left + width / 2, top + height / 2);
  context.rotate(-Math.PI / 7);
  context.font = `600 ${size}px ${CAPTION_FONT}`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.lineJoin = 'round';
  context.lineWidth = Math.max(1, size * 0.08);
  context.strokeStyle = `rgba(255, 255, 255, ${opacity * 0.7})`;
  context.fillStyle = `rgba(28, 30, 36, ${opacity})`;

  const lineGap = size * 3.2;
  const reach = Math.hypot(width, height) / 2 + lineGap;
  const textWidth = context.measureText(text).width + size * 3;

  for (let y = -reach; y <= reach; y += lineGap) {
    const shift = (Math.round(y / lineGap) % 2) * (textWidth / 2);

    for (let x = -reach - textWidth; x <= reach + textWidth; x += textWidth) {
      context.strokeText(text, x + shift, y);
      context.fillText(text, x + shift, y);
    }
  }

  context.restore();
};

const uniqueSorted = (values) =>
  [...new Set(values.map((value) => Math.round(value * 100) / 100))].sort((a, b) => a - b);

const drawCutGuides = (context, sheet, slots, mode) => {
  if (!slots.length || mode === 'none') {
    return;
  }

  context.save();

  if (mode === 'lines') {
    context.strokeStyle = LINE_COLOR;
    context.lineWidth = 0.12;
    slots.forEach((slot) => context.strokeRect(slot.x, slot.y, slot.w, slot.h));
    context.restore();
    return;
  }

  const xs = uniqueSorted(slots.flatMap((slot) => [slot.x, slot.x + slot.w]));
  const ys = uniqueSorted(slots.flatMap((slot) => [slot.y, slot.y + slot.h]));
  const left = Math.min(...slots.map((slot) => slot.x));
  const top = Math.min(...slots.map((slot) => slot.y));
  const right = Math.max(...slots.map((slot) => slot.x + slot.w));
  const bottom = Math.max(...slots.map((slot) => slot.y + slot.h));
  const { widthMm, heightMm } = sheet.page;
  const offset = 1;

  context.strokeStyle = GUIDE_COLOR;
  context.lineWidth = 0.15;
  context.beginPath();

  const tick = (space, draw) => {
    const length = Math.min(5, space - offset - 0.5);

    if (length >= 1) {
      draw(length);
    }
  };

  xs.forEach((x) => {
    tick(top, (length) => {
      context.moveTo(x, top - offset);
      context.lineTo(x, top - offset - length);
    });
    tick(heightMm - bottom, (length) => {
      context.moveTo(x, bottom + offset);
      context.lineTo(x, bottom + offset + length);
    });
  });

  ys.forEach((y) => {
    tick(left, (length) => {
      context.moveTo(left - offset, y);
      context.lineTo(left - offset - length, y);
    });
    tick(widthMm - right, (length) => {
      context.moveTo(right + offset, y);
      context.lineTo(right + offset + length, y);
    });
  });

  context.stroke();
  context.restore();
};

export const drawSheet = (context, {
  doc,
  sheet,
  pageIndex = 0,
  pxPerMm,
  getSource,
  preview = false,
  cropImageId = null,
  dimImageId = null,
}) => {
  const { style } = doc;
  const { widthMm, heightMm } = sheet.page;
  const filled = [];
  let cropTarget = null;

  context.save();
  context.setTransform(pxPerMm, 0, 0, pxPerMm, 0, 0);
  context.fillStyle = style.background ?? '#ffffff';
  context.fillRect(0, 0, widthMm, heightMm);

  sheet.slots.forEach((slot) => {
    const image = doc.images[pageIndex * sheet.perPage + slot.index];
    const isPolaroid = style.frame === 'polaroid';

    if (!image && !preview) {
      return;
    }

    if (isPolaroid) {
      context.fillStyle = '#ffffff';
      context.fillRect(slot.x, slot.y, slot.w, slot.h);

      if (relativeLuminance(style.background) > 0.92) {
        context.strokeStyle = '#e3e4e8';
        context.lineWidth = 0.1;
        context.strokeRect(slot.x, slot.y, slot.w, slot.h);
      }
    }

    if (!image) {
      context.save();
      roundedRect(context, slot.photo, style.radiusMm ?? 0);
      context.fillStyle = EMPTY_FILL;
      context.fill();
      context.setLineDash([1.6, 1.2]);
      context.lineWidth = 0.25;
      context.strokeStyle = EMPTY_STROKE;
      context.stroke();
      context.restore();
      return;
    }

    filled.push(slot);
    const source = getSource(image);
    drawPhoto(context, image, slot.photo, style, source, image.id === dimImageId ? 0.35 : 1);
    drawWatermark(context, slot.photo, style, pxPerMm);
    drawCaption(context, getCaptionText(image, style), slot, style, pxPerMm, isPolaroid);

    if (image.id === cropImageId && source) {
      cropTarget = { image, slot, source };
    }
  });

  drawCutGuides(context, sheet, preview ? sheet.slots : filled, style.cutGuides);

  if (preview && cropTarget) {
    // Show the part of the photo that falls outside its frame while repositioning.
    context.save();
    context.globalAlpha = 0.3;
    drawImageInto(context, cropTarget.image, cropTarget.slot.photo, style.fit, cropTarget.source);
    context.restore();
    drawPhoto(context, cropTarget.image, cropTarget.slot.photo, style, cropTarget.source);
  }

  context.restore();
};
