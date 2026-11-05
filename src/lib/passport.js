import { getPlacement, ZOOM_MAX } from './layout';
import { clamp, degreesToRadians, inchesToMm, normalizeDegrees } from './units';

// ID photo sizes. `headMm` is the published chin-to-crown range where one is
// widely documented; `head.ratio` and `head.top` place the head inside the
// frame (share of height). Authorities change rules, so the UI always asks
// people to check the latest requirements.
const preset = (key, country, label, widthMm, heightMm, headMm, top = 0.09) => {
  const headHeight = headMm ? (headMm[0] + headMm[1]) / 2 : heightMm * 0.7;

  return {
    key,
    country,
    label,
    widthMm,
    heightMm,
    headMm: headMm ?? null,
    headGuide: headMm ? `Head ${headMm[0]} to ${headMm[1]} mm, chin to crown` : 'Head fills about 70% of the height',
    head: { ratio: headHeight / heightMm, top },
  };
};

export const PASSPORT_PRESETS = [
  preset('35x45', 'India', 'Passport-size photo for forms and exams', 35, 45, [32, 36]),
  preset('in-visa', 'India', 'Visa and OCI, 2 \u00D7 2 in', inchesToMm(2), inchesToMm(2), [25, 35], 0.08),
  preset('20x25', 'India', 'Stamp-size photo', 20, 25, null, 0.1),
  preset('2x2in', 'United States', 'Passport and visa, 2 \u00D7 2 in', inchesToMm(2), inchesToMm(2), [25, 35], 0.08),
  preset('uk', 'United Kingdom', 'Passport and visa', 35, 45, [29, 34], 0.1),
  preset('schengen', 'Schengen area', 'Visa', 35, 45, [32, 36]),
  preset('50x70', 'Canada', 'Passport', 50, 70, [31, 36], 0.16),
  preset('au', 'Australia', 'Passport', 35, 45, [32, 36]),
  preset('33x48', 'China', 'Visa', 33, 48, [28, 33], 0.08),
  preset('jp', 'Japan', 'Passport', 35, 45, [32, 36]),
  preset('my', 'Malaysia', 'Passport', 35, 50, null),
  preset('pk', 'Pakistan', 'Passport', 35, 45, null),
  preset('sg', 'Singapore', 'Passport', 35, 45, null),
];

export const CUSTOM_PRESET_KEY = 'custom';

export const createCustomPreset = (widthMm, heightMm) =>
  ({ ...preset(CUSTOM_PRESET_KEY, 'Other', 'Custom size', widthMm, heightMm, null, 0.1) });

export const BACKGROUNDS = [
  { key: 'original', label: 'Original', color: null },
  { key: 'white', label: 'White', color: '#ffffff' },
  { key: 'offwhite', label: 'Off-white', color: '#f2f1ed' },
  { key: 'blue', label: 'Light blue', color: '#d6e6f5' },
  { key: 'grey', label: 'Light grey', color: '#e3e4e6' },
];

export const SHEET_PAPERS = [
  { size: '4x6', label: '4 × 6 in photo paper' },
  { size: 'A4', label: 'A4' },
  { size: 'Letter', label: 'US Letter' },
  { size: 'A5', label: 'A5' },
];

export const getPassportPreset = (key) => PASSPORT_PRESETS.find((option) => option.key === key) ?? PASSPORT_PRESETS[0];

const midpoint = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

// Estimates chin-to-crown height and the crown position from MediaPipe's face
// keypoints (eyes, nose, mouth). The eyes sit roughly halfway down the head.
export const estimateHead = (face) => {
  const [first, second, , mouth] = face.keypoints;
  const [leftInImage, rightInImage] = first.x <= second.x ? [first, second] : [second, first];
  const eyes = midpoint(leftInImage, rightInImage);
  let roll = Math.atan2(rightInImage.y - leftInImage.y, rightInImage.x - leftInImage.x);

  if (Math.abs(roll) > degreesToRadians(20)) {
    roll = 0;
  }

  const eyeToMouth = Math.hypot(mouth.x - eyes.x, mouth.y - eyes.y);
  const fromKeypoints = eyeToMouth * 3.4;
  const fromBox = face.box.h * 1.32;
  const head = fromKeypoints > 0 ? fromKeypoints * 0.6 + fromBox * 0.4 : fromBox;
  const up = { x: Math.sin(roll), y: -Math.cos(roll) };

  return {
    rollDegrees: (roll * 180) / Math.PI,
    head,
    eyes,
    crown: { x: eyes.x + (up.x * head) / 2, y: eyes.y + (up.y * head) / 2 },
  };
};

// Straightens the head and sizes and positions the photo so the head height and
// crown position match the preset.
export const autoFrame = (face, image, frame, spec) => {
  const estimate = estimateHead(face);
  const rotation = normalizeDegrees(-estimate.rollDegrees);
  const rect = { x: 0, y: 0, w: frame.w, h: frame.h };
  const base = getPlacement({ ...image, rotation, zoom: 1, cropX: 0, cropY: 0 }, rect, 'cover');
  const desiredScale = (spec.ratio * frame.h) / estimate.head;
  const idealZoom = desiredScale / base.baseScale;
  const zoom = clamp(idealZoom, 1, ZOOM_MAX);
  const scale = base.baseScale * zoom;
  const drawWidth = image.width * scale;
  const drawHeight = image.height * scale;
  const angle = degreesToRadians(rotation);
  const target = { x: 0, y: spec.top * frame.h - frame.h / 2 };
  const unrotatedTarget = {
    x: target.x * Math.cos(angle) + target.y * Math.sin(angle),
    y: -target.x * Math.sin(angle) + target.y * Math.cos(angle),
  };
  const crownLocal = {
    x: (estimate.crown.x - image.width / 2) * scale,
    y: (estimate.crown.y - image.height / 2) * scale,
  };

  return {
    rotation,
    zoom,
    cropX: (unrotatedTarget.x - crownLocal.x) / drawWidth,
    cropY: (unrotatedTarget.y - crownLocal.y) / drawHeight,
    tooTight: idealZoom < 0.98,
  };
};
