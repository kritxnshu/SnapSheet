import { clamp, inchesToMm, toNumber } from './units';

export const CUSTOM_PAPER = 'Custom';
export const MIN_PAPER_MM = 25;
export const MAX_PAPER_MM = 1000;

export const PAPER_SIZES = {
  A6: { label: 'A6', group: 'ISO', widthMm: 105, heightMm: 148 },
  A5: { label: 'A5', group: 'ISO', widthMm: 148, heightMm: 210 },
  A4: { label: 'A4', group: 'ISO', widthMm: 210, heightMm: 297 },
  A3: { label: 'A3', group: 'ISO', widthMm: 297, heightMm: 420 },
  Letter: { label: 'US Letter', group: 'US', widthMm: 215.9, heightMm: 279.4 },
  Legal: { label: 'US Legal', group: 'US', widthMm: 215.9, heightMm: 355.6 },
  '4x6': { label: '4 × 6 in photo', group: 'Photo paper', widthMm: inchesToMm(4), heightMm: inchesToMm(6) },
  '5x7': { label: '5 × 7 in photo', group: 'Photo paper', widthMm: inchesToMm(5), heightMm: inchesToMm(7) },
  '8x10': { label: '8 × 10 in photo', group: 'Photo paper', widthMm: inchesToMm(8), heightMm: inchesToMm(10) },
  '8x12': { label: '8 × 12 in photo', group: 'Photo paper', widthMm: inchesToMm(8), heightMm: inchesToMm(12) },
  [CUSTOM_PAPER]: { label: 'Custom size', group: 'Custom', widthMm: 210, heightMm: 297 },
};

export const PAPER_GROUPS = ['ISO', 'US', 'Photo paper', 'Custom'];

export const clampPaperMm = (value, fallback) => clamp(toNumber(value, fallback), MIN_PAPER_MM, MAX_PAPER_MM);

export const getPageSizeMm = (paper) => {
  const preset = PAPER_SIZES[paper?.size] ?? PAPER_SIZES.A4;
  const base = paper?.size === CUSTOM_PAPER
    ? {
        widthMm: clampPaperMm(paper.custom?.widthMm, preset.widthMm),
        heightMm: clampPaperMm(paper.custom?.heightMm, preset.heightMm),
      }
    : preset;
  const isLandscape = paper?.orientation === 'landscape';
  const short = Math.min(base.widthMm, base.heightMm);
  const long = Math.max(base.widthMm, base.heightMm);

  if (paper?.size === CUSTOM_PAPER) {
    return isLandscape
      ? { widthMm: base.heightMm, heightMm: base.widthMm }
      : { widthMm: base.widthMm, heightMm: base.heightMm };
  }

  return isLandscape
    ? { widthMm: long, heightMm: short }
    : { widthMm: short, heightMm: long };
};

export const getPaperLabel = (paper) => PAPER_SIZES[paper?.size]?.label ?? 'A4';
