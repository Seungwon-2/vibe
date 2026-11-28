import type Phaser from 'phaser';
import type { RunnerBiomeId } from '../runner/runnerTypes';

type Point = readonly [number, number];

const coinDesigns = {
  'dawn-city': {
    rim: 0xffc768, face: 0xb86b3a, ink: 0x55352e, light: 0xffefbd,
    outline: [[-9, -6], [-4, -10], [4, -10], [9, -6], [10, 2], [6, 9], [0, 11], [-6, 9], [-10, 2]],
  },
  'moonlit-forest': {
    rim: 0xe7dc8d, face: 0x82905a, ink: 0x284439, light: 0xfff4c5,
    outline: [[-11, -2], [-8, -8], [-4, -8], [0, -11], [4, -8], [8, -8], [11, -2], [9, 5], [4, 9], [0, 10], [-4, 9], [-9, 5]],
  },
  'crystal-mine': {
    rim: 0xffcc82, face: 0xbc79d2, ink: 0x50335f, light: 0xffebc0,
    outline: [[-6, -10], [6, -10], [11, -4], [10, 5], [5, 10], [-5, 10], [-10, 5], [-11, -4]],
  },
  'cloud-skyway': {
    rim: 0xffd88a, face: 0xb0bade, ink: 0x444d7b, light: 0xfff6d9,
    outline: [[-11, 2], [-9, -4], [-6, -5], [-3, -10], [3, -10], [7, -6], [8, -3], [11, 0], [10, 6], [5, 9], [-7, 9], [-10, 6]],
  },
  'starlight-rainbow': {
    rim: 0xffd28a, face: 0xa581da, ink: 0x4b346e, light: 0xfff1c6,
    outline: [[0, -11], [6, -8], [10, -3], [10, 4], [6, 9], [0, 11], [-6, 9], [-10, 4], [-10, -3], [-6, -8]],
  },
} as const satisfies Record<RunnerBiomeId, {
  rim: number; face: number; ink: number; light: number; outline: readonly Point[];
}>;

export function drawRunnerCoin(art: Phaser.GameObjects.Graphics, biomeId: RunnerBiomeId): void {
  const { rim, face, ink, light, outline } = coinDesigns[biomeId];
  const edge = outline.map(([x, y]) => ({ x, y }));
  const inlay = outline.map(([x, y]) => ({ x: x * .7, y: y * .7 }));
  // Gold edges identify currency across stages. The outline and inlay echo each environment.
  art.fillStyle(rim).fillPoints(edge, true);
  art.lineStyle(2, ink, 1).strokePoints(edge, true);
  art.fillStyle(face).fillPoints(inlay, true);
  art.lineStyle(1.5, light, 1).lineBetween(-5, -6, -2, -8);

  switch (biomeId) {
    case 'dawn-city':
      art.fillStyle(ink).fillRect(-3, -4, 6, 8);
      art.fillStyle(light).fillRect(-1.5, -2, 3, 4);
      art.lineStyle(1.5, ink).lineBetween(-4, -4, 4, -4).lineBetween(-4, 4, 4, 4);
      break;
    case 'moonlit-forest':
      art.fillStyle(light).fillTriangle(-4, 3, 0, -4, 5, -3).fillTriangle(-4, 3, 5, -3, 3, 2);
      art.lineStyle(1.3, ink).lineBetween(-4, 4, 3, -2);
      break;
    case 'crystal-mine':
      art.fillStyle(ink).fillTriangle(-5, -1, -2, -5, 3, -5).fillTriangle(-5, -1, 3, -5, 5, -1)
        .fillTriangle(-5, -1, 5, -1, 0, 5);
      art.fillStyle(light).fillTriangle(-3, -1, -1, -4, 2, -4).fillTriangle(-3, -1, 2, -4, 3, -1);
      break;
    case 'cloud-skyway':
      art.fillStyle(light).fillEllipse(-2, 2, 7, 5).fillEllipse(1, 0, 7, 7).fillEllipse(4, 2, 5, 4);
      art.lineStyle(1.3, ink).lineBetween(-4, 4, 5, 4);
      break;
    case 'starlight-rainbow':
      art.fillStyle(0x6cd8bd).fillTriangle(-6, 2, 3, -4, 6, -4).fillTriangle(-6, 2, 6, -4, 2, 2);
      art.fillStyle(light).fillTriangle(-3, 5, 4, -1, 6, -1).fillTriangle(-3, 5, 6, -1, 2, 5);
      break;
  }
}
