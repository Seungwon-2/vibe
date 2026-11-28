import type Phaser from 'phaser';
import type { RunnerBiomeId } from '../runner/runnerTypes';
import type { RunnerBiomeDefinition } from './runnerBiomes';

// Illustration colors are deliberately separate from interactive hazard colors.
// Large, opaque forms retain clear edges without outlining every small detail.
const THEMES = {
  'dawn-city': { sky: 0xf3dfdb, zenith: 0x9899c4, far: 0xd3c5d1, face: 0xa29ab8, edge: 0x797495, light: 0xffe0a4, accent: 0xeab7a8 },
  'moonlit-forest': { sky: 0xd0e3d8, zenith: 0x728fa1, far: 0xb0c9bc, face: 0x7eaa99, edge: 0x55796f, light: 0xf5ebc7, accent: 0xc9dec0 },
  'crystal-mine': { sky: 0xa39ab6, zenith: 0x39374e, far: 0x726783, face: 0x7e7597, edge: 0x4a435d, light: 0xd6f3ec, accent: 0x84c7c4 },
  'cloud-skyway': { sky: 0xe3ecf3, zenith: 0x8baed3, far: 0xbbcedd, face: 0x9db3c9, edge: 0x748faa, light: 0xfff4d9, accent: 0xd5cedf },
  'starlight-rainbow': { sky: 0x313759, zenith: 0x111633, far: 0x434e79, face: 0x505781, edge: 0x777bac, light: 0xffe6bc, accent: 0xa3b7f3 },
} as const;

export const SCENERY_TILE_WIDTH = 960;
export const STARLIGHT_RAINBOW_BANDS = [0xe7acc9, 0xecd0a4, 0xb9dfce, 0x9fcfea, 0xc5aee5] as const;

type Art = Phaser.GameObjects.Graphics;
type Colors = (typeof THEMES)[RunnerBiomeId];

export function getScenerySkyColor(id: RunnerBiomeId): number { return THEMES[id].sky; }

function cloud(g: Art, x: number, y: number, scale: number, color: number): void {
  g.fillStyle(color).fillEllipse(x, y + 10 * scale, 108 * scale, 24 * scale)
    .fillEllipse(x - 24 * scale, y, 42 * scale, 34 * scale)
    .fillEllipse(x + 9 * scale, y - 7 * scale, 56 * scale, 46 * scale);
}

function mixColor(from: number, to: number, ratio: number): number {
  const channel = (shift: number) => Math.round((from >> shift & 255) * (1 - ratio) + (to >> shift & 255) * ratio);
  return channel(16) << 16 | channel(8) << 8 | channel(0);
}

function drawSkyGradient(g: Art, p: Colors): void {
  for (let band = 0; band < 30; band += 1) {
    const t = band / 29;
    g.fillStyle(mixColor(p.zenith, p.sky, 1 - (1 - t) ** 1.5))
      .fillRect(0, band * 13, SCENERY_TILE_WIDTH, 13);
  }
}

export function drawScenerySky(g: Art, biome: RunnerBiomeDefinition): void {
  const p = THEMES[biome.id];
  drawSkyGradient(g, p);
  // Still landmarks; no particle shimmer, blur filters or competing movement.
  if (biome.id === 'starlight-rainbow') {
    drawStarlightSky(g, p);
    return;
  }
  if (biome.id === 'moonlit-forest') {
    g.fillStyle(p.light, 0.14).fillCircle(730, 142, 91);
    g.fillStyle(p.light, 0.19).fillCircle(730, 142, 66);
    g.fillStyle(p.light).fillCircle(730, 142, 41);
    g.fillStyle(p.light, 0.14).fillEllipse(591, 174, 225, 14);
    for (const [x, y] of [[148, 154], [214, 129], [287, 173], [571, 153], [827, 104]]) {
      g.fillStyle(p.light, 0.78).fillCircle(x, y, 1.4);
    }
    return;
  }
  if (biome.id === 'crystal-mine') {
    g.fillStyle(p.accent, 0.11).fillEllipse(674, 270, 468, 200)
      .fillEllipse(172, 268, 288, 180);
    return;
  }
  g.fillStyle(p.light, 0.3).fillCircle(760, 157, 76);
  g.fillStyle(p.light).fillCircle(760, 157, 44);
  cloud(g, 194, 180, 0.86, 0xf5f5f0);
  cloud(g, 515, 138, 0.65, p.light);
  if (biome.id === 'cloud-skyway') {
    cloud(g, 60, 231, 1.8, 0xf1f8fc);
    cloud(g, 813, 254, 1.65, 0xf3f7fb);
    cloud(g, 374, 229, 1.4, 0xf5f8fa);
  }
}

