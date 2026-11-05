import { describe, expect, it } from 'vitest';
import { applyPanDelta, computeSheet, getPageCount, getPlacement, getQuality } from './layout';
import { applyColorMatrix, buildColorMatrix, getEffectParams, isIdentityEffect } from './filters';
import { createHistory, historyReducer } from './history';
import {
  copyLookToAll,
  createDefaultDoc,
  fillPage,
  getGroups,
  normalizeDoc,
  setGroupCount,
  sortImages,
  swapImages,
  updateImages,
} from './doc';
import { autoFrame, estimateHead, getPassportPreset } from './passport';
import { getPageSizeMm } from './paper';
import { applyJpegResolution, applyPngResolution } from './dpi-metadata';
import { TEMPLATES, applyTemplate } from './templates';

const docWith = (overrides) => {
  const base = createDefaultDoc();
  return {
    ...base,
    ...overrides,
    paper: { ...base.paper, ...overrides.paper },
    layout: { ...base.layout, ...overrides.layout },
    style: { ...base.style, ...overrides.style },
  };
};

const entry = (id, extra = {}) => ({
  id,
  assetId: `asset-${id}`,
  name: `${id}.jpg`,
  width: 4000,
  height: 3000,
  group: `group-${id}`,
  zoom: 1,
  rotation: 0,
  cropX: 0,
  cropY: 0,
  ...extra,
});

describe('paper', () => {
  it('swaps sides for landscape and keeps custom sizes literal', () => {
    expect(getPageSizeMm({ size: 'A4', orientation: 'landscape' })).toEqual({ widthMm: 297, heightMm: 210 });
    expect(getPageSizeMm({ size: 'Custom', orientation: 'portrait', custom: { widthMm: 300, heightMm: 100 } }))
      .toEqual({ widthMm: 300, heightMm: 100 });
  });
});

describe('layout', () => {
  it('lays out a grid inside the margins with exact gaps', () => {
    const sheet = computeSheet(docWith({ layout: { mode: 'grid', rows: 2, columns: 3, gapMm: 5, marginMm: 10 } }));
    expect(sheet.perPage).toBe(6);
    const [first, second] = sheet.slots;
    expect(first.x).toBeCloseTo(10);
    expect(second.x - (first.x + first.w)).toBeCloseTo(5);
    const last = sheet.slots[5];
    expect(last.x + last.w).toBeCloseTo(200);
    expect(last.y + last.h).toBeCloseTo(287);
  });

  it('fits real-size photos and keeps them exactly that size', () => {
    const sheet = computeSheet(docWith({
      paper: { size: '4x6', orientation: 'landscape' },
      layout: { mode: 'size', photo: { widthMm: 35, heightMm: 45 }, gapMm: 1, marginMm: 4 },
    }));
    expect(sheet.perPage).toBe(8);
    sheet.slots.forEach((slot) => {
      expect(slot.photo.w).toBeCloseTo(35);
      expect(slot.photo.h).toBeCloseTo(45);
    });
  });

  it('reports when a photo is larger than the printable area', () => {
    const sheet = computeSheet(docWith({
      paper: { size: 'A6' },
      layout: { mode: 'size', photo: { widthMm: 200, heightMm: 200 }, marginMm: 5 },
    }));
    expect(sheet.perPage).toBe(0);
    expect(sheet.error).toBe('photo-too-large');
    expect(getPageCount(5, 0)).toBe(1);
  });

  it('adds caption space below real-size photos without shrinking them', () => {
    const sheet = computeSheet(docWith({
      layout: { mode: 'size', photo: { widthMm: 35, heightMm: 45 }, gapMm: 2, marginMm: 5 },
      style: { captions: 'custom', captionSizeMm: 3 },
    }));
    expect(sheet.slots[0].photo.h).toBeCloseTo(45);
    expect(sheet.slots[0].h).toBeCloseTo(51);
    expect(sheet.slots[0].caption.h).toBeCloseTo(6);
  });

  it('prints captions on the photo without changing its size when asked', () => {
    const sheet = computeSheet(docWith({
      paper: { size: '4x6', orientation: 'landscape' },
      layout: { mode: 'size', photo: { widthMm: 35, heightMm: 45 }, gapMm: 1, marginMm: 4 },
      style: { captions: 'custom', captionPosition: 'inside', captionSizeMm: 2.2 },
    }));
    expect(sheet.perPage).toBe(8);
    const { photo, caption } = sheet.slots[0];
    expect(caption.inside).toBe(true);
    expect(caption.y + caption.h).toBeCloseTo(photo.y + photo.h);
  });

  it('resolves every collage cell inside the printable area', () => {
    const sheet = computeSheet(docWith({ layout: { mode: 'collage', collage: 'mosaic', gapMm: 3, marginMm: 10 } }));
    expect(sheet.perPage).toBe(8);
    sheet.slots.forEach((slot) => {
      expect(slot.x).toBeGreaterThanOrEqual(10 - 1e-9);
      expect(slot.x + slot.w).toBeLessThanOrEqual(200 + 1e-9);
      expect(slot.y + slot.h).toBeLessThanOrEqual(287 + 1e-9);
    });
  });

  it('covers the frame and clamps crop offsets to the photo edges', () => {
    const rect = { x: 0, y: 0, w: 40, h: 40 };
    const placement = getPlacement(entry('a', { cropX: 5 }), rect, 'cover');
    expect(placement.drawHeight).toBeCloseTo(40);
    expect(placement.drawWidth).toBeCloseTo(53.333, 2);
    expect(placement.offsetX).toBeCloseTo(placement.maxOffsetX);
    expect(placement.dpi).toBeCloseTo(3000 / (40 / 25.4), 1);
  });

  it('still covers the frame when the photo is rotated a quarter turn', () => {
    const placement = getPlacement(entry('a', { rotation: 90 }), { x: 0, y: 0, w: 30, h: 60 }, 'cover');
    // Rotated, the 4000 px side runs vertically and must span 60 mm.
    expect(placement.drawWidth).toBeGreaterThanOrEqual(60 - 1e-9);
    expect(placement.drawHeight).toBeGreaterThanOrEqual(30 - 1e-9);
  });

  it('turns a pointer drag into a crop offset in the photo’s own axes', () => {
    const image = entry('a', { rotation: 180 });
    const rect = { x: 0, y: 0, w: 40, h: 40 };
    const placement = getPlacement(image, rect, 'cover');
    const { cropX } = applyPanDelta(image, placement, 2, 0);
    // A 180° turn mirrors the drag direction.
    expect(cropX * placement.drawWidth).toBeCloseTo(-2);
  });

  it('labels print quality by effective DPI', () => {
    expect(getQuality(300).level).toBe('great');
    expect(getQuality(160).level).toBe('good');
    expect(getQuality(120).level).toBe('soft');
    expect(getQuality(60).level).toBe('poor');
  });
});

