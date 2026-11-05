import { ADJUSTMENT_KEYS } from './filters';
import { createId } from './units';

export const DOC_VERSION = 2;

export const IMAGE_EDIT_DEFAULTS = {
  zoom: 1,
  rotation: 0,
  flipX: false,
  flipY: false,
  cropX: 0,
  cropY: 0,
  filter: 'none',
  brightness: 0,
  contrast: 0,
  saturation: 0,
  warmth: 0,
};

export const LOOK_KEYS = ['filter', ...ADJUSTMENT_KEYS];

export const createDefaultDoc = () => ({
  version: DOC_VERSION,
  name: 'Untitled sheet',
  paper: { size: 'A4', orientation: 'portrait', custom: { widthMm: 210, heightMm: 297 } },
  layout: {
    mode: 'grid',
    rows: 2,
    columns: 2,
    photo: { key: 'passport', widthMm: 35, heightMm: 45 },
    collage: 'hero-top',
    gapMm: 4,
    marginMm: 8,
  },
  style: {
    fit: 'cover',
    frame: 'none',
    borderMm: 0,
    borderColor: '#ffffff',
    radiusMm: 0,
    background: '#ffffff',
    captions: 'off',
    captionPosition: 'below',
    captionSizeMm: 3.2,
    cutGuides: 'none',
    watermark: '',
    watermarkOpacity: 0.35,
  },
  images: [],
});

export const createImageEntry = (asset, overrides = {}) => ({
  id: createId(),
  assetId: asset.id,
  name: asset.name,
  width: asset.width,
  height: asset.height,
  lastModified: asset.lastModified ?? 0,
  group: createId(),
  caption: '',
  ...IMAGE_EDIT_DEFAULTS,
  ...overrides,
});

const copyEntry = (image) => ({ ...image, id: createId() });

// Copies made with "duplicate" or "copies" share a group and stay in sync.
export const expandToGroups = (images, ids) => {
  const idSet = new Set(ids);
  const groups = new Set(images.filter((image) => idSet.has(image.id)).map((image) => image.group));
  return images.filter((image) => groups.has(image.group)).map((image) => image.id);
};

export const updateImages = (doc, ids, patch) => {
  if (!ids?.length) {
    return doc;
  }

  const targets = new Set(expandToGroups(doc.images, ids));

  return {
    ...doc,
    images: doc.images.map((image) => {
      if (!targets.has(image.id)) {
        return image;
      }

      const changes = typeof patch === 'function' ? patch(image) : patch;
      return { ...image, ...changes };
    }),
  };
};

export const addImages = (doc, entries, atIndex = doc.images.length) => {
  const images = [...doc.images];
  images.splice(Math.max(0, Math.min(atIndex, images.length)), 0, ...entries);
  return { ...doc, images };
};

export const removeImages = (doc, ids) => {
  const idSet = new Set(ids);
  return { ...doc, images: doc.images.filter((image) => !idSet.has(image.id)) };
};

export const removeGroups = (doc, ids) => removeImages(doc, expandToGroups(doc.images, ids));

export const swapImages = (doc, fromIndex, toIndex) => {
  if (fromIndex === toIndex || !doc.images[fromIndex] || !doc.images[toIndex]) {
    return doc;
  }

  const images = [...doc.images];
  [images[fromIndex], images[toIndex]] = [images[toIndex], images[fromIndex]];
  return { ...doc, images };
};

export const moveImage = (doc, fromIndex, toIndex) => {
  if (fromIndex === toIndex || !doc.images[fromIndex]) {
    return doc;
  }

  const images = [...doc.images];
  const [moved] = images.splice(fromIndex, 1);
  images.splice(Math.max(0, Math.min(toIndex, images.length)), 0, moved);
  return { ...doc, images };
};

export const duplicateImages = (doc, ids) => {
  const idSet = new Set(ids);
  const images = [];

  doc.images.forEach((image) => {
    images.push(image);

    if (idSet.has(image.id)) {
      images.push(copyEntry(image));
    }
  });

  return { ...doc, images };
};

