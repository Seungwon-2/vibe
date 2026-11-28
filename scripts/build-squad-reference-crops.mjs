import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { REFERENCE_PANEL_RECT, SQUAD_SHEETS } from './squad-back-sheet-layout.mjs';

const ROOT = process.cwd();
const MOTION_STUDY_SIZE = Object.freeze({ width: 1536, height: 1024 });

/** Crops each motion study's FRONT/SIDE/BACK reference panel into an upload-ready PNG. */
export async function buildReferenceCrops(checkOnly = false) {
  for (const sheet of SQUAD_SHEETS) {
    const source = path.join(ROOT, sheet.motionStudyPath);
    const { width, height } = await sharp(source).metadata();
    if (width !== MOTION_STUDY_SIZE.width || height !== MOTION_STUDY_SIZE.height) {
      throw new Error(`${sheet.slug}: motion study must be 1536x1024, got ${width}x${height}`);
    }
    const expected = await sharp(source).extract(REFERENCE_PANEL_RECT).png({ compressionLevel: 9 }).toBuffer();
    const output = path.join(ROOT, sheet.referencePanelPath);
    if (checkOnly) {
      let actual = null;
      try { actual = await fs.readFile(output); } catch { /* reported below */ }
      if (!actual || !actual.equals(expected)) {
        throw new Error(`${sheet.referencePanelPath} is missing or stale. Run npm run assets:squad-refs.`);
      }
    } else {
      await fs.mkdir(path.dirname(output), { recursive: true });
      await fs.writeFile(output, expected);
    }
    console.log(sheet.referencePanelPath);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  await buildReferenceCrops(process.argv.includes('--check'));
}