function drawStarlightSky(g: Art, p: Colors): void {
  // Layered, low-opacity haze gives the stars depth without lighting up the lane.
  for (const [x, y, width, height, color] of [
    [88, 224, 530, 245, 0x6e5794],
    [360, 177, 570, 205, 0x655bb6],
    [676, 106, 640, 200, 0x5c69bd],
    [882, 44, 470, 164, 0x8173c4],
  ]) {
    g.fillStyle(color, 0.045);
    for (let ring = 0; ring < 8; ring += 1) {
      const scale = 1 - ring * 0.09;
      g.fillEllipse(x, y, width * scale, height * scale);
    }
  }

  const starLayers = [
    { count: 34, color: p.accent, alpha: 0.45, radius: 0.9 },
    { count: 21, color: 0xe4e9ff, alpha: 0.73, radius: 1.25 },
  ];
  for (const [layer, { count, color, alpha, radius }] of starLayers.entries()) {
    g.fillStyle(color, alpha);
    for (let index = 0; index < count; index += 1) {
      const seed = index + layer * 67;
      const x = 16 + (seed * 181 + seed * seed * 13) % 932;
      const y = 29 + (seed * 107 + seed * seed * 7) % 313;
      g.fillCircle(x, y, radius + (seed % 3) * 0.18);
    }
  }

  g.lineStyle(1, p.accent, 0.34).lineBetween(171, 150, 280, 92)
    .lineBetween(489, 132, 544, 102);

  // A fixed ribbon with a tapered profile and soft edges.
  const path = Array.from({ length: 33 }, (_, index) => {
    const t = index / 32;
    return {
      x: -14 + t * 988,
      y: 312 - t * 189 + Math.sin(t * Math.PI * 2) * 41,
      width: 58 - t * 42,
    };
  });
  const trace = (offset: number) => path.map(({ x, y, width }) => ({ x, y: y + width * offset }));
  const ribbon = (top: number, bottom: number) => [...trace(top), ...trace(bottom).reverse()];
  g.fillStyle(0xb19ae9, 0.14).fillPoints(ribbon(-0.86, 0.86), true);
  g.fillStyle(0xc4b7f8, 0.18).fillPoints(ribbon(-0.65, 0.65), true);
  for (const [band, color] of STARLIGHT_RAINBOW_BANDS.entries()) {
    const start = band / STARLIGHT_RAINBOW_BANDS.length - 0.5;
    const end = start + 1 / STARLIGHT_RAINBOW_BANDS.length;
    g.fillStyle(color, 0.79).fillPoints(ribbon(start, end), true);
  }
  g.lineStyle(1.5, 0xf8eaff, 0.62).strokePoints(trace(-0.5)).strokePoints(trace(0.5));

  for (const [x, y, size] of [[96, 188, 7], [280, 92, 8], [358, 237, 12], [544, 102, 6],
    [646, 218, 7], [744, 148, 12], [874, 94, 6], [913, 233, 8]]) {
    const waist = size * 0.21;
    g.fillStyle(p.accent, 0.12).fillCircle(x, y, size * 1.28);
    g.fillStyle(p.light, 0.14).fillCircle(x, y, size * 0.65);
    g.fillStyle(p.light, 0.93).fillPoints([
      { x, y: y - size }, { x: x + waist, y: y - waist },
      { x: x + size * 0.7, y }, { x: x + waist, y: y + waist },
      { x, y: y + size }, { x: x - waist, y: y + waist },
      { x: x - size * 0.7, y }, { x: x - waist, y: y - waist },
    ], true);
  }
}

function horizon(g: Art, color: number, alpha: number, peaks: readonly (readonly [number, number])[]): void {
  const points = peaks.map(([x, y]) => ({ x, y }));
  g.fillStyle(color, alpha).fillPoints([...points, { x: SCENERY_TILE_WIDTH, y: 382 }, { x: 0, y: 382 }], true);
}

