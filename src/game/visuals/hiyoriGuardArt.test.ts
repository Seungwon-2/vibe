import type Phaser from 'phaser';
import { describe, expect, it, vi } from 'vitest';
import { drawHiyoriGuard } from './hiyoriGuardArt';

function makeArt() {
  const graphics = {
    fillStyle: vi.fn().mockReturnThis(),
    lineStyle: vi.fn().mockReturnThis(),
    fillEllipse: vi.fn(),
    strokeEllipse: vi.fn(),
    fillPoints: vi.fn(),
  };
  return { graphics, art: graphics as unknown as Phaser.GameObjects.Graphics };
}

const pose = { x: 170, feetY: 470, scale: 1, remainingMs: 500, rescuing: false, reducedMotion: false };

describe('Hiyori blossom guard artwork', () => {
  it('surrounds the player with a shield and petals without a collision ribbon', () => {
    const { graphics, art } = makeArt();
    drawHiyoriGuard(art, pose);
    expect(graphics.strokeEllipse).toHaveBeenLastCalledWith(170, 428, 98, 103);
    expect(graphics.fillPoints).toHaveBeenCalledTimes(8);
    expect(graphics.fillEllipse).toHaveBeenCalledTimes(7);
  });

  it('draws the rescue light rising from below the player and scales with the sprite', () => {
    const { graphics, art } = makeArt();
    drawHiyoriGuard(art, { ...pose, rescuing: true, feetY: 490, scale: 1.5 });
    expect(graphics.strokeEllipse).toHaveBeenLastCalledWith(170, 427, 147, 154.5);
    expect(graphics.fillPoints).toHaveBeenCalledTimes(14);
    const firstRibbon = graphics.fillPoints.mock.calls[0][0];
    expect(firstRibbon[0]).toEqual({ x: 158, y: 571 });
    expect(firstRibbon[24]).toEqual({ x: 122, y: 464.5 });
    expect(firstRibbon[12].x).toBeLessThan(firstRibbon[35].x);
  });
});
