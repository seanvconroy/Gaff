/**
 * BA-4: makes the test copy's extra pictures (data/seed-photos) from the five originals Sean
 * supplied: closer crops of each, so a made-up home has the five photos a home's page shows at
 * once; floor plans; and a logo for each made-up agency. Run it again after changing it:
 *
 *   pnpm tsx scripts/seed-photos/build.ts
 *
 * Each crop comes in the three framings the originals have (`-full`, `-left`, `-right`), one
 * for each made-up lister, so no lister's photo looks taken from another's (M29). The seed's
 * tests hold the framings apart. Everything drawn here is made up: no agency has these logos.
 */
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';

const DIR = 'data/seed-photos';
const LOGO_DIR = 'data/seed-logos';

/** A closer crop of an original: what it is called, what it is cut from, and where. */
const crops: Array<{
  name: string;
  from: string;
  box: { left: number; top: number; width: number; height: number };
}> = [
  {
    name: 'kitchen',
    from: 'living-room-and-kitchen',
    box: { left: 500, top: 110, width: 810, height: 540 },
  },
  {
    name: 'dining-table',
    from: 'living-room-tall-windows',
    box: { left: 0, top: 220, width: 810, height: 540 },
  },
  {
    name: 'corner-sofa',
    from: 'living-room-tall-windows',
    box: { left: 540, top: 350, width: 1050, height: 700 },
  },
  {
    name: 'city-view',
    from: 'bed-by-the-window',
    box: { left: 0, top: 40, width: 870, height: 580 },
  },
  { name: 'bed', from: 'bed-by-the-window', box: { left: 660, top: 270, width: 930, height: 620 } },
  { name: 'studio-kitchen', from: 'studio', box: { left: 0, top: 150, width: 930, height: 620 } },
  { name: 'studio-bed', from: 'studio', box: { left: 760, top: 320, width: 840, height: 560 } },
];

/** The part of a crop each framing keeps: the whole, its top left, or its bottom right. */
const framings = {
  full: { x: 0, y: 0, part: 1 },
  left: { x: 0, y: 0, part: 0.8 },
  right: { x: 0.2, y: 0.2, part: 0.8 },
} as const;

async function makeCrops(): Promise<void> {
  for (const crop of crops) {
    for (const [framing, keep] of Object.entries(framings)) {
      const width = Math.round(crop.box.width * keep.part);
      const height = Math.round(crop.box.height * keep.part);
      await sharp(join(DIR, `${crop.from}-full.jpg`))
        .extract({
          left: crop.box.left + Math.round(crop.box.width * keep.x),
          top: crop.box.top + Math.round(crop.box.height * keep.y),
          width,
          height,
        })
        // Wide enough for the pipeline to keep it at the width a page shows.
        .resize({ width: 1200, kernel: 'lanczos3' })
        .jpeg({ quality: 82 })
        .toFile(join(DIR, `${crop.name}-${framing}.jpg`));
    }
  }
  // The studio in the two framings it didn't have, as the other originals were made.
  const studio = sharp(join(DIR, 'studio-full.jpg'));
  const { width = 1600, height = 900 } = await studio.metadata();
  const part = Math.round(width * 0.78);
  await studio
    .clone()
    .extract({ left: 0, top: 0, width: part, height })
    .jpeg({ quality: 80 })
    .toFile(join(DIR, 'studio-left.jpg'));
  await studio
    .clone()
    .extract({ left: width - part, top: 0, width: part, height })
    .jpeg({ quality: 80 })
    .toFile(join(DIR, 'studio-right.jpg'));
}

const INK = '#1f2430';
const QUIET = '#6b7280';

interface Room {
  x: number;
  y: number;
  w: number;
  h: number;
  name: string;
  size?: string;
}

