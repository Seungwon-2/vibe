import { describe, expect, it } from 'vitest';
import { pixelsPerMeterAtSquad, projectSquadPoint, screenXToWorldX } from './squadProjection';

describe('squad projection', () => {
  it('places the squad on the lower part of the portrait screen', () => {
    const point = projectSquadPoint(0, 0, 120, 120)!;
    expect(point.x).toBe(270);
    expect(point.y).toBeCloseTo(780.1, 5);
    expect(point.scale).toBeCloseTo(58.9, 5);
    expect(point.depth).toBe(10);
    expect(pixelsPerMeterAtSquad()).toBeCloseTo(58.9, 5);
  });

  it('draws farther points smaller and higher up', () => {
    const near = projectSquadPoint(0, 0, 10, 0)!;
    const far = projectSquadPoint(0, 0, 60, 0)!;
    expect(far.scale).toBeLessThan(near.scale);
    expect(far.y).toBeLessThan(near.y);
  });

  it('culls points behind the near plane or beyond the far plane', () => {
    expect(projectSquadPoint(0, 0, -9.5, 0)).toBeNull();
    expect(projectSquadPoint(0, 0, 91, 0)).toBeNull();
  });

  it('keeps the road symmetric and inverts screen x on the squad plane', () => {
    const left = projectSquadPoint(-5, 0, 30, 0)!;
    const right = projectSquadPoint(5, 0, 30, 0)!;
    expect(270 - left.x).toBeCloseTo(right.x - 270, 5);
    expect(screenXToWorldX(270 + 58.9)).toBeCloseTo(1, 5);
  });
});
