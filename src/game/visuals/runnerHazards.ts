import type Phaser from 'phaser';
import type { HazardDefinition } from '../runner/hazardTypes';
import type { RunnerBiomeDefinition } from './runnerBiomes';

type Art = Phaser.GameObjects.Graphics;
type Point = readonly [number, number];

const materials = {
  'dawn-city': { shade: 0x533446, face: 0x986570, light: 0xe0af9f },
  'moonlit-forest': { shade: 0x443b37, face: 0x78614d, light: 0xa7b979 },
  'crystal-mine': { shade: 0x603449, face: 0xa4689b, light: 0xeabaff },
  'cloud-skyway': { shade: 0x4c5b82, face: 0x8b99b7, light: 0xe1dfd5 },
  'starlight-rainbow': { shade: 0x3f325e, face: 0x795ca7, light: 0xc7a9ef },
} as const;
type Material = (typeof materials)[RunnerBiomeDefinition['id']];

const tallProfiles = {
  'dawn-city': [[2, 0], [2, .08], [4, .09], [4, .92], [2, .93], [2, 1]],
  'moonlit-forest': [[7, 0], [2, .15], [7, .24], [4, .38], [8, .54], [3, .7], [7, .84], [2, 1]],
  'crystal-mine': [[8, 0], [2, .09], [5, .33], [2, .49], [6, .69], [3, .86], [8, 1]],
  'cloud-skyway': [[2, 0], [2, .1], [6, .12], [6, .88], [2, .9], [2, 1]],
  'starlight-rainbow': [[6, 0], [2, .18], [7, .32], [4, .45], [2, .69], [7, .83], [4, 1]],
} as const satisfies Record<RunnerBiomeDefinition['id'], readonly Point[]>;

function polygon(art: Art, color: number, points: readonly Point[]): void {
  art.fillStyle(color).fillPoints(points.map(([x, y]) => ({ x, y })), true);
}

function crystal(art: Art, x: number, y: number, w: number, h: number, surface: Material): void {
  polygon(art, surface.shade, [[x, y + h], [x + 2, y + h * .28], [x + w * .31, y],
    [x + w * .72, y + 1], [x + w, y + h * .33], [x + w - 2, y + h]]);
  polygon(art, surface.face, [[x + 3, y + h - 2], [x + 3, y + h * .32],
    [x + w * .53, y + h * .43], [x + w * .51, y + h - 2]]);
  polygon(art, surface.light, [[x + 3, y + h * .32], [x + w * .32, y + 2],
    [x + w * .7, y + 3], [x + w - 3, y + h * .32], [x + w * .53, y + h * .43]]);
}

function drawLow(art: Art, biome: RunnerBiomeDefinition, surface: Material): void {
  const { shade, face, light } = surface;
  const outline = biome.palette.hazardContrast;
  switch (biome.id) {
    case 'dawn-city':
      polygon(art, outline, [[3, 13], [8, 6], [38, 6], [43, 13], [43, 45], [3, 45]]);
      art.fillStyle(shade).fillRect(6, 13, 34, 29);
      art.fillStyle(face).fillRect(5, 13, 36, 7).fillRect(6, 36, 34, 6);
      art.lineStyle(2, light).lineBetween(8, 9, 37, 9);
      for (const x of [12, 23, 34]) {
        art.fillStyle(face).fillRoundedRect(x - 3, 18, 6, 19, 2);
        art.fillStyle(0xffd092).fillRect(x - 2, 21, 4, 4);
      }
      break;
    case 'moonlit-forest':
      polygon(art, outline, [[2, 30], [7, 15], [17, 7], [35, 12], [43, 22], [42, 39], [35, 45], [12, 43]]);
      polygon(art, shade, [[5, 30], [11, 16], [17, 10], [35, 15], [40, 27], [36, 42], [13, 39]]);
      polygon(art, light, [[8, 17], [17, 10], [34, 14], [38, 20], [23, 17], [13, 22]]);
      art.fillStyle(face).fillEllipse(33, 29, 17, 23);
      art.fillStyle(0xd4af7f).fillEllipse(33, 29, 12, 17);
      art.fillStyle(face).fillEllipse(33, 29, 5, 8);
      art.lineStyle(2, face).lineBetween(8, 30, 21, 27).lineBetween(12, 36, 24, 35);
      break;
    case 'crystal-mine':
      polygon(art, outline, [[2, 39], [12, 31], [35, 33], [44, 39], [43, 45], [4, 45]]);
      crystal(art, 12, 6, 25, 36, surface);
      crystal(art, 3, 22, 16, 21, surface);
      crystal(art, 30, 25, 13, 18, surface);
      break;
    case 'cloud-skyway':
      polygon(art, outline, [[2, 21], [13, 9], [33, 9], [44, 21], [41, 44], [5, 44]]);
      polygon(art, shade, [[5, 22], [14, 12], [32, 12], [41, 22], [38, 41], [8, 41]]);
      polygon(art, face, [[8, 23], [38, 23], [34, 34], [12, 34]]);
      polygon(art, light, [[5, 22], [14, 12], [32, 12], [41, 22]]);
      art.lineStyle(2, 0xffdaa0).lineBetween(12, 37, 34, 37);
      break;
    case 'starlight-rainbow':
      polygon(art, outline, [[2, 38], [7, 24], [16, 10], [27, 7], [40, 17], [44, 41], [33, 45], [10, 45]]);
      polygon(art, shade, [[6, 37], [11, 25], [18, 13], [27, 10], [37, 19], [41, 39], [32, 42], [11, 42]]);
      polygon(art, face, [[11, 25], [18, 13], [27, 10], [32, 17], [24, 26], [14, 33]]);
      polygon(art, 0x71c9c2, [[11, 34], [24, 24], [36, 20], [31, 25], [18, 35]]);
      art.lineStyle(2, light).lineBetween(13, 38, 33, 29);
      break;
  }
}

