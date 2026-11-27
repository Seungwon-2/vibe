import { describe, expect, it } from 'vitest';
import { getFormationOffsets, getFormationRadius } from './squadFormation';

describe('squad formation', () => {
  it('places nobody for an empty squad and only the leader for one unit', () => {
    expect(getFormationOffsets(0)).toEqual([]);
    expect(getFormationOffsets(1)).toEqual([{ dx: 0, dz: 0.5 }]);
  });

  it('draws at most 80 distinct positions', () => {
    const offsets = getFormationOffsets(500);
    expect(offsets).toHaveLength(80);
    expect(new Set(offsets.map(({ dx, dz }) => `${dx.toFixed(6)}:${dz.toFixed(6)}`)).size).toBe(80);
  });

  it('grows the radius with the drawn squad and stops at the drawn cap', () => {
    expect(getFormationRadius(1)).toBe(0.45);
    expect(getFormationRadius(80)).toBeCloseTo(3.561, 3);
    expect(getFormationRadius(500)).toBe(getFormationRadius(80));
  });

  it('keeps every drawn unit within the formation radius laterally', () => {
    const radius = getFormationRadius(80);
    for (const { dx } of getFormationOffsets(80)) expect(Math.abs(dx)).toBeLessThanOrEqual(radius);
  });
});
