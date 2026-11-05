import { createCanvas, decodeFullImage, drawScaled, releaseCanvas } from './assets';

// Full-resolution working copy of a photo, capped to keep memory reasonable.
export const loadSourceCanvas = async (asset, maxSide = 3200) => {
  const image = await decodeFullImage(asset);
  return drawScaled(image, maxSide);
};

export const rotateCanvas = (source, quarterTurns) => {
  const turns = ((quarterTurns % 4) + 4) % 4;

  if (turns === 0) {
    return source;
  }

  const swap = turns % 2 === 1;
  const canvas = createCanvas(swap ? source.height : source.width, swap ? source.width : source.height);
  const context = canvas.getContext('2d');
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate((turns * Math.PI) / 2);
  context.drawImage(source, -source.width / 2, -source.height / 2);
  return canvas;
};

// Crops and resizes with repeated halving so large reductions stay sharp
// instead of aliasing (a single big drawImage step skips pixels).
export const resample = (source, crop, width, height) => {
  let current = source;
  let region = { ...crop };

  while (region.w / 2 >= width && region.h / 2 >= height) {
    const next = createCanvas(region.w / 2, region.h / 2);
    const context = next.getContext('2d');
    context.imageSmoothingQuality = 'high';
    context.drawImage(current, region.x, region.y, region.w, region.h, 0, 0, next.width, next.height);

    if (current !== source) {
      releaseCanvas(current);
    }

    current = next;
    region = { x: 0, y: 0, w: next.width, h: next.height };
  }

  const output = createCanvas(width, height);
  const context = output.getContext('2d', { willReadFrequently: true });
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(current, region.x, region.y, region.w, region.h, 0, 0, width, height);

  if (current !== source) {
    releaseCanvas(current);
  }

  return output;
};

// Bounding box of the dark marks (ink) on a light page, in source pixels.
export const findInkBounds = (source) => {
  const probe = drawScaled(source, 600);
  const { data, width, height } = probe.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, probe.width, probe.height);
  const histogram = new Uint32Array(256);
  const luma = new Uint8Array(width * height);

  for (let index = 0; index < luma.length; index += 1) {
    const value = Math.round(0.299 * data[index * 4] + 0.587 * data[index * 4 + 1] + 0.114 * data[index * 4 + 2]);
    luma[index] = value;
    histogram[value] += 1;
  }

  let sum = 0;
  let paper = 255;

  for (let value = 0; value < 256; value += 1) {
    sum += histogram[value];

    if (sum >= luma.length * 0.5) {
      paper = value;
      break;
    }
  }

  const threshold = paper - 60;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (luma[y * width + x] < threshold) {
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }
    }
  }

  releaseCanvas(probe);

  if (maxX < 0) {
    return null;
  }

  const ratio = source.width / width;
  return { x: minX * ratio, y: minY * ratio, w: (maxX - minX + 1) * ratio, h: (maxY - minY + 1) * ratio };
};
