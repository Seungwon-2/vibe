import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { cutoutPaleBackground } from './build-motion-atlases.mjs';
import { findOpaqueComponents, opaqueBounds } from './character-frame-utils.mjs';
import { BACK_FRAME_COUNTS, BACK_SHEET_SIZE, DEFAULT_BACK_BANDS, SQUAD_SHEETS } from './squad-back-sheet-layout.mjs';

/** @typedef {{data:Buffer,width:number,height:number}} RawFrame  RGBA, 4 channels */
/** @typedef {{left:number,top:number,width:number,height:number}} Rect */
/** @typedef {RawFrame & {bounds:{left:number,top:number,right:number,bottom:number}, footCenterX:number, label:string, relativeScale?:number}} MeasuredPose */

export const OUTPUT_FRAME_SIZE = 384;
export const OUTPUT_PIVOT_Y = 360;
export const TARGET_CONTENT_HEIGHT = 336;
export const TARGET_CONTENT_WIDTH = 368;
export const MAX_UPSCALE = 1.5;
export const MIN_NOISE_COMPONENT_PIXELS = 200;
export const DEFAULT_MERGE_GAP_PX = 10;
export const DEFAULT_BACKGROUND_TOLERANCE = 40;

const ROOT = process.cwd();
const TRANSPARENT = { r: 0, g: 0, b: 0, alpha: 0 };
const BAND_KINDS = /** @type {const} */ (['run', 'attack', 'reference']);
const OUTPUT_STEMS = { run: 'back-run', attack: 'back-attack', reference: 'back-idle' };
const PROOF_CELL = 192;
const PROOF_COLUMNS = 9;

/** @param {RawFrame} source @param {{top:number,bottom:number}} band @returns {RawFrame} full-width crop of rows [band.top, band.bottom) */
export function extractBand(source, band) {
  if (!Number.isInteger(band.top) || !Number.isInteger(band.bottom) || band.top < 0 ||
      band.bottom > source.height || band.bottom <= band.top) {
    throw new RangeError(`Invalid band ${JSON.stringify(band)} for ${source.width}x${source.height}.`);
  }
  const rowBytes = source.width * 4;
  const data = Buffer.from(source.data.subarray(band.top * rowBytes, band.bottom * rowBytes));
  return { data, width: source.width, height: band.bottom - band.top };
}

/** Clears (alpha=0) every opaque component smaller than minPixels. Mutates and returns frame. */
export function removeNoise(frame, minPixels = MIN_NOISE_COMPONENT_PIXELS) {
  for (const component of findOpaqueComponents(frame.data, frame.width, frame.height)) {
    if (component.size >= minPixels) continue;
    for (const index of component.pixels) frame.data[index * 4 + 3] = 0;
  }
  return frame;
}

/** @returns {Rect[]} left-to-right pose rects inside the band frame */
export function segmentPoses(frame, expectedCount, mergeGapPx = DEFAULT_MERGE_GAP_PX, label = 'band') {
  const { data, width, height } = frame;
  /** @type {{start:number,end:number}[]} */
  const runs = [];
  let start = -1;
  for (let x = 0; x <= width; x += 1) {
    let occupied = false;
    if (x < width) {
      for (let y = 0; y < height; y += 1) {
        if (data[(y * width + x) * 4 + 3] > 0) { occupied = true; break; }
      }
    }
    if (occupied && start < 0) start = x;
    if (!occupied && start >= 0) { runs.push({ start, end: x - 1 }); start = -1; }
  }
  /** @type {{start:number,end:number}[]} */
  const merged = [];
  for (const run of runs) {
    const previous = merged[merged.length - 1];
    if (previous && run.start - previous.end - 1 < mergeGapPx) previous.end = run.end;
    else merged.push({ ...run });
  }
  if (merged.length !== expectedCount) {
    const ranges = merged.map(({ start: left, end }) => `${left}-${end}`).join(', ');
    throw new Error(`${label}: expected ${expectedCount} poses but found ${merged.length} (x ranges: ${ranges}). ` +
      'Adjust bands/mergeGapPx in scripts/squad-back-sheet-layout.mjs or regenerate the sheet.');
  }
  return merged.map(({ start: left, end }) => ({ left, top: 0, width: end - left + 1, height }));
}