describe('filters', () => {
  it('treats the original look as a no-op', () => {
    expect(isIdentityEffect(getEffectParams({ filter: 'none' }))).toBe(true);
    const data = new Uint8ClampedArray([10, 120, 250, 255]);
    applyColorMatrix(data, buildColorMatrix(getEffectParams({ filter: 'none' })));
    expect([...data]).toEqual([10, 120, 250, 255]);
  });

  it('desaturates fully with the mono look', () => {
    const data = new Uint8ClampedArray([200, 40, 40, 255]);
    applyColorMatrix(data, buildColorMatrix(getEffectParams({ filter: 'mono', contrast: 0 })));
    expect(Math.abs(data[0] - data[1])).toBeLessThanOrEqual(1);
    expect(Math.abs(data[1] - data[2])).toBeLessThanOrEqual(1);
  });

  it('adds manual adjustments on top of a preset', () => {
    expect(getEffectParams({ filter: 'vivid', saturation: 0.2 }).saturation).toBeCloseTo(0.55);
    expect(getEffectParams({ filter: 'vivid', saturation: 1 }).saturation).toBe(1);
  });
});

describe('history', () => {
  const apply = (state, value, transient = false) =>
    historyReducer(state, { type: 'apply', updater: () => value, transient });

  it('records one undo step per gesture', () => {
    let state = createHistory('a');
    state = apply(state, 'b', true);
    state = apply(state, 'c', true);
    state = historyReducer(state, { type: 'commit' });
    expect(state.past).toEqual(['a']);
    state = historyReducer(state, { type: 'undo' });
    expect(state.present).toBe('a');
    state = historyReducer(state, { type: 'redo' });
    expect(state.present).toBe('c');
  });

  it('settles a pending gesture before undoing', () => {
    let state = apply(createHistory('a'), 'b');
    state = apply(state, 'c', true);
    state = historyReducer(state, { type: 'undo' });
    expect(state.present).toBe('b');
    expect(state.future).toEqual(['c']);
  });

  it('drops the redo stack after a new change', () => {
    let state = apply(apply(createHistory('a'), 'b'), 'c');
    state = historyReducer(state, { type: 'undo' });
    state = apply(state, 'd');
    expect(state.future).toEqual([]);
    expect(state.past).toEqual(['a', 'b']);
  });
});

