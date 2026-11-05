export const MM_PER_INCH = 25.4;

export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export const toNumber = (value, fallback) => {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export const inchesToMm = (inches) => inches * MM_PER_INCH;

export const mmToPx = (mm, dpi) => (mm / MM_PER_INCH) * dpi;

export const formatMm = (value) => {
  const rounded = Math.round(Number(value) * 10) / 10;

  if (!Number.isFinite(rounded)) {
    return '0';
  }

  return Number.isInteger(rounded) ? `${rounded}` : rounded.toFixed(1);
};

export const formatSize = (widthMm, heightMm) => `${formatMm(widthMm)} × ${formatMm(heightMm)} mm`;

export const createId = () => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }

  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
};

export const degreesToRadians = (degrees) => (degrees * Math.PI) / 180;

export const normalizeDegrees = (value) => {
  const numeric = toNumber(value, 0) % 360;
  return numeric < 0 ? numeric + 360 : numeric;
};

// Signed angle in (-180, 180], used for the straighten slider.
export const toSignedDegrees = (value) => {
  const normalized = normalizeDegrees(value);
  return normalized > 180 ? normalized - 360 : normalized;
};