/** @returns {MeasuredPose} pose cropped to rect with opaque bounds and foot centre */
export function measurePose(frame, rect, label) {
  const data = Buffer.alloc(rect.width * rect.height * 4);
  for (let row = 0; row < rect.height; row += 1) {
    const from = ((rect.top + row) * frame.width + rect.left) * 4;
    frame.data.copy(data, row * rect.width * 4, from, from + rect.width * 4);
  }
  const bounds = opaqueBounds(data, rect.width, rect.height);
  if (!bounds) throw new Error(`${label} is empty`);
  const footTop = bounds.bottom - Math.floor((bounds.bottom - bounds.top + 1) * 0.2);
  let sumX = 0;
  let count = 0;
  for (let y = footTop; y <= bounds.bottom; y += 1) {
    for (let x = bounds.left; x <= bounds.right; x += 1) {
      if (data[(y * rect.width + x) * 4 + 3] === 0) continue;
      sumX += x;
      count += 1;
    }
  }
  return { data, width: rect.width, height: rect.height, bounds, footCenterX: sumX / count, label };
}

/**
 * Same scale for all poses; a pose's optional relativeScale shrinks or grows it against the others.
 * @param {MeasuredPose[]} poses @returns {Promise<Buffer[]>} 384x384 RGBA PNG buffers, one per pose
 */
export async function normalizePoses(poses) {
  const sizes = poses.map(({ bounds, footCenterX, relativeScale = 1 }) => ({
    w: bounds.right - bounds.left + 1,
    h: bounds.bottom - bounds.top + 1,
    rel: relativeScale,
    // Poses are centred on the feet, so the wider side from the foot centre decides the room needed.
    centredWidth: 2 * Math.max(footCenterX - bounds.left, bounds.right + 1 - footCenterX),
  }));
  const scale = Math.min(MAX_UPSCALE, TARGET_CONTENT_HEIGHT / Math.max(...sizes.map(({ h, rel }) => h * rel)),
    TARGET_CONTENT_WIDTH / Math.max(...sizes.map(({ centredWidth, rel }) => centredWidth * rel)));
  return Promise.all(poses.map(async (pose, index) => {
    const { w, h, rel } = sizes[index];
    const targetWidth = Math.max(1, Math.round(w * rel * scale));
    const targetHeight = Math.max(1, Math.round(h * rel * scale));
    const left = Math.round(OUTPUT_FRAME_SIZE / 2 - (pose.footCenterX - pose.bounds.left) * rel * scale);
    const top = OUTPUT_PIVOT_Y - targetHeight;
    if (left < 2 || top < 2 || left + targetWidth > OUTPUT_FRAME_SIZE - 2) {
      throw new Error(`${pose.label} exceeds the 384x384 canvas after alignment`);
    }
    const art = await sharp(pose.data, { raw: { width: pose.width, height: pose.height, channels: 4 } })
      .extract({ left: pose.bounds.left, top: pose.bounds.top, width: w, height: h })
      .resize(targetWidth, targetHeight, { kernel: 'lanczos3', fit: 'fill' })
      .png().toBuffer();
    return sharp({ create: { width: OUTPUT_FRAME_SIZE, height: OUTPUT_FRAME_SIZE, channels: 4, background: TRANSPARENT } })
      .composite([{ input: art, left, top }]).png().toBuffer();
  }));
}

function poseHeight({ bounds }) {
  return bounds.bottom - bounds.top + 1;
}

/** @param {MeasuredPose[]} runPoses */
function medianRunHeight(runPoses) {
  const heights = runPoses.map(poseHeight).sort((a, b) => a - b);
  const middle = Math.floor(heights.length / 2);
  return heights.length % 2 ? heights[middle] : (heights[middle - 1] + heights[middle]) / 2;
}

/** 9x2 checkerboard proof: run 1-8 + idle on top, attack 1-8 below, red baseline at y=180 per cell. */
async function makeProof(framesByKind) {
  const width = PROOF_COLUMNS * PROOF_CELL;
  const height = 2 * PROOF_CELL;
  const board = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      board.fill(((x >> 3) + (y >> 3)) % 2 === 0 ? 0xff : 0xe6, (y * width + x) * 3, (y * width + x) * 3 + 3);
    }
  }
  const cells = [
    ...framesByKind.run.map((frame, index) => ({ frame, column: index, row: 0 })),
    { frame: framesByKind.reference[0], column: 8, row: 0 },
    ...framesByKind.attack.map((frame, index) => ({ frame, column: index, row: 1 })),
  ];
  const baseline = await sharp({ create: { width: PROOF_CELL, height: 1, channels: 3, background: '#ff0000' } }).png().toBuffer();
  const composites = [];
  for (const { frame, column, row } of cells) {
    const small = await sharp(frame).resize(PROOF_CELL, PROOF_CELL, { kernel: 'lanczos3' }).png().toBuffer();
    composites.push({ input: small, left: column * PROOF_CELL, top: row * PROOF_CELL });
  }
  for (let row = 0; row < 2; row += 1) {
    for (let column = 0; column < PROOF_COLUMNS; column += 1) {
      composites.push({ input: baseline, left: column * PROOF_CELL, top: row * PROOF_CELL + OUTPUT_PIVOT_Y / 2 });
    }
  }
  return sharp(board, { raw: { width, height, channels: 3 } }).composite(composites).png().toBuffer();
}

