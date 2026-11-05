import { getPlacement } from './layout';
import { estimateHead } from './passport';
import { toSignedDegrees } from './units';

// Automatic checks for an ID photo. Each result is pass, warn or fail with a
// short explanation. They catch the common reasons photos get rejected; they
// can't judge expression, glasses glare or whether eyes are open.

// Maps a point in source pixels to millimetres inside the photo frame.
export const mapToFrame = (point, image, placement) => {
  const local = {
    x: (point.x - image.width / 2) * placement.scale + placement.offsetX,
    y: (point.y - image.height / 2) * placement.scale + placement.offsetY,
  };

  if (placement.flipX) local.x = -local.x;
  if (placement.flipY) local.y = -local.y;

  const cos = Math.cos(placement.angle);
  const sin = Math.sin(placement.angle);
  return {
    x: placement.centerX + local.x * cos - local.y * sin,
    y: placement.centerY + local.x * sin + local.y * cos,
  };
};

export const getHeadGeometry = (face, image, frame) => {
  const estimate = estimateHead(face);
  const placement = getPlacement(image, { x: 0, y: 0, w: frame.w, h: frame.h }, 'cover');
  const crown = mapToFrame(estimate.crown, image, placement);
  const eyes = mapToFrame(estimate.eyes, image, placement);
  const headMm = estimate.head * placement.scale;
  const chin = { x: eyes.x + (eyes.x - crown.x), y: eyes.y + (eyes.y - crown.y) };
  const tilt = toSignedDegrees(estimate.rollDegrees + (image.flipX !== image.flipY ? -1 : 1) * toSignedDegrees(image.rotation ?? 0));

  return { headMm, crown, eyes, chin, tilt, dpi: placement.dpi };
};

const luminance = (data, index) => (0.2126 * data[index] + 0.7152 * data[index + 1] + 0.0722 * data[index + 2]) / 255;

const regionStats = (pixels, include) => {
  const { data, width, height } = pixels;
  let count = 0;
  let sum = 0;
  let sumSquares = 0;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!include(x, y)) continue;
      const value = luminance(data, (y * width + x) * 4);
      count += 1;
      sum += value;
      sumSquares += value * value;
    }
  }

  if (!count) {
    return null;
  }

  const mean = sum / count;
  return { mean, std: Math.sqrt(Math.max(0, sumSquares / count - mean * mean)), count };
};

// `pixels` is the framed photo rendered at `pxPerMm` (ImageData-like).
export const runPhotoChecks = ({ face, image, frame, preset, backgroundReplaced, pixels, pxPerMm }) => {
  if (!face) {
    return [{ key: 'face', status: 'fail', label: 'Face', detail: 'No face found. Use a front-facing photo with the whole head visible.' }];
  }

  const geometry = getHeadGeometry(face, image, frame);
  const results = [{ key: 'face', status: 'pass', label: 'Face', detail: 'One face found, looking at the camera.' }];
  const range = preset.headMm ?? [preset.head.ratio * frame.h * 0.92, preset.head.ratio * frame.h * 1.08];
  const head = geometry.headMm;
  const headStatus = head >= range[0] && head <= range[1]
    ? 'pass'
    : head >= range[0] - 1.5 && head <= range[1] + 1.5 ? 'warn' : 'fail';

  results.push({
    key: 'head-size',
    status: headStatus,
    label: 'Head size',
    detail: `About ${head.toFixed(1)} mm from chin to crown; ${range[0].toFixed(0)} to ${range[1].toFixed(0)} mm expected.`,
  });

  const offCenter = Math.abs(geometry.eyes.x - frame.w / 2);
  const inside = geometry.crown.y > 0.5 && geometry.chin.y < frame.h - 0.5;
  results.push({
    key: 'position',
    status: !inside ? 'fail' : offCenter <= frame.w * 0.04 ? 'pass' : offCenter <= frame.w * 0.08 ? 'warn' : 'fail',
    label: 'Position',
    detail: !inside
      ? 'Part of the head is outside the frame. Zoom out or move the photo.'
      : offCenter <= frame.w * 0.04 ? 'Head is centred with space above it.' : 'Head is off-centre. Drag the photo to centre it.',
  });

  const tilt = Math.abs(geometry.tilt);
  results.push({
    key: 'tilt',
    status: tilt <= 2.5 ? 'pass' : tilt <= 5 ? 'warn' : 'fail',
    label: 'Head straight',
    detail: tilt <= 2.5 ? 'Eyes are level.' : `Head is tilted about ${tilt.toFixed(0)}°. Use Auto-align or Straighten.`,
  });

  if (pixels) {
    const toPx = (mm) => mm * pxPerMm;
    const crownY = toPx(geometry.crown.y);
    const eyesY = toPx(geometry.eyes.y);
    const halfHead = toPx(geometry.headMm * 0.5);
    const eyesX = toPx(geometry.eyes.x);
    const background = regionStats(pixels, (x, y) =>
      (y < crownY - toPx(1)) || (y < eyesY && (x < eyesX - halfHead * 1.15 || x > eyesX + halfHead * 1.15)));

    if (backgroundReplaced) {
      results.push({ key: 'background', status: 'pass', label: 'Background', detail: 'Replaced with a plain colour.' });
    } else if (background) {
      const plain = background.std <= 0.06 && background.mean >= 0.75;
      const close = background.std <= 0.12 && background.mean >= 0.6;
      results.push({
        key: 'background',
        status: plain ? 'pass' : close ? 'warn' : 'fail',
        label: 'Background',
        detail: plain ? 'Plain and light.' : 'Busy or dark. Choose White under Background to replace it.',
      });
    }

    const faceStats = regionStats(pixels, (x, y) =>
      Math.abs(x - eyesX) < halfHead * 0.55 && y > eyesY - halfHead * 0.15 && y < eyesY + halfHead * 0.5);

    if (faceStats) {
      const status = faceStats.mean < 0.25 || faceStats.mean > 0.9 ? 'fail' : faceStats.mean < 0.33 || faceStats.mean > 0.82 ? 'warn' : 'pass';
      results.push({
        key: 'exposure',
        status,
        label: 'Lighting',
        detail: status === 'pass' ? 'Face is evenly exposed.' : faceStats.mean < 0.5 ? 'Face looks dark. Raise Brightness or retake in daylight.' : 'Face looks too bright. Lower Brightness.',
      });
    }
  }

  results.push({
    key: 'resolution',
    status: geometry.dpi >= 300 ? 'pass' : geometry.dpi >= 200 ? 'warn' : 'fail',
    label: 'Sharpness',
    detail: geometry.dpi >= 300
      ? `About ${Math.round(geometry.dpi)} DPI at print size.`
      : `Only about ${Math.round(geometry.dpi)} DPI at print size. Use a higher-resolution photo.`,
  });

  return results;
};

export const summarizeChecks = (results) => {
  if (results.some((result) => result.status === 'fail')) return 'fail';
  if (results.some((result) => result.status === 'warn')) return 'warn';
  return 'pass';
};
