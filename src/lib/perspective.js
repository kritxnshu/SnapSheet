// Straightens a photographed card: maps a four-corner quad in the photo onto a
// flat rectangle using a projective transform (homography).

// Solves A x = b for an 8 x 8 system with partial pivoting.
const solve = (matrix, vector) => {
  const size = vector.length;
  const a = matrix.map((row, index) => [...row, vector[index]]);

  for (let column = 0; column < size; column += 1) {
    let pivot = column;

    for (let row = column + 1; row < size; row += 1) {
      if (Math.abs(a[row][column]) > Math.abs(a[pivot][column])) {
        pivot = row;
      }
    }

    [a[column], a[pivot]] = [a[pivot], a[column]];

    if (Math.abs(a[column][column]) < 1e-12) {
      return null;
    }

    for (let row = 0; row < size; row += 1) {
      if (row === column) continue;
      const factor = a[row][column] / a[column][column];

      for (let k = column; k <= size; k += 1) {
        a[row][k] -= factor * a[column][k];
      }
    }
  }

  return a.map((row, index) => row[size] / row[index]);
};

// Homography H with H * [x, y, 1] ~ [u, v, 1] for each pair from -> to.
export const computeHomography = (from, to) => {
  const matrix = [];
  const vector = [];

  for (let index = 0; index < 4; index += 1) {
    const { x, y } = from[index];
    const { x: u, y: v } = to[index];
    matrix.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    vector.push(u);
    matrix.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    vector.push(v);
  }

  const h = solve(matrix, vector);
  return h ? [...h, 1] : null;
};

export const applyHomography = (h, x, y) => {
  const w = h[6] * x + h[7] * y + h[8];
  return { x: (h[0] * x + h[1] * y + h[2]) / w, y: (h[3] * x + h[4] * y + h[5]) / w };
};

// Orders four points clockwise from the top-left so any tap order works.
export const orderCorners = (points) => {
  const center = points.reduce((sum, point) => ({ x: sum.x + point.x / 4, y: sum.y + point.y / 4 }), { x: 0, y: 0 });
  const sorted = [...points].sort((a, b) => Math.atan2(a.y - center.y, a.x - center.x) - Math.atan2(b.y - center.y, b.x - center.x));
  const start = sorted.reduce((best, point, index) => (point.x + point.y < sorted[best].x + sorted[best].y ? index : best), 0);
  return [...sorted.slice(start), ...sorted.slice(0, start)];
};

// Warps `source` (ImageData) so the quad `corners` fills a width x height output.
export const warpQuad = (source, corners, width, height) => {
  const output = new ImageData(width, height);
  const h = computeHomography(
    [{ x: 0, y: 0 }, { x: width, y: 0 }, { x: width, y: height }, { x: 0, y: height }],
    corners,
  );

  if (!h) {
    return output;
  }

  const { data: src, width: sw, height: sh } = source;
  const out = output.data;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const point = applyHomography(h, x + 0.5, y + 0.5);
      const sx = Math.min(sw - 1.001, Math.max(0, point.x - 0.5));
      const sy = Math.min(sh - 1.001, Math.max(0, point.y - 0.5));
      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const fx = sx - x0;
      const fy = sy - y0;
      const i00 = (y0 * sw + x0) * 4;
      const i10 = i00 + 4;
      const i01 = i00 + sw * 4;
      const i11 = i01 + 4;
      const o = (y * width + x) * 4;

      for (let c = 0; c < 3; c += 1) {
        const top = src[i00 + c] + (src[i10 + c] - src[i00 + c]) * fx;
        const bottom = src[i01 + c] + (src[i11 + c] - src[i01 + c]) * fx;
        out[o + c] = top + (bottom - top) * fy;
      }

      out[o + 3] = 255;
    }
  }

  return output;
};
