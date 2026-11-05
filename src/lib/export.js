import { createCanvas, decodeFullImage, getAsset, releaseCanvas } from './assets';
import { applyJpegResolution, applyPngResolution, canvasToBlob } from './dpi-metadata';
import { applyEffectToCanvas, getEffectKey, getEffectParams } from './filters';
import { getPageCount, getPlacement } from './layout';
import { drawSheet } from './render';
import { mmToPx } from './units';

export const EXPORT_QUALITIES = [
  { dpi: 150, label: 'Draft', hint: 'Fast, for checking the layout' },
  { dpi: 300, label: 'Print', hint: 'Photo labs and home printers' },
  { dpi: 600, label: 'Fine', hint: 'Large prints viewed up close' },
];

export const EXPORT_FORMATS = [
  { key: 'pdf', label: 'PDF', extension: 'pdf' },
  { key: 'jpeg', label: 'JPG', extension: 'jpg' },
  { key: 'png', label: 'PNG', extension: 'png' },
];

const isIOS = () =>
  typeof navigator !== 'undefined' &&
  (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

// Browsers refuse very large canvases (iOS caps them near 16.7 megapixels).
const getMaxCanvasArea = () => (isIOS() ? 16_000_000 : 64_000_000);

const yieldToBrowser = () => new Promise((resolve) => setTimeout(resolve, 0));

export const getExportPlan = (page, requestedDpi) => {
  const area = mmToPx(page.widthMm, requestedDpi) * mmToPx(page.heightMm, requestedDpi);
  const maxArea = getMaxCanvasArea();
  const dpi = area > maxArea ? Math.floor(requestedDpi * Math.sqrt(maxArea / area)) : requestedDpi;

  return {
    dpi,
    reduced: dpi < requestedDpi,
    widthPx: Math.round(mmToPx(page.widthMm, dpi)),
    heightPx: Math.round(mmToPx(page.heightMm, dpi)),
  };
};

export const getFileBaseName = (doc) =>
  (doc.name ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'snapsheet';

const ensureFonts = async () => {
  try {
    await document.fonts?.load('500 16px "Instrument Sans Variable"');
  } catch {
    // Captions fall back to the system font.
  }
};

// Decodes each photo at full resolution, sizes it to exactly what the page
// needs at this DPI and applies its look. Copies share one prepared bitmap.
const prepareSources = async (doc, sheet, pageIndex, pxPerMm) => {
  const prepared = new Map();
  const decoded = new Map();
  const sources = new Map();

  for (const slot of sheet.slots) {
    const image = doc.images[pageIndex * sheet.perPage + slot.index];
    const asset = image ? getAsset(image.assetId) : null;

    if (!image || !asset) {
      continue;
    }

    const placement = getPlacement(image, slot.photo, doc.style.fit);
    const targetWidth = Math.max(1, Math.min(asset.width, Math.ceil(placement.drawWidth * pxPerMm)));
    const targetHeight = Math.max(1, Math.round((targetWidth * asset.height) / asset.width));
    const params = getEffectParams(image);
    const key = `${asset.id}|${targetWidth}|${getEffectKey(params)}`;

    if (!prepared.has(key)) {
      if (!decoded.has(asset.id)) {
        decoded.set(asset.id, await decodeFullImage(asset));
      }

      const canvas = createCanvas(targetWidth, targetHeight);
      const context = canvas.getContext('2d', { willReadFrequently: true });
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      context.drawImage(decoded.get(asset.id), 0, 0, targetWidth, targetHeight);
      applyEffectToCanvas(canvas, params);
      prepared.set(key, canvas);
      await yieldToBrowser();
    }

    sources.set(image.id, prepared.get(key));
  }

  return {
    sources,
    release: () => prepared.forEach(releaseCanvas),
  };
};

export const renderPageCanvas = async (doc, sheet, pageIndex, dpi) => {
  await ensureFonts();
  const canvas = createCanvas(mmToPx(sheet.page.widthMm, dpi), mmToPx(sheet.page.heightMm, dpi));
  const pxPerMm = canvas.width / sheet.page.widthMm;
  const { sources, release } = await prepareSources(doc, sheet, pageIndex, pxPerMm);

  drawSheet(canvas.getContext('2d', { alpha: false }), {
    doc,
    sheet,
    pageIndex,
    pxPerMm,
    getSource: (image) => sources.get(image.id) ?? null,
  });

  release();
  return canvas;
};

const encodeCanvas = async (canvas, format, dpi) => {
  const mimeType = format === 'png' ? 'image/png' : 'image/jpeg';
  const blob = await canvasToBlob(canvas, mimeType, format === 'png' ? undefined : 0.94);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return format === 'png' ? applyPngResolution(bytes, dpi) : applyJpegResolution(bytes, dpi);
};

export const exportPdf = async ({ doc, sheet, dpi, compression = 'jpeg', onProgress }) => {
  const plan = getExportPlan(sheet.page, dpi);
  const pageCount = getPageCount(doc.images.length, sheet.perPage);
  const { widthMm, heightMm } = sheet.page;
  const orientation = widthMm > heightMm ? 'landscape' : 'portrait';
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ orientation, unit: 'mm', format: [widthMm, heightMm], compress: true });

  pdf.setProperties({ title: doc.name, creator: 'Snapsheet' });

  for (let pageIndex = 0; pageIndex < pageCount; pageIndex += 1) {
    onProgress?.(pageIndex, pageCount);
    const canvas = await renderPageCanvas(doc, sheet, pageIndex, plan.dpi);

    if (pageIndex > 0) {
      pdf.addPage([widthMm, heightMm], orientation);
    }

    if (compression === 'png') {
      pdf.addImage(canvas, 'PNG', 0, 0, widthMm, heightMm, `page-${pageIndex}`, 'FAST');
    } else {
      const jpeg = await encodeCanvas(canvas, 'jpeg', plan.dpi);
      pdf.addImage(jpeg, 'JPEG', 0, 0, widthMm, heightMm, `page-${pageIndex}`);
    }

    releaseCanvas(canvas);
    await yieldToBrowser();
  }

  onProgress?.(pageCount, pageCount);
  return { blob: pdf.output('blob'), fileName: `${getFileBaseName(doc)}.pdf`, plan, pageCount };
};

