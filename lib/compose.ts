import sharp from "sharp";

export type LayoutMode = "carousel" | "grid";

// XHS canonical aspect: 3:4 portrait, 1080×1440 export.
const W = 1080;
const H = 1440;
const GAP = 0; // tiles butt up against each other — no white gutter

type Input = { buffer: Buffer };

export type Compositions = {
  /** Every photo as its own 3:4 slide (no stitching). */
  carousel: Buffer[];
  /**
   * Only populated for 4+ photos. The cover is a 2×2 grid of the first
   * four photos; photos beyond #4 become additional carousel slides.
   */
  grid?: Buffer[];
};

/**
 * Builds every layout we'd ever want for a given photo set.
 * - 1 photo  → carousel: [hero]
 * - 2 photos → carousel: [a, b]
 * - 3 photos → carousel: [a, b, c]
 * - 4 photos → carousel: [a, b, c, d];     grid: [cover-2×2]
 * - 5+       → carousel: [a, b, c, d, …];  grid: [cover-2×2, e, f, …]
 *
 * The client picks `carousel` or `grid` based on a toggle. No extra
 * API call required when switching.
 */
export async function composeAll(inputs: Input[]): Promise<Compositions> {
  if (inputs.length === 0) throw new Error("No images to compose");

  // Carousel: every photo individually reframed.
  const carousel: Buffer[] = await Promise.all(
    inputs.map((i) => reframe(i.buffer, W, H)),
  );

  // Grid: only when we have ≥4 photos. Cover = 2×2 of the first four.
  let grid: Buffer[] | undefined;
  if (inputs.length >= 4) {
    const cover = await grid2x2([
      inputs[0].buffer,
      inputs[1].buffer,
      inputs[2].buffer,
      inputs[3].buffer,
    ]);
    grid = [cover];
    // Photos beyond the first four ride along as carousel slides after
    // the cover so the post can still surface them.
    for (let i = 4; i < inputs.length; i++) {
      grid.push(carousel[i]);
    }
  }

  return { carousel, grid };
}

/**
 * Default mode picker — used by the API to decide which mode the
 * preview opens to. Users can flip in the modal.
 */
export function defaultMode(photoCount: number): LayoutMode {
  return photoCount >= 4 ? "grid" : "carousel";
}

async function reframe(buf: Buffer, w: number, h: number): Promise<Buffer> {
  return sharp(buf)
    .rotate()
    .resize({ width: w, height: h, fit: "cover", position: "attention" })
    .jpeg({ quality: 86, mozjpeg: true })
    .toBuffer();
}

async function grid2x2(bufs: Buffer[]): Promise<Buffer> {
  const tileW = Math.floor((W - GAP) / 2);
  const tileH = Math.floor((H - GAP) / 2);
  const tiles = await Promise.all(bufs.map((b) => reframe(b, tileW, tileH)));
  return sharp({
    create: { width: W, height: H, channels: 3, background: "#ffffff" },
  })
    .composite([
      { input: tiles[0], top: 0, left: 0 },
      { input: tiles[1], top: 0, left: tileW + GAP },
      { input: tiles[2], top: tileH + GAP, left: 0 },
      { input: tiles[3], top: tileH + GAP, left: tileW + GAP },
    ])
    .jpeg({ quality: 86, mozjpeg: true })
    .toBuffer();
}
