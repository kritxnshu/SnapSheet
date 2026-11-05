import { applyEffectToCanvas, getEffectKey, isIdentityEffect } from './filters';
import { createId } from './units';

// Decoded photos live outside the React document: the document only stores an
// asset id per photo, which keeps undo snapshots and autosave light.

const PREVIEW_MAX_SIDE = 1600;
const THUMB_MAX_SIDE = 320;
const PROCESSED_CACHE_LIMIT = 48;
const IMAGE_EXTENSIONS = /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i;
const HEIC_PATTERN = /\.(heic|heif)$/i;

const assets = new Map();
const processedCache = new Map();
const listeners = new Set();
let version = 0;

const emit = () => {
  version += 1;
  listeners.forEach((listener) => listener());
};

export const subscribeAssets = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const getAssetsVersion = () => version;

export const getAsset = (id) => assets.get(id) ?? null;

export const isImageFile = (file) =>
  Boolean(file) && (file.type?.startsWith('image/') || IMAGE_EXTENSIONS.test(file.name ?? ''));

const isHeic = (file) => /image\/hei[cf]/i.test(file.type ?? '') || HEIC_PATTERN.test(file.name ?? '');

export const createCanvas = (width, height) => {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
};

export const releaseCanvas = (canvas) => {
  if (canvas && canvas.width) {
    canvas.width = 0;
    canvas.height = 0;
  }
};

// <img> decoding applies EXIF orientation in every current browser, so
// naturalWidth/naturalHeight already describe the upright photo.
export const loadImageElement = (blob) =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('decode-failed'));
    };
    image.src = url;
  });

export const drawScaled = (source, maxSide) => {
  const sourceWidth = source.naturalWidth ?? source.width;
  const sourceHeight = source.naturalHeight ?? source.height;
  const ratio = Math.min(1, maxSide / Math.max(sourceWidth, sourceHeight));
  const canvas = createCanvas(sourceWidth * ratio, sourceHeight * ratio);
  const context = canvas.getContext('2d');
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
};

const canvasToBlob = (canvas, type, quality) =>
  new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('encode-failed'))), type, quality);
  });

const decodeWithHeicFallback = async (file) => {
  try {
    return { blob: file, image: await loadImageElement(file) };
  } catch (error) {
    if (!isHeic(file)) {
      throw error;
    }
  }

  const { default: heic2any } = await import('heic2any');
  const converted = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.92 });
  const blob = Array.isArray(converted) ? converted[0] : converted;
  return { blob, image: await loadImageElement(blob) };
};

const buildAsset = async ({ id, blob, name, lastModified, image }) => {
  const preview = drawScaled(image, PREVIEW_MAX_SIDE);
  const thumbCanvas = drawScaled(preview, THUMB_MAX_SIDE);
  const thumbBlob = await canvasToBlob(thumbCanvas, 'image/jpeg', 0.82);
  releaseCanvas(thumbCanvas);

  return {
    id,
    blob,
    name,
    lastModified,
    width: image.naturalWidth,
    height: image.naturalHeight,
    preview,
    thumbUrl: URL.createObjectURL(thumbBlob),
  };
};

const register = (asset) => {
  assets.set(asset.id, asset);
  emit();
  return asset;
};

export const importFile = async (file) => {
  const { blob, image } = await decodeWithHeicFallback(file);
  const name = isHeic(file) && blob !== file ? file.name.replace(HEIC_PATTERN, '.jpg') : file.name;

  return register(await buildAsset({
    id: createId(),
    blob,
    name: name || 'Photo',
    lastModified: file.lastModified ?? Date.now(),
    image,
  }));
};

export const importFiles = async (fileList, onProgress) => {
  const files = Array.from(fileList ?? []).filter(isImageFile);
  const imported = [];
  const failed = [];

  for (let index = 0; index < files.length; index += 1) {
    onProgress?.(index, files.length, files[index].name);

    try {
      imported.push(await importFile(files[index]));
    } catch (error) {
      failed.push({ name: files[index].name, reason: error?.message ?? 'decode-failed' });
    }
  }

  onProgress?.(files.length, files.length);
  return { imported, failed, skipped: Array.from(fileList ?? []).length - files.length };
};

export const importBlob = async (blob, name) => {
  const image = await loadImageElement(blob);
  return register(await buildAsset({ id: createId(), blob, name, lastModified: Date.now(), image }));
};

export const restoreAsset = async (record) => {
  if (assets.has(record.id)) {
    return assets.get(record.id);
  }

  const image = await loadImageElement(record.blob);
  return register(await buildAsset({ ...record, image }));
};

export const decodeFullImage = (asset) => loadImageElement(asset.blob);

// Preview-resolution bitmap with the photo's look applied, cached per look.
export const getProcessedPreview = (asset, params) => {
  if (!asset?.preview) {
    return null;
  }

  if (isIdentityEffect(params)) {
    return asset.preview;
  }

  const key = `${asset.id}|${getEffectKey(params)}`;
  const cached = processedCache.get(key);

  if (cached) {
    processedCache.delete(key);
    processedCache.set(key, cached);
    return cached;
  }

  const canvas = createCanvas(asset.preview.width, asset.preview.height);
  canvas.getContext('2d', { willReadFrequently: true }).drawImage(asset.preview, 0, 0);
  applyEffectToCanvas(canvas, params);
  processedCache.set(key, canvas);

  while (processedCache.size > PROCESSED_CACHE_LIMIT) {
    const oldestKey = processedCache.keys().next().value;
    releaseCanvas(processedCache.get(oldestKey));
    processedCache.delete(oldestKey);
  }

  return canvas;
};