async function saveOrCheck(relativePath, expected, checkOnly) {
  const file = path.join(ROOT, relativePath);
  if (checkOnly) {
    let actual = null;
    try { actual = await fs.readFile(file); } catch { /* reported below */ }
    if (!actual || !actual.equals(expected)) {
      throw new Error(`${relativePath} is missing or stale. Run npm run assets:squad.`);
    }
    return;
  }
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, expected);
}

/** @returns {Promise<string[]>} written (or verified) output paths */
export async function buildSquadBackFrames(sheet, checkOnly = false) {
  const sourcePath = path.join(ROOT, sheet.backSheetPath);
  try { await fs.access(sourcePath); } catch {
    throw new Error(`${sheet.backSheetPath} is missing. Complete P01-T02 first.`);
  }
  const metadata = await sharp(sourcePath).metadata();
  if (metadata.width !== BACK_SHEET_SIZE.width || metadata.height !== BACK_SHEET_SIZE.height) {
    throw new Error(`${sheet.slug}: back sheet must be 1536x1024`);
  }
  const { data, info } = await sharp(sourcePath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const source = { data, width: info.width, height: info.height };

  /** @type {MeasuredPose[]} */
  const poses = [];
  for (const kind of BAND_KINDS) {
    const band = { ...DEFAULT_BACK_BANDS[kind], ...sheet.bands?.[kind] };
    const frame = removeNoise(cutoutPaleBackground(extractBand(source, band),
      sheet.backgroundTolerance ?? DEFAULT_BACKGROUND_TOLERANCE));
    const rects = segmentPoses(frame, BACK_FRAME_COUNTS[kind], sheet.mergeGapPx ?? DEFAULT_MERGE_GAP_PX,
      `${sheet.slug}:${kind}`);
    poses.push(...rects.map((rect, index) => measurePose(frame, rect, `${sheet.slug}:${kind}:${index + 1}`)));
  }
  // The generator draws the standing pose larger than the running poses; match it to the median run height
  // so units do not visibly shrink when they switch from idle to running.
  const reference = poses[poses.length - 1];
  reference.relativeScale = medianRunHeight(poses.slice(0, BACK_FRAME_COUNTS.run)) / poseHeight(reference);
  const frames = await normalizePoses(poses);
  const framesByKind = {
    run: frames.slice(0, BACK_FRAME_COUNTS.run),
    attack: frames.slice(BACK_FRAME_COUNTS.run, BACK_FRAME_COUNTS.run + BACK_FRAME_COUNTS.attack),
    reference: frames.slice(BACK_FRAME_COUNTS.run + BACK_FRAME_COUNTS.attack),
  };

  const written = [];
  for (const kind of BAND_KINDS) {
    for (const [index, frame] of framesByKind[kind].entries()) {
      const relativePath = `public/assets/character/squad/${sheet.id}/${OUTPUT_STEMS[kind]}-${String(index + 1).padStart(2, '0')}.webp`;
      await saveOrCheck(relativePath, await sharp(frame).webp({ lossless: true, effort: 6 }).toBuffer(), checkOnly);
      written.push(relativePath);
    }
  }
  const proofPath = `assets/character/reference/squad/proof/${sheet.slug}-proof.png`;
  await saveOrCheck(proofPath, await makeProof(framesByKind), checkOnly);
  written.push(proofPath);
  return written;
}

export async function main(checkOnly = false) {
  for (const sheet of SQUAD_SHEETS) {
    try {
      const written = await buildSquadBackFrames(sheet, checkOnly);
      console.log(`${sheet.slug}: ${checkOnly ? 'verified' : 'wrote'} ${written.length} files`);
    } catch (error) {
      console.error(error instanceof Error ? error.message : error);
      process.exitCode = 1;
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  await main(process.argv.includes('--check'));
}