function city(g: Art, p: Colors, layer: 'far' | 'middle'): void {
  if (layer === 'middle') {
    g.fillStyle(p.far, 0.82).fillRect(0, 353, SCENERY_TILE_WIDTH, 37);
    g.lineStyle(2, p.face, 0.62).lineBetween(0, 357, SCENERY_TILE_WIDTH, 357);
    for (const x of [64, 242, 459, 685, 880]) {
      g.fillStyle(p.face, 0.54).fillRoundedRect(x, 357, 54, 30, 11);
      g.fillStyle(p.far, 0.95).fillRoundedRect(x + 6, 362, 42, 25, 8);
    }
    return;
  }
  horizon(g, p.far, 0.74, [[0, 249], [147, 205], [317, 250], [487, 199], [669, 243], [824, 206], [960, 249]]);
  g.fillStyle(p.far).fillRect(0, 340, SCENERY_TILE_WIDTH, 29);
  for (const [x, roof, width] of [[19, 273, 88], [130, 223, 109], [321, 253, 104],
    [464, 263, 72], [570, 216, 112], [815, 247, 118]]) {
    g.fillStyle(p.face, 0.88).fillRect(x, roof, width, 346 - roof);
    g.fillStyle(p.far).fillRect(x + 5, roof + 8, width - 20, 338 - roof);
    g.fillStyle(p.edge, 0.9).fillTriangle(x - 5, roof + 5, x + width * 0.49, roof - 39, x + width + 5, roof + 5);
    g.fillStyle(p.face).fillTriangle(x - 3, roof + 4, x + width * 0.49, roof - 33, x + width * 0.53, roof + 4);
    for (const column of [0.23, 0.7]) {
      const windowX = x + width * column;
      g.fillStyle(p.light, 0.9).fillRoundedRect(windowX, roof + 19, 13, 21, 5);
      g.fillStyle(p.edge, 0.36).fillRect(windowX + 6, roof + 20, 1, 19);
    }
  }
  for (const [x, top, width] of [[264, 158, 62], [732, 129, 76]]) {
    const middle = x + width / 2;
    g.fillStyle(p.face).fillRect(x, top, width, 350 - top);
    g.fillStyle(p.far).fillRect(x + 6, top + 9, width * .59, 341 - top);
    g.fillStyle(p.edge).fillTriangle(x - 9, top + 3, middle, top - 57, x + width + 9, top + 3);
    g.fillStyle(p.face).fillTriangle(x - 3, top - 1, middle, top - 50, middle, top - 1);
    g.lineStyle(2, p.light, 0.9).lineBetween(middle, top - 69, middle, top - 56);
    g.fillStyle(p.edge).fillCircle(middle, top + 46, width * 0.34);
    g.fillStyle(p.light).fillCircle(middle, top + 46, width * 0.29);
    g.lineStyle(2, p.edge, .96).lineBetween(middle, top + 46, middle - 3, top + 33)
      .lineBetween(middle, top + 46, middle + 11, top + 50);
    g.fillStyle(p.edge).fillCircle(middle, top + 46, 2);
    g.fillStyle(p.face).fillRoundedRect(middle - 10, top + 91, 20, 40, 8);
  }
}

function forest(g: Art, p: Colors, layer: 'far' | 'middle'): void {
  if (layer === 'middle') {
    g.fillStyle(p.far, 0.49).fillEllipse(480, 367, 1030, 40);
    for (const [x, width] of [[0, 126], [218, 164], [465, 109], [746, 173], [960, 126]]) {
      g.fillStyle(p.face, 0.52).fillEllipse(x, 371, width, 32)
        .fillEllipse(x + width * 0.15, 362, width * .62, 37);
    }
    return;
  }
  horizon(g, p.far, .92, [[0, 265], [121, 211], [257, 247], [393, 214], [567, 276], [712, 222], [849, 248], [960, 265]]);
  for (const [x, y, width] of [[0, 188, 139], [132, 199, 124], [278, 162, 165],
    [446, 191, 116], [583, 215, 100], [815, 165, 147], [960, 188, 139]]) {
    g.fillStyle(p.edge, 0.68).fillTriangle(x - 13, 361, x - 5, y + 33, x + 13, 361);
    g.lineStyle(4, p.edge, .62).lineBetween(x, y + 97, x - 28, y + 52)
      .lineBetween(x, y + 83, x + 34, y + 43);
    g.fillStyle(p.face).fillEllipse(x, y, width, 77)
      .fillEllipse(x - width * 0.27, y + 29, width * .64, 64)
      .fillEllipse(x + width * 0.18, y + 24, width * .71, 66);
    g.fillStyle(p.accent, .73).fillEllipse(x - width * 0.17, y - 11, width * .62, 41);
  }
  for (const [x, y] of [[160, 310], [226, 281], [534, 310], [620, 289], [685, 320], [760, 285], [923, 318]]) {
    g.fillStyle(p.light, 0.24).fillCircle(x, y, 7);
    g.fillStyle(p.light, 0.87).fillCircle(x, y, 2.5);
  }
}

