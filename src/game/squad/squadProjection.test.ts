import { describe, expect, it } from 'vitest';
import { pixelsPerMeterAtSquad, projectSquadPoint, screenXToWorldX } from './squadProjection';

describe('squad projection', () => {
  it('places the squad on the lower part of the portrait screen', () => {
    const point = projectSquadPoint(0, 0, 120, 120)!;
    expect(point.x).toBe(270);
    expect(point.y).toBeCloseTo(700, 5);
    expect(point.scale).toBeCloseTo(50, 5);
    expect(point.depth).toBe(12);
    expect(pixelsPerMeterAtSquad()).toBeCloseTo(50, 5);
    // rear rows of a full squad sit about 2.8m behind the leader and must stay above the 960px bottom edge
    expect(projectSquadPoint(0, 0, 120 - 2.8, 120)!.y).toBeLessThan(960);
  });

  it('draws farther points smaller and higher up', () => {
    const near = projectSquadPoint(0, 0, 10, 0)!;
    const far = projectSquadPoint(0, 0, 60, 0)!;
    expect(far.scale).toBeLessThan(near.scale);
    expect(far.y).toBeLessThan(near.y);
  });

  it('culls points behind the near plane or beyond the far plane', () => {
    expect(projectSquadPoint(0, 0, -11.5, 0)).toBeNull(); // depth 0.5 < near 1
    expect(projectSquadPoint(0, 0, 89, 0)).toBeNull(); // depth 101 > far 100
  });

  it('keeps the road symmetric and inverts screen x on the squad plane', () => {
    const left = projectSquadPoint(-5, 0, 30, 0)!;
    const right = projectSquadPoint(5, 0, 30, 0)!;
    expect(270 - left.x).toBeCloseTo(right.x - 270, 5);
    expect(screenXToWorldX(270 + 50)).toBeCloseTo(1, 5);
  });

  it('shifts the view when the camera follows the squad sideways', () => {
    expect(projectSquadPoint(4, 0, 120, 120, 4)!.x).toBe(270);
    expect(projectSquadPoint(0, 0, 120, 120, 2)!.x).toBeCloseTo(170, 5);
  });
});
