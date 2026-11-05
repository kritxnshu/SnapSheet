// Photo looks are expressed as one 3x4 colour matrix (RGB rows plus offset),
// applied with plain pixel math so preview and print match in every browser.

export const ADJUSTMENT_KEYS = ['brightness', 'contrast', 'saturation', 'warmth'];

export const FILTER_PRESETS = [
  { key: 'none', label: 'Original', params: {} },
  { key: 'vivid', label: 'Vivid', params: { brightness: 0.03, contrast: 0.14, saturation: 0.35 } },
  { key: 'warm', label: 'Warm', params: { brightness: 0.03, saturation: 0.08, warmth: 0.5 } },
  { key: 'cool', label: 'Cool', params: { contrast: 0.04, warmth: -0.5 } },
  { key: 'mono', label: 'Mono', params: { contrast: 0.14, saturation: -1 } },
  { key: 'noir', label: 'Noir', params: { brightness: -0.05, contrast: 0.45, saturation: -1 } },
  { key: 'sepia', label: 'Sepia', params: { brightness: 0.04, contrast: -0.02, sepia: 0.85 } },
  { key: 'vintage', label: 'Vintage', params: { saturation: -0.2, warmth: 0.15, sepia: 0.25, fade: 0.35 } },
  { key: 'fade', label: 'Fade', params: { contrast: -0.1, saturation: -0.15, fade: 0.5 } },
  { key: 'dramatic', label: 'Dramatic', params: { brightness: -0.06, contrast: 0.4, saturation: -0.2 } },
];

const LUMA = [0.2126, 0.7152, 0.0722];
const SEPIA = [
  [0.393, 0.769, 0.189],
  [0.349, 0.686, 0.168],
  [0.272, 0.534, 0.131],
];

export const getFilterPreset = (key) => FILTER_PRESETS.find((preset) => preset.key === key) ?? FILTER_PRESETS[0];

const clampUnit = (value) => Math.max(-1, Math.min(1, Number(value) || 0));

export const getEffectParams = (image, presetKey = image?.filter) => {
  const preset = getFilterPreset(presetKey).params;

  return {
    brightness: clampUnit((preset.brightness ?? 0) + (image?.brightness ?? 0)),
    contrast: clampUnit((preset.contrast ?? 0) + (image?.contrast ?? 0)),
    saturation: clampUnit((preset.saturation ?? 0) + (image?.saturation ?? 0)),
    warmth: clampUnit((preset.warmth ?? 0) + (image?.warmth ?? 0)),
    sepia: Math.max(0, Math.min(1, preset.sepia ?? 0)),
    fade: Math.max(0, Math.min(1, preset.fade ?? 0)),
  };
};

export const getEffectKey = (params) =>
  ['brightness', 'contrast', 'saturation', 'warmth', 'sepia', 'fade']
    .map((key) => Math.round((params[key] ?? 0) * 1000))
    .join(',');

export const isIdentityEffect = (params) => getEffectKey(params) === '0,0,0,0,0,0';

const identity = () => [
  [1, 0, 0, 0],
  [0, 1, 0, 0],
  [0, 0, 1, 0],
];

const linear = (rows) => rows.map((row) => [...row, 0]);

// Returns the matrix for "apply `first`, then `second`".
const compose = (first, second) =>
  second.map((row) => {
    const result = [0, 0, 0, row[3]];

    for (let column = 0; column < 3; column += 1) {
      result[column] = row[0] * first[0][column] + row[1] * first[1][column] + row[2] * first[2][column];
    }

    result[3] += row[0] * first[0][3] + row[1] * first[1][3] + row[2] * first[2][3];
    return result;
  });

const diagonal = (r, g, b, offset = 0) => [
  [r, 0, 0, offset],
  [0, g, 0, offset],
  [0, 0, b, offset],
];

export const buildColorMatrix = (params) => {
  let matrix = identity();

  if (params.sepia > 0) {
    const amount = params.sepia;
    matrix = compose(matrix, linear(SEPIA.map((row, rowIndex) =>
      row.map((value, column) => (rowIndex === column ? 1 - amount : 0) + value * amount))));
  }

  if (params.saturation !== 0) {
    const s = 1 + params.saturation;
    matrix = compose(matrix, linear([0, 1, 2].map((rowIndex) =>
      LUMA.map((weight, column) => weight * (1 - s) + (rowIndex === column ? s : 0)))));
  }

  if (params.warmth !== 0) {
    const w = params.warmth;
    matrix = compose(matrix, diagonal(1 + 0.1 * w, 1 + 0.012 * w, 1 - 0.13 * w));
  }

  if (params.brightness !== 0) {
    const f = 1 + params.brightness * 0.5;
    matrix = compose(matrix, diagonal(f, f, f));
  }

  if (params.contrast !== 0) {
    const k = 1 + params.contrast * 0.75;
    matrix = compose(matrix, diagonal(k, k, k, 127.5 * (1 - k)));
  }

  if (params.fade > 0) {
    const scale = 1 - 0.22 * params.fade;
    matrix = compose(matrix, diagonal(scale, scale, scale, 255 * 0.12 * params.fade));
  }

  return matrix.flat();
};

// Mutates the RGBA buffer in place. Uint8ClampedArray clamps for us.
export const applyColorMatrix = (data, m) => {
  for (let index = 0; index < data.length; index += 4) {
    const r = data[index];
    const g = data[index + 1];
    const b = data[index + 2];

    data[index] = m[0] * r + m[1] * g + m[2] * b + m[3];
    data[index + 1] = m[4] * r + m[5] * g + m[6] * b + m[7];
    data[index + 2] = m[8] * r + m[9] * g + m[10] * b + m[11];
  }

  return data;
};

export const applyEffectToCanvas = (canvas, params) => {
  if (isIdentityEffect(params)) {
    return canvas;
  }

  const context = canvas.getContext('2d', { willReadFrequently: true });
  const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
  applyColorMatrix(imageData.data, buildColorMatrix(params));
  context.putImageData(imageData, 0, 0);
  return canvas;
};