function crystal(g: Art, x: number, y: number, width: number, height: number, p: Colors): void {
  const facet = (points: readonly (readonly [number, number])[]) =>
    points.map(([dx, dy]) => ({ x: x + width * dx, y: y - height * dy }));
  g.fillStyle(p.edge).fillPoints(facet([[0, 0], [.06, .61], [.34, .87], [.69, .83], [.92, .55], [1, 0]]), true);
  g.fillStyle(p.accent).fillPoints(facet([[.07, .04], [.12, .57], [.37, .8], [.54, .53], [.51, .04]]), true);
  g.fillStyle(p.face).fillPoints(facet([[.54, .04], [.58, .54], [.7, .77], [.86, .54], [.93, .04]]), true);
  g.fillStyle(p.light, .84).fillPoints(facet([[.16, .6], [.37, .8], [.67, .77], [.54, .57]]), true);
}

function mine(g: Art, p: Colors, layer: 'far' | 'middle'): void {
  if (layer === 'middle') {
    g.fillStyle(p.far, .65).fillRect(0, 351, SCENERY_TILE_WIDTH, 35);
    for (const x of [41, 361, 681]) {
      // Timber support frame with a clear opening and warm work light.
      g.fillStyle(0x4b4059, .86).fillPoints([
        { x, y: 358 }, { x: x + 15, y: 161 }, { x: x + 57, y: 126 },
        { x: x + 214, y: 126 }, { x: x + 255, y: 161 }, { x: x + 274, y: 358 },
        { x: x + 259, y: 358 }, { x: x + 240, y: 168 }, { x: x + 208, y: 142 },
        { x: x + 61, y: 142 }, { x: x + 29, y: 168 }, { x: x + 16, y: 358 },
      ], true);
      g.lineStyle(3, 0xad8690, .63).lineBetween(x + 17, 163, x + 61, 130)
        .lineBetween(x + 62, 130, x + 209, 130).lineBetween(x + 242, 169, x + 261, 350);
      g.fillStyle(0xe7b285, .15).fillEllipse(x + 135, 198, 103, 93);
      g.lineStyle(2, p.edge).lineBetween(x + 135, 141, x + 135, 157);
      g.fillStyle(p.edge).fillRoundedRect(x + 126, 157, 18, 23, 4);
      g.fillStyle(0xf2c69b, .94).fillRoundedRect(x + 129, 161, 12, 15, 3);
    }
    // Rails belong to the distant service track, above the foreground runner lane.
    g.lineStyle(3, 0x544b66, .63).lineBetween(0, 356, SCENERY_TILE_WIDTH, 356)
      .lineBetween(0, 380, SCENERY_TILE_WIDTH, 380);
    for (let x = 0; x < SCENERY_TILE_WIDTH; x += 60) {
      g.lineStyle(4, p.edge, .49).lineBetween(x, 360, x + 23, 376);
    }
    g.lineStyle(1, 0xc8bac6, .68).lineBetween(0, 355, SCENERY_TILE_WIDTH, 355)
      .lineBetween(0, 379, SCENERY_TILE_WIDTH, 379);
    return;
  }
  const ceiling = [
    { x: 0, y: 153 }, { x: 76, y: 128 }, { x: 153, y: 134 }, { x: 230, y: 99 },
    { x: 328, y: 108 }, { x: 397, y: 157 }, { x: 496, y: 145 }, { x: 571, y: 108 },
    { x: 683, y: 122 }, { x: 764, y: 92 }, { x: 878, y: 122 }, { x: 960, y: 153 },
  ];
  g.fillStyle(p.face, .65).fillPoints([{ x: 0, y: 0 }, ...ceiling.map(({ x, y }) => ({ x, y: y + 19 })),
    { x: SCENERY_TILE_WIDTH, y: 0 }], true);
  g.fillStyle(p.edge).fillPoints([{ x: 0, y: 0 }, ...ceiling, { x: SCENERY_TILE_WIDTH, y: 0 }], true);
  for (const [x, y, width] of [[10, 109, 94], [181, 101, 154], [365, 123, 176], [618, 105, 114], [804, 108, 143]]) {
    g.fillStyle(p.face, .52).fillTriangle(x, y - 35, x + width, y - 19, x + width * .46, y);
    g.lineStyle(2, p.far, .64).lineBetween(x + 7, y - 34, x + width * .46, y - 8)
      .lineBetween(x + width * .46, y - 8, x + width - 8, y - 19);
  }
  horizon(g, p.far, .58, [[0, 293], [137, 232], [266, 263], [381, 205], [515, 292],
    [676, 231], [805, 267], [914, 212], [960, 293]]);
  for (const [x, width, height] of [[18, 63, 91], [66, 52, 128], [273, 73, 103], [477, 76, 132],
    [538, 62, 92], [773, 73, 107], [865, 73, 126]]) {
    g.fillStyle(p.accent, .13).fillEllipse(x + width * .46, 345 - height * .46, width * 1.53, height * 1.24);
    crystal(g, x, 350, width, height, p);
  }
}

