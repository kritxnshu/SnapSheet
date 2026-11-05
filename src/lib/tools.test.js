import { describe, expect, it } from 'vitest';
import { getHeadGeometry, runPhotoChecks, summarizeChecks } from './checks';
import { fitToSizeRange, KB, padJpeg } from './forms';
import { autoFrame, getPassportPreset } from './passport';
import { applyHomography, computeHomography, orderCorners } from './perspective';

const face = {
  box: { x: 1800, y: 850, w: 400, h: 500 },
  keypoints: [{ x: 1900, y: 1000 }, { x: 2100, y: 1000 }, { x: 2000, y: 1120 }, { x: 2000, y: 1250 }],
};
const image = { width: 4000, height: 3000 };

describe('form uploads', () => {
  it('pads a JPEG with comment segments up to the minimum size', () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xdb, 0, 4, 1, 2, 0xff, 0xd9]);
    const padded = padJpeg(jpeg, 70_000);
    expect(padded.length).toBe(70_000);
    expect([padded[0], padded[1], padded[2], padded[3]]).toEqual([0xff, 0xd8, 0xff, 0xfe]);
    expect([...padded.slice(-8)]).toEqual([0xff, 0xdb, 0, 4, 1, 2, 0xff, 0xd9]);
  });

  it('chooses the best quality that fits under the maximum', async () => {
    // Fake encoder: size grows with quality.
    const encode = async (quality) => {
      const bytes = new Uint8Array(Math.round(10 * KB + quality * 80 * KB));
      bytes[0] = 0xff;
      bytes[1] = 0xd8;
      return bytes;
    };
    const result = await fitToSizeRange(encode, { minBytes: 20 * KB, maxBytes: 50 * KB });
    expect(result.bytes.length).toBeLessThanOrEqual(50 * KB);
    expect(result.bytes.length).toBeGreaterThan(48 * KB);
    expect(result.padded).toBe(false);
  });

  it('pads small files up to the minimum', async () => {
    const encode = async () => {
      const bytes = new Uint8Array(6 * KB);
      bytes[0] = 0xff;
      bytes[1] = 0xd8;
      return bytes;
    };
    const result = await fitToSizeRange(encode, { minBytes: 10 * KB, maxBytes: 20 * KB });
    expect(result.padded).toBe(true);
    expect(result.bytes.length).toBeGreaterThanOrEqual(10 * KB);
    expect(result.bytes.length).toBeLessThanOrEqual(20 * KB);
  });

  it('reports when even the lowest quality is too large', async () => {
    const encode = async () => new Uint8Array(90 * KB);
    const result = await fitToSizeRange(encode, { minBytes: 10 * KB, maxBytes: 20 * KB });
    expect(result.tooLarge).toBe(true);
  });
});

describe('perspective', () => {
  it('maps the output rectangle onto the photographed card corners', () => {
    const quad = [{ x: 120, y: 80 }, { x: 900, y: 140 }, { x: 860, y: 620 }, { x: 90, y: 560 }];
    const h = computeHomography([{ x: 0, y: 0 }, { x: 1011, y: 0 }, { x: 1011, y: 638 }, { x: 0, y: 638 }], quad);
    const corner = applyHomography(h, 1011, 638);
    expect(corner.x).toBeCloseTo(860, 6);
    expect(corner.y).toBeCloseTo(620, 6);
  });

  it('orders corners clockwise from the top-left', () => {
    const ordered = orderCorners([{ x: 10, y: 90 }, { x: 90, y: 10 }, { x: 10, y: 10 }, { x: 90, y: 90 }]);
    expect(ordered).toEqual([{ x: 10, y: 10 }, { x: 90, y: 10 }, { x: 90, y: 90 }, { x: 10, y: 90 }]);
  });
});

describe('photo checks', () => {
  const preset = getPassportPreset('35x45');
  const frame = { w: preset.widthMm, h: preset.heightMm };
  const framed = { ...image, ...autoFrame(face, image, frame, preset.head) };

  it('measures the head inside the frame after auto-framing', () => {
    const geometry = getHeadGeometry(face, framed, frame);
    expect(geometry.headMm).toBeCloseTo(34, 0);
    expect(geometry.crown.y).toBeCloseTo(preset.head.top * frame.h, 1);
    expect(geometry.eyes.x).toBeCloseTo(frame.w / 2, 1);
    expect(Math.abs(geometry.tilt)).toBeLessThan(0.01);
  });

  it('passes a well-framed photo on a plain light background', () => {
    const pxPerMm = 4;
    const width = frame.w * pxPerMm;
    const height = frame.h * pxPerMm;
    const data = new Uint8ClampedArray(width * height * 4).fill(235);
    const results = runPhotoChecks({ face, image: framed, frame, preset, backgroundReplaced: false, pixels: { data, width, height }, pxPerMm });
    expect(results.find((result) => result.key === 'head-size').status).toBe('pass');
    expect(results.find((result) => result.key === 'background').status).toBe('pass');
    expect(results.find((result) => result.key === 'tilt').status).toBe('pass');
  });

  it('flags a head that is far too small', () => {
    const small = { ...framed, zoom: framed.zoom * 0.6 };
    const results = runPhotoChecks({ face, image: small, frame, preset, backgroundReplaced: true });
    expect(results.find((result) => result.key === 'head-size').status).toBe('fail');
    expect(summarizeChecks(results)).toBe('fail');
  });
});
