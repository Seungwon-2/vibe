import { describe, expect, it } from 'vitest';
import { CHARACTERS } from '../characters/characterCatalog';
import { combineSquadPassives, getSquadPassive } from './squadPassives';

const DEFAULTS = {
  startUnitBonus: 0, crateDamageMultiplier: 1, bossDamageMultiplier: 1, gateIncrementBonus: 0, gateBonusEvery: 0, contactGuardEvery: 0,
};

describe('squad passives', () => {
  it('defines a named passive for every character', () => {
    for (const { id } of CHARACTERS) {
      const passive = getSquadPassive(id);
      expect(passive.name).not.toBe('');
      expect(passive.effectLabel).not.toBe('');
    }
  });

  it.each([
    ['player-default', { startUnitBonus: 2 }],
    ['goth-student', { crateDamageMultiplier: 1.2 }],
    ['cogane-rang', { bossDamageMultiplier: 1.1 }],
    ['hanayo-hiyori', { gateIncrementBonus: 1, gateBonusEvery: 2 }],
    ['tokino-mary', { contactGuardEvery: 5 }],
  ] as const)('gives %s only its own bonus', (characterId, bonus) => {
    const { startUnitBonus, crateDamageMultiplier, bossDamageMultiplier, gateIncrementBonus, gateBonusEvery, contactGuardEvery } =
      getSquadPassive(characterId);
    expect({ startUnitBonus, crateDamageMultiplier, bossDamageMultiplier, gateIncrementBonus, gateBonusEvery, contactGuardEvery })
      .toEqual({ ...DEFAULTS, ...bonus });
  });

  it('combines deployed passives: bonuses add, multipliers stack, the most frequent interval wins', () => {
    expect(combineSquadPassives(['player-default', 'hanayo-hiyori', 'tokino-mary'])).toEqual({
      startUnitBonus: 2, crateDamageMultiplier: 1, bossDamageMultiplier: 1, gateIncrementBonus: 1, gateBonusEvery: 2, contactGuardEvery: 5,
    });
    expect(combineSquadPassives(['goth-student', 'cogane-rang', 'hanayo-hiyori'])).toEqual({
      ...DEFAULTS, crateDamageMultiplier: 1.2, bossDamageMultiplier: 1.1, gateIncrementBonus: 1, gateBonusEvery: 2,
    });
    const doubled = combineSquadPassives(['player-default', 'player-default', 'goth-student', 'goth-student']);
    expect(doubled.startUnitBonus).toBe(4);
    expect(doubled.crateDamageMultiplier).toBeCloseTo(1.44, 10);
    expect(combineSquadPassives([])).toEqual(DEFAULTS);
  });
});