function sky(g: Art, p: Colors, layer: 'far' | 'middle'): void {
  if (layer === 'middle') {
    for (const [x, y, scale] of [[0, 352, 1.35], [170, 350, 1.45],
      [407, 348, 1.48], [640, 351, 1.31], [814, 350, 1.48], [960, 352, 1.35]]) {
      cloud(g, x, y, scale, 0xf0f6fa);
    }
    return;
  }
  for (const [x, y, width] of [[56, 261, 139], [284, 221, 154], [556, 251, 158], [780, 203, 143]]) {
    const mid = x + width / 2;
    g.fillStyle(p.far).fillEllipse(mid, y + 30, width + 18, 24);
    g.fillStyle(p.face).fillTriangle(x + 5, y + 36, x + width - 5, y + 36, mid - 7, y + 98);
    g.fillStyle(p.accent).fillTriangle(mid - 7, y + 98, x + width - 5, y + 36, mid + 21, y + 44);
    g.fillStyle(p.face).fillTriangle(x, y - 29, mid, y - 84, x + width, y - 29);
    g.fillStyle(p.light).fillTriangle(x + 12, y - 32, mid, y - 75, x + width - 12, y - 32);
    g.fillStyle(p.face).fillRect(x + 12, y - 28, width - 24, 59);
    for (const offset of [.22, .44, .68]) {
      g.fillStyle(p.sky).fillRoundedRect(x + width * offset - 2, y - 18, 21, 49, 10);
      g.fillStyle(p.light).fillRect(x + width * offset - 6, y - 26, 3, 53);
    }
    g.lineStyle(3, p.edge, .57).lineBetween(x + 6, y + 31, x + width - 6, y + 31);
    cloud(g, x + width * .82, y + 53, .58, 0xf5f8fc);
  }
}

function starlight(g: Art, p: Colors, layer: 'far' | 'middle'): void {
  if (layer === 'far') {
    horizon(g, p.far, 0.53, [[0, 337], [113, 315], [247, 333], [398, 301], [528, 326], [637, 313], [788, 339], [888, 317], [960, 337]]);
    for (const [x, y, width] of [[0, 351, 145], [219, 359, 218], [445, 345, 181], [714, 350, 230], [960, 351, 145]]) {
      g.fillStyle(p.far, 0.91).fillEllipse(x, y, width, 43)
        .fillEllipse(x + width * .12, y - 11, width * .59, 43);
      g.fillStyle(p.edge, .32).fillEllipse(x + width * .12, y - 23, width * .46, 10);
    }
    return;
  }
  for (const [x, y, width] of [[0, 378, 130], [233, 380, 196], [492, 372, 167], [757, 378, 190], [960, 378, 130]]) {
    g.fillStyle(p.face, .72).fillEllipse(x, y, width, 32)
      .fillEllipse(x - width * .12, y - 10, width * .54, 31);
    g.fillStyle(p.edge, .43).fillEllipse(x - width * .12, y - 20, width * .43, 8);
  }
}

export function drawSceneryLayer(g: Art, biome: RunnerBiomeDefinition, layer: 'far' | 'middle'): void {
  const draw = { 'dawn-city': city, 'moonlit-forest': forest, 'crystal-mine': mine, 'cloud-skyway': sky,
    'starlight-rainbow': starlight };
  draw[biome.id](g, THEMES[biome.id], layer);
}
