import type Phaser from 'phaser';
import { RUNNER_CONFIG } from '../runner/runnerConfig';

type GuardPose = Readonly<{
  x: number;
  feetY: number;
  scale: number;
  remainingMs: number;
  rescuing: boolean;
  reducedMotion: boolean;
}>;

const petalOffsets = [-2.58, -1.96, -1.14, -0.42, 0.36, 1.06, 1.94, 2.58];

const rescueRibbons = [
  { x: [-8, -11, -40, -32], startY: 54, endY: -17, brightness: 1 },
  { x: [8, 21, 10, 30], startY: 43, endY: -23, brightness: 0.76 },
] as const;
const ribbonLayers = [
  { halfWidth: 9, color: 0xf66bb9, alpha: 0.16 },
  { halfWidth: 3.6, color: 0xff9ecf, alpha: 0.65 },
  { halfWidth: 1.2, color: 0xffe9f4, alpha: 0.85 },
] as const;

function drawRescueRibbons(art: Phaser.GameObjects.Graphics, pose: GuardPose, opacity: number): void {
  for (const ribbon of rescueRibbons) {
    const [start, lower, upper, end] = ribbon.x;
    const samples = Array.from({ length: 25 }, (_, index) => {
      const t = index / 24;
      const u = 1 - t;
      const offset = u ** 3 * start + 3 * u ** 2 * t * lower + 3 * u * t ** 2 * upper + t ** 3 * end;
      return {
        x: pose.x + offset * pose.scale,
        y: pose.feetY + (ribbon.startY * u + ribbon.endY * t) * pose.scale,
        taper: (4 * t * u) ** 1.25 * (0.45 + 0.55 * t) * pose.scale,
      };
    });
    for (const layer of ribbonLayers) {
      const left = samples.map(({ x, y, taper }) => ({ x: x - layer.halfWidth * taper, y }));
      const right = samples.slice(1, -1).reverse().map(({ x, y, taper }) => ({ x: x + layer.halfWidth * taper, y }));
      art.fillStyle(layer.color, opacity * layer.alpha * ribbon.brightness).fillPoints([...left, ...right], true);
    }
  }
}

export function drawHiyoriGuard(art: Phaser.GameObjects.Graphics, pose: GuardPose): void {
  const { x, feetY, scale, remainingMs, rescuing, reducedMotion } = pose;
  const opacity = Math.min(1, remainingMs / 190);
  const progress = 1 - Math.min(1, remainingMs / RUNNER_CONFIG.hiyoriGuardEffectMs);
  const centerY = feetY - 42 * scale;
  const width = 98 * scale;
  const height = 103 * scale;

  if (rescuing) drawRescueRibbons(art, pose, opacity);

  art.fillStyle(0xffa6d2, opacity * 0.06).fillEllipse(x, centerY, width, height);
  art.lineStyle(9 * scale, 0xef61ad, opacity * 0.15).strokeEllipse(x, centerY, width + 4 * scale, height + 4 * scale);
  art.lineStyle(4 * scale, 0xff8fca, opacity * 0.64).strokeEllipse(x, centerY, width, height);
  art.lineStyle(1.4 * scale, 0xffe4f2, opacity * 0.94).strokeEllipse(x, centerY, width, height);

  for (const [index, angle] of petalOffsets.entries()) {
    const orbit = angle + (reducedMotion ? 0 : progress * 0.33);
    const petalX = x + Math.cos(orbit) * (width / 2 + (3 + index % 3 * 4) * scale);
    const petalY = centerY + Math.sin(orbit) * (height / 2 + 5 * scale);
    const size = (index % 3 === 1 ? 5.5 : 3.6) * scale;
    const points = [
      { x: petalX - size * 0.9, y: petalY + size * 0.65 },
      { x: petalX - size * 0.5, y: petalY - size * 0.6 },
      { x: petalX + size * 0.22, y: petalY - size },
      { x: petalX + size * 0.38, y: petalY - size * 0.55 },
      { x: petalX + size * 0.82, y: petalY - size * 0.7 },
      { x: petalX + size * 0.7, y: petalY + size * 0.2 },
    ];
    art.fillStyle(index % 2 === 0 ? 0xffd4e9 : 0xff9eca, opacity * 0.95).fillPoints(points, true);
  }

  const blossomX = x + width * 0.35;
  const blossomY = centerY - height * 0.365;
  art.fillStyle(0xffb6db, opacity * 0.92);
  for (let petal = 0; petal < 5; petal += 1) {
    const angle = petal * Math.PI * 0.4 - Math.PI / 2;
    art.fillEllipse(blossomX + Math.cos(angle) * 4.1 * scale, blossomY + Math.sin(angle) * 4.1 * scale,
      5.8 * scale, 5.3 * scale);
  }
  art.fillStyle(0xfff2f8, opacity).fillEllipse(blossomX, blossomY, 3.4 * scale, 3.4 * scale);
}
