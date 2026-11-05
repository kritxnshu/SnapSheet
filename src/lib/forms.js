// Photo and signature specs for Indian exam and government forms. Published
// numbers differ between notices and coaching sites, so these are the commonly
// published values and the UI lets people edit every number.

export const KB = 1024;

export const FORM_PRESETS = [
  {
    key: 'ssc',
    label: 'SSC (CGL, CHSL, MTS, GD)',
    items: {
      photo: { widthPx: 276, heightPx: 354, minKB: 20, maxKB: 50, note: '3.5 × 4.5 cm, JPG' },
      signature: { widthPx: 316, heightPx: 158, minKB: 10, maxKB: 20, note: '4 × 2 cm, JPG' },
    },
  },
  {
    key: 'ibps',
    label: 'IBPS and SBI (PO, Clerk, RRB)',
    items: {
      photo: { widthPx: 200, heightPx: 230, minKB: 20, maxKB: 50 },
      signature: { widthPx: 140, heightPx: 60, minKB: 10, maxKB: 20 },
      thumb: { widthPx: 240, heightPx: 240, minKB: 20, maxKB: 50 },
      declaration: { widthPx: 800, heightPx: 400, minKB: 50, maxKB: 100 },
    },
  },
  {
    key: 'upsc',
    label: 'UPSC',
    items: {
      photo: { widthPx: 350, heightPx: 350, minKB: 20, maxKB: 200 },
      signature: { widthPx: 350, heightPx: 150, minKB: 20, maxKB: 100 },
    },
  },
  {
    key: 'neet',
    label: 'NEET UG (NTA)',
    items: {
      photo: { widthPx: 276, heightPx: 354, minKB: 10, maxKB: 200, note: 'Passport size' },
      postcard: { widthPx: 1200, heightPx: 1800, minKB: 10, maxKB: 200, note: '4 × 6 in' },
      signature: { widthPx: 316, heightPx: 158, minKB: 4, maxKB: 30 },
    },
  },
  {
    key: 'pan',
    label: 'PAN card (Protean / NSDL)',
    items: {
      photo: { widthPx: 197, heightPx: 276, minKB: 4, maxKB: 50, note: '2.5 × 3.5 cm' },
      signature: { widthPx: 354, heightPx: 157, minKB: 4, maxKB: 50, note: '4.5 × 2 cm' },
    },
  },
  {
    key: 'custom',
    label: 'Custom size',
    items: {
      photo: { widthPx: 300, heightPx: 400, minKB: 10, maxKB: 100 },
      signature: { widthPx: 300, heightPx: 120, minKB: 5, maxKB: 50 },
    },
  },
];

export const ITEM_LABELS = {
  photo: 'Photo',
  signature: 'Signature',
  thumb: 'Thumb impression',
  declaration: 'Handwritten declaration',
  postcard: 'Postcard-size photo',
};

// Items whose source is ink on paper and benefits from cleanup.
export const INK_ITEMS = new Set(['signature', 'thumb', 'declaration']);

export const getFormPreset = (key) => FORM_PRESETS.find((preset) => preset.key === key) ?? FORM_PRESETS[0];

export const formatKB = (bytes) => `${(bytes / KB).toFixed(bytes < 10 * KB ? 1 : 0)} KB`;

// Pads a JPEG up to `targetBytes` with comment (COM) segments placed right after
// the start-of-image marker. Decoders skip comments, so the picture is
// unchanged; it only satisfies portals that reject files below a minimum size.
export const padJpeg = (bytes, targetBytes) => {
  if (bytes.length >= targetBytes || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return bytes;
  }

  const segments = [];
  let missing = targetBytes - bytes.length;

  while (missing > 0) {
    const payload = Math.min(65533, Math.max(1, missing - 4));
    const segment = new Uint8Array(payload + 4);
    segment[0] = 0xff;
    segment[1] = 0xfe;
    segment[2] = ((payload + 2) >> 8) & 0xff;
    segment[3] = (payload + 2) & 0xff;
    segment.fill(0x20, 4);
    segments.push(segment);
    missing -= segment.length;
  }

  const total = bytes.length + segments.reduce((sum, segment) => sum + segment.length, 0);
  const output = new Uint8Array(total);
  output.set(bytes.subarray(0, 2), 0);
  let offset = 2;
  segments.forEach((segment) => {
    output.set(segment, offset);
    offset += segment.length;
  });
  output.set(bytes.subarray(2), offset);
  return output;
};

