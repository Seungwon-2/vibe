import { describe, expect, it } from 'vitest';
import { SQUAD_CONFIG } from './squadConfig';
import { SQUAD_COURSE, getSectionForZ } from './squadCourse';

const isAscending = (values: readonly number[]) => values.every((value, index) => index === 0 || values[index - 1] < value);

describe('squad course', () => {
  it('lists every entity in ascending z order', () => {
    for (const list of [SQUAD_COURSE.gates, SQUAD_COURSE.waves, SQUAD_COURSE.crates, SQUAD_COURSE.bosses]) {
      expect(isAscending(list.map(({ z }) => z))).toBe(true);
    }
  });

  it('has 15 gates, 12 waves, 6 crates and three bosses ending in the final boss', () => {
    expect(SQUAD_COURSE.gates).toHaveLength(15);
    expect(SQUAD_COURSE.waves).toHaveLength(12);
    expect(SQUAD_COURSE.crates).toHaveLength(6);
    expect(SQUAD_COURSE.bosses.map(({ z }) => z)).toEqual([600, 1200, 1800]);
    expect(SQUAD_COURSE.bosses.map(({ kind }) => kind)).toEqual(['mid', 'mid', 'final']);
  });

  it('keeps every entity on the 1,800m road', () => {
    const all = [...SQUAD_COURSE.gates, ...SQUAD_COURSE.waves, ...SQUAD_COURSE.crates, ...SQUAD_COURSE.bosses];
    for (const { z } of all) {
      expect(z).toBeGreaterThan(0);
      expect(z).toBeLessThanOrEqual(1800);
    }
    for (const { x } of [...SQUAD_COURSE.waves, ...SQUAD_COURSE.crates]) {
      expect(Math.abs(x)).toBeLessThanOrEqual(SQUAD_CONFIG.roadHalfWidthM);
    }
  });

  it('uses only x2 and x3 multiply gates', () => {
    for (const gate of SQUAD_COURSE.gates) {
      for (const side of [gate.left, gate.right]) {
        if (side.kind === 'multiply') expect([2, 3]).toContain(side.factor);
      }
    }
  });

  it('never places a gate, crate or boss at the same z', () => {
    const zs = [...SQUAD_COURSE.gates, ...SQUAD_COURSE.crates, ...SQUAD_COURSE.bosses].map(({ z }) => z);
    expect(new Set(zs).size).toBe(zs.length);
  });

  it('switches sections at 600m and 1,200m', () => {
    expect(getSectionForZ(0)).toBe(1);
    expect(getSectionForZ(599.9)).toBe(1);
    expect(getSectionForZ(600)).toBe(2);
    expect(getSectionForZ(1199.9)).toBe(2);
    expect(getSectionForZ(1200)).toBe(3);
    expect(getSectionForZ(1800)).toBe(3);
  });
});
