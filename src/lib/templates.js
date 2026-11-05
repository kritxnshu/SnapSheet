import { createDefaultDoc } from './doc';
import { inchesToMm } from './units';

// Starting points shown on the home page. Applying one changes paper, layout
// and style but keeps the photos already on the sheet.
export const TEMPLATES = [
  {
    key: 'passport',
    label: 'Passport photos',
    description: '35 × 45 mm photos, 8 on 4 × 6 in paper',
    route: '/passport',
    paper: { size: '4x6', orientation: 'landscape' },
    layout: { mode: 'size', photo: { key: 'passport', widthMm: 35, heightMm: 45 }, gapMm: 1, marginMm: 4 },
    style: { cutGuides: 'lines' },
  },
  {
    key: 'collage',
    label: 'Feature collage',
    description: 'One large photo and three below, A4',
    paper: { size: 'A4', orientation: 'portrait' },
    layout: { mode: 'collage', collage: 'hero-top', gapMm: 4, marginMm: 10 },
    style: {},
  },
  {
    key: 'polaroid',
    label: 'Polaroid wall',
    description: 'Six framed prints with captions, A4',
    paper: { size: 'A4', orientation: 'portrait' },
    layout: { mode: 'grid', rows: 3, columns: 2, gapMm: 8, marginMm: 12 },
    style: { frame: 'polaroid', captions: 'custom', captionSizeMm: 4, cutGuides: 'marks' },
  },
  {
    key: 'strip',
    label: 'Photo strips',
    description: 'Two four-shot strips on 4 × 6 in paper',
    paper: { size: '4x6', orientation: 'portrait' },
    layout: { mode: 'grid', rows: 4, columns: 2, gapMm: 3, marginMm: 4 },
    style: { cutGuides: 'marks' },
  },
  {
    key: 'magazine',
    label: 'Magazine spread',
    description: 'Tall feature with three supporting shots',
    paper: { size: 'A4', orientation: 'landscape' },
    layout: { mode: 'collage', collage: 'magazine', gapMm: 3, marginMm: 8 },
    style: {},
  },
  {
    key: 'contact',
    label: 'Contact sheet',
    description: '20 thumbnails labelled with file names',
    paper: { size: 'A4', orientation: 'portrait' },
    layout: { mode: 'grid', rows: 5, columns: 4, gapMm: 3, marginMm: 10 },
    style: { captions: 'filename', captionSizeMm: 2.4 },
  },
  {
    key: 'wallet',
    label: 'Wallet prints',
    description: '2.5 × 3.5 in prints with cut marks, A4',
    paper: { size: 'A4', orientation: 'portrait' },
    layout: {
      mode: 'size',
      photo: { key: 'wallet', widthMm: inchesToMm(2.5), heightMm: inchesToMm(3.5) },
      gapMm: 4,
      marginMm: 8,
    },
    style: { cutGuides: 'marks' },
  },
  {
    key: 'mosaic',
    label: 'Mosaic',
    description: 'Eight photos in mixed sizes, A4',
    paper: { size: 'A4', orientation: 'portrait' },
    layout: { mode: 'collage', collage: 'mosaic', gapMm: 3, marginMm: 10 },
    style: {},
  },
];

export const getTemplate = (key) => TEMPLATES.find((template) => template.key === key) ?? null;

export const applyTemplate = (doc, template) => {
  const defaults = createDefaultDoc();

  return {
    ...doc,
    paper: { ...doc.paper, ...template.paper },
    layout: { ...defaults.layout, ...template.layout, photo: { ...defaults.layout.photo, ...template.layout.photo } },
    style: { ...defaults.style, ...template.style },
  };
};
