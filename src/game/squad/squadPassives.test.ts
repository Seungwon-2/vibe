import { describe, expect, it } from 'vitest';
import { CHARACTERS } from '../characters/characterCatalog';
import { getSquadPassive } from './squadPassives';

const DEFAULTS = { startUnitBonus: 0, crateDamageMultiplier: 1, bossDamageMultiplier: 1, gateIncrementBonus: 0, contactGuardEvery: 0 };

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
    ['hanayo-hiyori', { gateIncrementBonus: 1 }],
    ['tokino-mary', { contactGuardEvery: 5 }],
  ] as const)('gives %s only its own bonus', (characterId, bonus) => {
    const { startUnitBonus, crateDamageMultiplier, bossDamageMultiplier, gateIncrementBonus, contactGuardEvery } =
      getSquadPassive(characterId);
    expect({ startUnitBonus, crateDamageMultiplier, bossDamageMultiplier, gateIncrementBonus, contactGuardEvery })
      .toEqual({ ...DEFAULTS, ...bonus });
  });
});
