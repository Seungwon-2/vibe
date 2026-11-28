import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const motionDirectory = new URL('../public/assets/character/game-motion/', import.meta.url);
const characters = ['goth-student', 'hanayo-hiyori'];
const sourceSize = 768;
// Covers the 96px game frame at 3x density, including camera zoom and giant mode.
const gameplaySize = 512;
const check = process.argv.includes('--check');

async function buildCharacter(id) {
  const source = new URL(`${id}/detail/`, motionDirectory);
  const target = new URL(`${id}/detail-gameplay/`, motionDirectory);
  const files = (await readdir(source)).filter((file) => /-\d+\.(png|webp)$/.test(file)).sort();
  if (files.length === 0) throw new Error(`${id}: no detail frames found`);
  if (!check) await mkdir(target, { recursive: true });

  for (const file of files) {
    const image = sharp(await readFile(new URL(file, source)));
    const { width, height, hasAlpha } = await image.metadata();
    if (width !== sourceSize || height !== sourceSize || !hasAlpha) {
      throw new Error(`${id}/${file}: expected a ${sourceSize}×${sourceSize} transparent source`);
    }

    const output = new URL(file.replace(/\.(png|webp)$/, '.webp'), target);
    const pixels = await image.resize(gameplaySize, gameplaySize, { kernel: 'lanczos3' })
      .webp({ lossless: true }).toBuffer();
    if (check) {
      if (!pixels.equals(await readFile(output))) throw new Error(`${id}/${file}: gameplay frame is outdated`);
    } else {
      await writeFile(output, pixels);
    }
  }

  console.log(`${id}: ${files.length} gameplay frames ${check ? 'verified' : 'generated'}`);
}

await Promise.all(characters.map(buildCharacter)).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