export const exportImages = async ({ doc, sheet, dpi, format, onProgress }) => {
  const plan = getExportPlan(sheet.page, dpi);
  const pageCount = getPageCount(doc.images.length, sheet.perPage);
  const extension = format === 'png' ? 'png' : 'jpg';
  const mimeType = format === 'png' ? 'image/png' : 'image/jpeg';
  const baseName = getFileBaseName(doc);
  const files = {};

  for (let pageIndex = 0; pageIndex < pageCount; pageIndex += 1) {
    onProgress?.(pageIndex, pageCount);
    const canvas = await renderPageCanvas(doc, sheet, pageIndex, plan.dpi);
    files[`${baseName}-page-${pageIndex + 1}.${extension}`] = await encodeCanvas(canvas, format, plan.dpi);
    releaseCanvas(canvas);
    await yieldToBrowser();
  }

  onProgress?.(pageCount, pageCount);

  if (pageCount === 1) {
    const [bytes] = Object.values(files);
    return { blob: new Blob([bytes], { type: mimeType }), fileName: `${baseName}.${extension}`, plan, pageCount };
  }

  const { zipSync } = await import('fflate');
  // Images are already compressed, so the archive only stores them.
  const zipped = zipSync(files, { level: 0 });
  return { blob: new Blob([zipped], { type: 'application/zip' }), fileName: `${baseName}.zip`, plan, pageCount };
};

// A single photo at its exact print size, e.g. for online visa forms.
export const exportSinglePhoto = async ({ doc, image, widthMm, heightMm, dpi = 600 }) => {
  const sheet = {
    page: { widthMm, heightMm },
    perPage: 1,
    slots: [{ index: 0, x: 0, y: 0, w: widthMm, h: heightMm, photo: { x: 0, y: 0, w: widthMm, h: heightMm }, caption: null }],
  };
  const photoDoc = {
    ...doc,
    style: { ...doc.style, frame: 'none', captions: 'off', cutGuides: 'none', borderMm: 0, radiusMm: 0 },
    images: [image],
  };
  const canvas = await renderPageCanvas(photoDoc, sheet, 0, dpi);
  const bytes = await encodeCanvas(canvas, 'jpeg', dpi);
  const size = { widthPx: canvas.width, heightPx: canvas.height };
  releaseCanvas(canvas);
  return { blob: new Blob([bytes], { type: 'image/jpeg' }), fileName: `${getFileBaseName(doc)}-photo.jpg`, ...size };
};

export const printSheets = async ({ doc, sheet, dpi = 300, onProgress }) => {
  const plan = getExportPlan(sheet.page, dpi);
  const pageCount = getPageCount(doc.images.length, sheet.perPage);
  const urls = [];

  for (let pageIndex = 0; pageIndex < pageCount; pageIndex += 1) {
    onProgress?.(pageIndex, pageCount);
    const canvas = await renderPageCanvas(doc, sheet, pageIndex, plan.dpi);
    urls.push(URL.createObjectURL(new Blob([await encodeCanvas(canvas, 'jpeg', plan.dpi)], { type: 'image/jpeg' })));
    releaseCanvas(canvas);
    await yieldToBrowser();
  }

  onProgress?.(pageCount, pageCount);

  const { widthMm, heightMm } = sheet.page;
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;';
  iframe.srcdoc = `<!doctype html><html><head><title>${doc.name.replace(/[<>&]/g, '')}</title><style>
    @page { size: ${widthMm}mm ${heightMm}mm; margin: 0; }
    html, body { margin: 0; padding: 0; background: #fff; }
    img { display: block; width: ${widthMm}mm; height: ${heightMm}mm; break-after: page; }
    img:last-child { break-after: auto; }
  </style></head><body>${urls.map((url) => `<img src="${url}" alt="">`).join('')}</body></html>`;

  const cleanup = () => {
    iframe.remove();
    urls.forEach((url) => URL.revokeObjectURL(url));
  };

  await new Promise((resolve) => {
    iframe.onload = resolve;
    document.body.appendChild(iframe);
  });

  const frameWindow = iframe.contentWindow;
  await Promise.all([...frameWindow.document.images].map((img) => img.decode().catch(() => undefined)));
  frameWindow.addEventListener('afterprint', () => setTimeout(cleanup, 500), { once: true });
  setTimeout(cleanup, 10 * 60 * 1000);
  frameWindow.focus();
  frameWindow.print();
  return { plan, pageCount };
};

export const downloadBlob = (blob, fileName) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
};

export const canShareFiles = () => {
  try {
    return typeof navigator !== 'undefined' &&
      Boolean(navigator.canShare?.({ files: [new File([''], 'test.jpg', { type: 'image/jpeg' })] }));
  } catch {
    return false;
  }
};

export const shareBlob = async (blob, fileName, title) => {
  const file = new File([blob], fileName, { type: blob.type });
  await navigator.share({ files: [file], title });
};