function chevron(art: Art, center: number, y: number, up: boolean): void {
  const tip = y + (up ? -5 : 5);
  const ends = y + (up ? 4 : -4);
  art.lineBetween(center - 9, ends, center, tip).lineBetween(center, tip, center + 9, ends);
}

function drawTall(art: Art, biome: RunnerBiomeDefinition, surface: Material,
  width: number, bottom: number, overhead: boolean): void {
  const { shade, face, light } = surface;
  const outline = biome.palette.hazardContrast;
  const center = width / 2;
  const signal = 0xffd38a;
  const left: Point[] = tallProfiles[biome.id].map(([x, y]) => [x, 8 + y * (bottom - 13)]);
  const right: Point[] = left.map(([x, y]) => [width - x, y]);
  polygon(art, outline, [[9, 1], [width - 9, 1], ...right, [width - 7, bottom - 2],
    [7, bottom - 2], ...left.slice().reverse()]);
  polygon(art, shade, [[9, 5], [width - 9, 5], ...right.map(([x, y]): Point => [x - 3, y]),
    [width - 8, bottom - 5], [8, bottom - 5], ...left.slice().reverse().map(([x, y]): Point => [x + 3, y])]);
  art.fillStyle(face).fillRect(10, 7, width - 20, bottom - 14);
  art.fillStyle(light, .28).fillRect(10, 8, 4, bottom - 16);

  for (let y = 24; y < bottom - 19; y += overhead ? 62 : 44) {
    switch (biome.id) {
      case 'dawn-city':
        art.fillStyle(shade).fillRect(12, y - 12, width - 24, 5).fillRect(12, y + 7, width - 24, 5);
        for (const x of [15, width - 20]) {
          art.fillStyle(outline).fillRect(x, y - 7, 5, 14);
          art.fillStyle(light).fillRect(x + 1, y - 5, 2, 9);
        }
        break;
      case 'moonlit-forest':
        polygon(art, shade, [[9, y - 12], [20, y - 10], [width - 9, y + 5],
          [width - 9, y + 12], [width - 20, y + 11], [9, y - 5]]);
        polygon(art, light, [[10, y - 11], [22, y - 15], [center, y - 7], [23, y - 6]]);
        art.lineStyle(2, light, .7).lineBetween(width - 22, y + 6, width - 10, y + 9);
        break;
      case 'crystal-mine':
        art.fillStyle(shade).fillRect(7, y - 12, width - 14, 24);
        art.lineStyle(2, 0xc17d63).lineBetween(8, y - 10, width - 8, y - 10);
        crystal(art, center - 15, y - 12, 30, 25, surface);
        break;
      case 'cloud-skyway':
        polygon(art, light, [[9, y - 12], [width - 9, y - 12], [width - 16, y - 5], [16, y - 5]]);
        art.fillStyle(shade).fillRect(10, y + 6, width - 20, 7);
        art.fillStyle(light, .65).fillRect(center - 2, y + 7, 4, 5);
        break;
      case 'starlight-rainbow':
        polygon(art, 0x68b4bd, [[10, y + 5], [width - 10, y - 10], [width - 9, y - 5], [10, y + 10]]);
        art.lineStyle(2, light, .77).lineBetween(11, y + 12, width - 11, y - 1);
        break;
    }
    art.lineStyle(4, outline, .9);
    chevron(art, center, y, !overhead);
    art.lineStyle(2, signal);
    chevron(art, center, y, !overhead);
  }

  if (overhead) {
    // The bottom rim marks the slide clearance regardless of the material.
    art.fillStyle(shade).fillRoundedRect(2, bottom - 16, width - 4, 14, 4);
    art.fillStyle(signal).fillCircle(10, bottom - 10, 2.8).fillCircle(width - 10, bottom - 10, 2.8);
    art.lineStyle(4, outline).lineBetween(2, bottom - 2, width - 2, bottom - 2);
    art.lineStyle(2, light).lineBetween(5, bottom - 5, width - 5, bottom - 5);
  } else {
    art.fillStyle(shade).fillRoundedRect(3, bottom - 10, width - 6, 8, 3);
    art.fillStyle(signal).fillCircle(10, bottom - 6, 2).fillCircle(width - 10, bottom - 6, 2);
    art.lineStyle(4, outline).lineBetween(2, 2, width - 2, 2);
    art.lineStyle(2, light).lineBetween(8, 6, width - 8, 6);
  }
}

export function drawRunnerHazard(
  graphics: Art,
  definition: HazardDefinition,
  biome: RunnerBiomeDefinition,
  visualHeight = definition.height,
  slideOpeningHeight = 54,
): void {
  const surface = materials[biome.id];
  if (definition.kind === 'ground') {
    drawLow(graphics, biome, surface);
    return;
  }
  const overhead = definition.kind === 'overhead';
  const bottom = overhead ? visualHeight - slideOpeningHeight : visualHeight;
  if (bottom < 24) return;
  drawTall(graphics, biome, surface, definition.width, bottom, overhead);
}
