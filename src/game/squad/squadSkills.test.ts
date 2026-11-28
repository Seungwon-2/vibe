import { describe, expect, it } from 'vitest';
import { CHARACTERS } from '../characters/characterCatalog';
import { getSquadSkill, skillLevelMultiplier } from './squadSkills';

describe('squad skills', () => {
  it('gives every character a named skill with a 15-25 second cooldown', () => {
    const ids = new Set<string>();
    for (const { id } of CHARACTERS) {
      const skill = getSquadSkill(id);
      expect(skill.name).not.toBe('');
      expect(skill.description).not.toBe('');
      expect(skill.cooldownMs).toBeGreaterThanOrEqual(15_000);
      expect(skill.cooldownMs).toBeLessThanOrEqual(25_000);
      ids.add(skill.id);
    }
    expect(ids.size).toBe(CHARACTERS.length);
  });

  it('pairs damage skills with a range and buff skills with a duration', () => {
    for (const { id } of CHARACTERS) {
      const skill = getSquadSkill(id);
      if (skill.kind === 'shield' || skill.kind === 'rapid') expect(skill.durationMs).toBeGreaterThan(0);
      else expect(skill.power * skill.rangeM * skill.halfWidthM).toBeGreaterThan(0);
    }
  });

  it('scales skill power by 8% per level above 1', () => {
    expect(skillLevelMultiplier(1)).toBe(1);
    expect(skillLevelMultiplier(10)).toBeCloseTo(1.72, 10);
  });
});