// Finds the highest JPEG quality that fits under the maximum, then pads up to
// the minimum if the image is too small. `encode(quality)` returns bytes.
export const fitToSizeRange = async (encode, { minBytes, maxBytes }) => {
  const best = await encode(0.95);

  if (best.length <= maxBytes) {
    if (best.length >= minBytes) {
      return { bytes: best, quality: 0.95, padded: false };
    }

    const target = Math.min(maxBytes, minBytes + 512);
    return { bytes: padJpeg(best, target), quality: 0.95, padded: true };
  }

  let low = 0.05;
  let high = 0.95;
  let fitting = null;

  for (let step = 0; step < 9; step += 1) {
    const quality = (low + high) / 2;
    const bytes = await encode(quality);

    if (bytes.length <= maxBytes) {
      fitting = { bytes, quality };
      low = quality;
    } else {
      high = quality;
    }
  }

  if (!fitting) {
    const smallest = await encode(0.05);

    if (smallest.length > maxBytes) {
      return { bytes: smallest, quality: 0.05, padded: false, tooLarge: true };
    }

    fitting = { bytes: smallest, quality: 0.05 };
  }

  if (fitting.bytes.length < minBytes) {
    return { bytes: padJpeg(fitting.bytes, Math.min(maxBytes, minBytes + 512)), quality: fitting.quality, padded: true };
  }

  return { ...fitting, padded: false };
};

// Turns a phone photo of a signature into dark ink on clean white paper.
// Paper and ink levels come from the image's own brightness percentiles.
export const cleanInk = (data, { strength = 1, inkColor = 'black' } = {}) => {
  const histogram = new Uint32Array(256);
  const luma = new Uint8Array(data.length / 4);

  for (let index = 0, pixel = 0; index < data.length; index += 4, pixel += 1) {
    const value = Math.round(0.299 * data[index] + 0.587 * data[index + 1] + 0.114 * data[index + 2]);
    luma[pixel] = value;
    histogram[value] += 1;
  }

  const percentile = (fraction) => {
    const target = luma.length * fraction;
    let sum = 0;

    for (let value = 0; value < 256; value += 1) {
      sum += histogram[value];

      if (sum >= target) {
        return value;
      }
    }

    return 255;
  };

  const paper = percentile(0.6);
  const ink = Math.min(percentile(0.02), paper - 30);
  const white = paper - (paper - ink) * 0.18 * strength;
  const black = ink + (paper - ink) * 0.12 * strength;
  const tint = inkColor === 'blue' ? [16, 38, 140] : [0, 0, 0];

  for (let index = 0, pixel = 0; index < data.length; index += 4, pixel += 1) {
    const t = Math.min(1, Math.max(0, (luma[pixel] - black) / Math.max(1, white - black)));
    // Ease the ramp so ink stays solid and paper goes fully white.
    const eased = t * t * (3 - 2 * t);

    if (inkColor === 'original') {
      // Keep the ink's own colour; push the paper to white.
      data[index] += (255 - data[index]) * eased;
      data[index + 1] += (255 - data[index + 1]) * eased;
      data[index + 2] += (255 - data[index + 2]) * eased;
    } else {
      data[index] = tint[0] + (255 - tint[0]) * eased;
      data[index + 1] = tint[1] + (255 - tint[1]) * eased;
      data[index + 2] = tint[2] + (255 - tint[2]) * eased;
    }
  }

  return data;
};