/** A floor plan as a lister's would be: rooms as outlined boxes, each named, on white. */
function planSvg(title: string, rooms: Room[], doors: Array<[number, number, number, number]>) {
  const boxes = rooms
    .map(
      (room) => `
    <rect x="${room.x}" y="${room.y}" width="${room.w}" height="${room.h}" fill="#ffffff" stroke="${INK}" stroke-width="6"/>
    <text x="${room.x + room.w / 2}" y="${room.y + room.h / 2 - (room.size ? 6 : -8)}" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-size="26" fill="${INK}">${room.name}</text>
    ${room.size ? `<text x="${room.x + room.w / 2}" y="${room.y + room.h / 2 + 28}" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-size="20" fill="${QUIET}">${room.size}</text>` : ''}`,
    )
    .join('');
  // A door is a gap in a wall: a white line drawn over it.
  const gaps = doors
    .map(
      ([x1, y1, x2, y2]) =>
        `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#ffffff" stroke-width="10"/>`,
    )
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
    <rect width="1200" height="800" fill="#ffffff"/>
    <text x="60" y="70" font-family="DejaVu Sans, Arial, sans-serif" font-size="28" fill="${QUIET}">${title}</text>
    ${boxes}${gaps}
  </svg>`;
}

const plans: Record<string, string> = {
  // A two-bedroom apartment.
  'floor-plan-full': planSvg(
    'Floor plan · 72 m²',
    [
      { x: 60, y: 110, w: 520, h: 380, name: 'Living room and kitchen', size: '6.4 × 4.6 m' },
      { x: 580, y: 110, w: 300, h: 380, name: 'Bedroom 1', size: '3.7 × 4.6 m' },
      { x: 880, y: 110, w: 260, h: 380, name: 'Bedroom 2', size: '3.2 × 4.6 m' },
      { x: 60, y: 490, w: 300, h: 240, name: 'Balcony' },
      { x: 360, y: 490, w: 420, h: 240, name: 'Hall' },
      { x: 780, y: 490, w: 360, h: 240, name: 'Bathroom', size: '2.4 × 2.0 m' },
    ],
    [
      [420, 490, 500, 490],
      [640, 490, 720, 490],
      [900, 490, 980, 490],
      [780, 580, 780, 660],
      [150, 490, 250, 490],
    ],
  ),
  // A house, downstairs.
  'floor-plan-left': planSvg(
    'Floor plan · Ground floor',
    [
      { x: 60, y: 110, w: 440, h: 340, name: 'Living room', size: '5.2 × 4.0 m' },
      { x: 500, y: 110, w: 260, h: 340, name: 'Hall' },
      { x: 760, y: 110, w: 380, h: 200, name: 'Study', size: '3.6 × 2.4 m' },
      { x: 760, y: 310, w: 380, h: 140, name: 'Toilet' },
      { x: 60, y: 450, w: 700, h: 280, name: 'Kitchen and dining room', size: '8.2 × 3.4 m' },
      { x: 760, y: 450, w: 380, h: 280, name: 'Utility room' },
    ],
    [
      [500, 240, 500, 320],
      [760, 170, 760, 250],
      [760, 340, 760, 420],
      [580, 450, 680, 450],
      [760, 550, 760, 630],
    ],
  ),
  // A one-bedroom apartment.
  'floor-plan-right': planSvg(
    'Floor plan · 42 m²',
    [
      { x: 60, y: 110, w: 620, h: 360, name: 'Living room', size: '5.6 × 3.8 m' },
      { x: 680, y: 110, w: 460, h: 360, name: 'Bedroom', size: '4.0 × 3.8 m' },
      { x: 60, y: 470, w: 420, h: 260, name: 'Kitchen', size: '3.6 × 2.2 m' },
      { x: 480, y: 470, w: 300, h: 260, name: 'Hall' },
      { x: 780, y: 470, w: 360, h: 260, name: 'Shower room' },
    ],
    [
      [540, 470, 620, 470],
      [700, 470, 760, 470],
      [480, 560, 480, 640],
      [780, 560, 780, 640],
    ],
  ),
};

async function makePlans(): Promise<void> {
  for (const [name, svg] of Object.entries(plans)) {
    await sharp(Buffer.from(svg))
      .jpeg({ quality: 90 })
      .toFile(join(DIR, `${name}.jpg`));
  }
}

/** Made-up logos: a square mark, and a wide wordmark, the two shapes a real agency's takes. */
const logos: Record<string, string> = {
  // Liffey Quay: a square, a bridge's arches over water.
  'liffey-quay': `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
    <rect width="512" height="512" rx="72" fill="#0f3d3e"/>
    <path d="M96 300 a80 80 0 0 1 160 0 M256 300 a80 80 0 0 1 160 0" fill="none" stroke="#f4efe6" stroke-width="26" stroke-linecap="round"/>
    <path d="M80 190 H432" stroke="#f4efe6" stroke-width="26" stroke-linecap="round"/>
    <path d="M96 372 q40 -28 80 0 t80 0 t80 0 t80 0" fill="none" stroke="#e0a458" stroke-width="18" stroke-linecap="round"/>
  </svg>`,
  // Corrib Homes: a wordmark with a small roof.
  'corrib-homes': `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="320" viewBox="0 0 960 320">
    <rect width="960" height="320" fill="#ffffff"/>
    <path d="M60 190 L140 110 L220 190" fill="none" stroke="#b4432c" stroke-width="22" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M92 180 V240 H188 V180" fill="none" stroke="#1c2b4a" stroke-width="22" stroke-linejoin="round"/>
    <text x="270" y="170" font-family="DejaVu Sans, Arial, sans-serif" font-weight="700" font-size="104" letter-spacing="2" fill="#1c2b4a">CORRIB</text>
    <text x="274" y="240" font-family="DejaVu Sans, Arial, sans-serif" font-size="52" letter-spacing="19" fill="#b4432c">HOMES</text>
  </svg>`,
};

async function makeLogos(): Promise<void> {
  await mkdir(LOGO_DIR, { recursive: true });
  for (const [name, svg] of Object.entries(logos)) {
    await sharp(Buffer.from(svg))
      .png()
      .toFile(join(LOGO_DIR, `${name}.png`));
  }
}

await makeCrops();
await makePlans();
await makeLogos();
console.log('Seed pictures made.');