describe('document operations', () => {
  const doc = docWith({ images: [entry('a'), entry('b'), entry('c', { group: 'group-a' })] });

  it('applies edits to every copy in a group', () => {
    const next = updateImages(doc, ['a'], { rotation: 90 });
    expect(next.images.map((image) => image.rotation)).toEqual([90, 0, 90]);
  });

  it('grows and shrinks copies of a photo', () => {
    const grown = setGroupCount(doc, 'a', 4);
    expect(grown.images.filter((image) => image.group === 'group-a')).toHaveLength(4);
    const shrunk = setGroupCount(grown, 'a', 1);
    expect(shrunk.images.filter((image) => image.group === 'group-a').map((image) => image.id)).toEqual(['a']);
  });

  it('fills the free slots on the last page', () => {
    const { doc: filled, added } = fillPage(doc, 'b', 8);
    expect(added).toBe(5);
    expect(filled.images).toHaveLength(8);
    expect(filled.images.slice(3).every((image) => image.group === 'group-b')).toBe(true);
  });

  it('adds a full page of copies when the page is already full', () => {
    const { doc: filled, newPage } = fillPage(doc, 'a', 3);
    expect(newPage).toBe(true);
    expect(filled.images).toHaveLength(6);
  });

  it('swaps, sorts and groups photos', () => {
    expect(swapImages(doc, 0, 1).images.map((image) => image.id)).toEqual(['b', 'a', 'c']);
    expect(sortImages(doc, 'reverse').images.map((image) => image.id)).toEqual(['c', 'b', 'a']);
    const groups = getGroups(doc.images);
    expect(groups).toHaveLength(2);
    expect(groups[0].count).toBe(2);
  });

  it('copies a look to every photo', () => {
    const styled = updateImages(doc, ['b'], { filter: 'mono', contrast: 0.3 });
    const next = copyLookToAll(styled, 'b');
    expect(next.images.every((image) => image.filter === 'mono' && image.contrast === 0.3)).toBe(true);
  });

  it('upgrades version 1 photo fields', () => {
    const upgraded = normalizeDoc({ images: [{ id: 'x', assetId: 'y', scale: 1.5 }] });
    expect(upgraded.images[0].zoom).toBe(1.5);
    expect(upgraded.images[0].group).toBeTruthy();
    expect(upgraded.layout.mode).toBe('grid');
  });

  it('applies templates without touching photos', () => {
    const next = applyTemplate(doc, TEMPLATES.find((template) => template.key === 'polaroid'));
    expect(next.images).toBe(doc.images);
    expect(next.style.frame).toBe('polaroid');
  });
});

describe('passport framing', () => {
  // A level face: eyes at y=1000, mouth at y=1250, box 360 px tall.
  const face = {
    box: { x: 1800, y: 850, w: 400, h: 500 },
    keypoints: [{ x: 1900, y: 1000 }, { x: 2100, y: 1000 }, { x: 2000, y: 1120 }, { x: 2000, y: 1250 }],
  };
  const image = { width: 4000, height: 3000 };

  it('estimates the head from the eyes and mouth', () => {
    const estimate = estimateHead(face);
    expect(estimate.rollDegrees).toBeCloseTo(0);
    expect(estimate.crown.x).toBeCloseTo(2000);
    expect(estimate.crown.y).toBeLessThan(1000);
  });

  it('places the crown and head height where the preset asks', () => {
    const preset = getPassportPreset('35x45');
    const frame = { w: preset.widthMm, h: preset.heightMm };
    const framing = autoFrame(face, image, frame, preset.head);
    const placement = getPlacement({ ...image, ...framing }, { x: 0, y: 0, ...frame }, 'cover');
    const estimate = estimateHead(face);
    expect(estimate.head * placement.scale).toBeCloseTo(preset.head.ratio * frame.h, 1);
    const crownY = placement.centerY + placement.offsetY + (estimate.crown.y - image.height / 2) * placement.scale;
    expect(crownY).toBeCloseTo(preset.head.top * frame.h, 1);
    const crownX = placement.centerX + placement.offsetX + (estimate.crown.x - image.width / 2) * placement.scale;
    expect(crownX).toBeCloseTo(frame.w / 2, 1);
  });

  it('levels a tilted face', () => {
    const tilted = {
      ...face,
      keypoints: [{ x: 1900, y: 1000 }, { x: 2100, y: 1040 }, face.keypoints[2], face.keypoints[3]],
    };
    const { rotation } = autoFrame(tilted, image, { w: 35, h: 45 }, getPassportPreset('35x45').head);
    expect(rotation).toBeCloseTo(360 - (Math.atan2(40, 200) * 180) / Math.PI, 3);
  });
});

describe('print resolution metadata', () => {
  it('writes a pHYs chunk after IHDR', () => {
    const png = new Uint8Array([
      137, 80, 78, 71, 13, 10, 26, 10,
      0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 0x1f, 0x15, 0xc4, 0x89,
      0, 0, 0, 0, 73, 69, 78, 68, 0xae, 0x42, 0x60, 0x82,
    ]);
    const output = applyPngResolution(png, 300);
    const text = String.fromCharCode(...output.slice(33, 41));
    expect(text.slice(4)).toBe('pHYs');
    // 300 DPI = 11811 pixels per metre.
    expect((output[41] << 24) | (output[42] << 16) | (output[43] << 8) | output[44]).toBe(11811);
  });

  it('sets JFIF density on a JPEG', () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 72, 0, 72, 0, 0, 0xff, 0xd9]);
    const output = applyJpegResolution(jpeg, 300);
    expect(output[13]).toBe(1);
    expect((output[14] << 8) | output[15]).toBe(300);
  });
});
