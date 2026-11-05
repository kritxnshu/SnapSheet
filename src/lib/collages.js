// Collage layouts are described on a small track grid, like CSS grid areas:
// each cell is [column, row, columnSpan, rowSpan]. Gaps are applied when the
// grid is resolved against the printable area, so any paper size works.
export const COLLAGES = [
  {
    key: 'hero-top',
    label: 'Feature and three',
    columns: 3,
    rows: 3,
    cells: [[0, 0, 3, 2], [0, 2, 1, 1], [1, 2, 1, 1], [2, 2, 1, 1]],
  },
  {
    key: 'hero-side',
    label: 'Feature and two',
    columns: 3,
    rows: 2,
    cells: [[0, 0, 2, 2], [2, 0, 1, 1], [2, 1, 1, 1]],
  },
  {
    key: 'trio',
    label: 'Trio',
    columns: 2,
    rows: 2,
    cells: [[0, 0, 1, 2], [1, 0, 1, 1], [1, 1, 1, 1]],
  },
  {
    key: 'magazine',
    label: 'Magazine',
    columns: 4,
    rows: 3,
    cells: [[0, 0, 2, 3], [2, 0, 2, 2], [2, 2, 1, 1], [3, 2, 1, 1]],
  },
  {
    key: 'banner',
    label: 'Banner and four',
    columns: 4,
    rows: 3,
    cells: [[0, 0, 4, 2], [0, 2, 1, 1], [1, 2, 1, 1], [2, 2, 1, 1], [3, 2, 1, 1]],
  },
  {
    key: 'mosaic',
    label: 'Mosaic',
    columns: 4,
    rows: 4,
    cells: [
      [0, 0, 2, 2], [2, 0, 2, 1], [2, 1, 1, 1], [3, 1, 1, 1],
      [0, 2, 1, 2], [1, 2, 1, 1], [1, 3, 1, 1], [2, 2, 2, 2],
    ],
  },
];

export const getCollage = (key) => COLLAGES.find((collage) => collage.key === key) ?? COLLAGES[0];

export const resolveCollage = (collage, area, gap) => {
  const columnWidth = (area.w - gap * (collage.columns - 1)) / collage.columns;
  const rowHeight = (area.h - gap * (collage.rows - 1)) / collage.rows;

  return collage.cells.map(([column, row, columnSpan, rowSpan]) => ({
    x: area.x + column * (columnWidth + gap),
    y: area.y + row * (rowHeight + gap),
    w: columnSpan * columnWidth + (columnSpan - 1) * gap,
    h: rowSpan * rowHeight + (rowSpan - 1) * gap,
  }));
};