export const getGroupMembers = (images, id) => {
  const group = images.find((image) => image.id === id)?.group;
  return group ? images.filter((image) => image.group === group) : [];
};

export const setGroupCount = (doc, id, count) => {
  const members = getGroupMembers(doc.images, id);
  const target = Math.max(1, Math.min(500, Math.round(count)));

  if (!members.length || members.length === target) {
    return doc;
  }

  if (target > members.length) {
    const template = members.find((image) => image.id === id) ?? members[0];
    const lastIndex = doc.images.lastIndexOf(members[members.length - 1]);
    const copies = Array.from({ length: target - members.length }, () => copyEntry(template));
    return addImages(doc, copies, lastIndex + 1);
  }

  const removable = members.filter((image) => image.id !== id).slice(target - members.length);
  return removeImages(doc, removable.map((image) => image.id));
};

// Fills the empty slots on the photo's page with copies, or adds a full page of
// copies when that page is already full.
export const fillPage = (doc, id, perPage) => {
  const index = doc.images.findIndex((image) => image.id === id);

  if (index < 0 || perPage <= 0) {
    return { doc, added: 0 };
  }

  const pageIndex = Math.floor(index / perPage);
  const onPage = Math.min(perPage, doc.images.length - pageIndex * perPage);
  const free = perPage - onPage;
  const count = free > 0 ? free : perPage;
  const insertAt = free > 0 ? pageIndex * perPage + onPage : doc.images.length;
  const copies = Array.from({ length: count }, () => copyEntry(doc.images[index]));

  return { doc: addImages(doc, copies, insertAt), added: count, newPage: free === 0 };
};

export const unlinkImage = (doc, id) => ({
  ...doc,
  images: doc.images.map((image) => (image.id === id ? { ...image, group: createId() } : image)),
});

export const copyLookToAll = (doc, sourceId) => {
  const source = doc.images.find((image) => image.id === sourceId);

  if (!source) {
    return doc;
  }

  const look = Object.fromEntries(LOOK_KEYS.map((key) => [key, source[key]]));
  return { ...doc, images: doc.images.map((image) => ({ ...image, ...look })) };
};

const compareText = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

export const sortImages = (doc, mode, random = Math.random) => {
  const images = [...doc.images];

  if (mode === 'name') {
    images.sort((a, b) => compareText(a.name, b.name));
  } else if (mode === 'date') {
    images.sort((a, b) => (a.lastModified ?? 0) - (b.lastModified ?? 0));
  } else if (mode === 'reverse') {
    images.reverse();
  } else if (mode === 'shuffle') {
    for (let index = images.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(random() * (index + 1));
      [images[index], images[swapIndex]] = [images[swapIndex], images[index]];
    }
  }

  return { ...doc, images };
};

// Unique photos in sheet order, with how many copies each one has.
export const getGroups = (images) => {
  const groups = new Map();

  images.forEach((image, index) => {
    const existing = groups.get(image.group);

    if (existing) {
      existing.count += 1;
      existing.ids.push(image.id);
    } else {
      groups.set(image.group, { group: image.group, first: image, firstIndex: index, count: 1, ids: [image.id] });
    }
  });

  return [...groups.values()];
};

const isObject = (value) => value && typeof value === 'object' && !Array.isArray(value);

// Accepts a stored document (including version 1 field names) and fills gaps.
export const normalizeDoc = (input) => {
  const base = createDefaultDoc();

  if (!isObject(input)) {
    return base;
  }

  return {
    ...base,
    name: typeof input.name === 'string' && input.name.trim() ? input.name : base.name,
    paper: { ...base.paper, ...input.paper, custom: { ...base.paper.custom, ...input.paper?.custom } },
    layout: { ...base.layout, ...input.layout, photo: { ...base.layout.photo, ...input.layout?.photo } },
    style: { ...base.style, ...input.style },
    images: Array.isArray(input.images)
      ? input.images
          .filter((image) => isObject(image) && image.assetId)
          .map((image) => ({
            ...IMAGE_EDIT_DEFAULTS,
            caption: '',
            ...image,
            zoom: image.zoom ?? image.scale ?? 1,
            group: image.group ?? createId(),
          }))
      : [],
  };
};
