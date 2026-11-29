import type { CharacterPassiveDefinition } from '../characters/characterAbilities';
import type { CharacterId } from '../characters/characterTypes';

export type SquadPassiveId = 'rin-reinforcements' | 'toa-crate-breaker' | 'rang-boss-hunter' | 'hiyori-gate-bloom' | 'mary-steadfast';
export type SquadPassiveDefinition = Readonly<{
  id: SquadPassiveId; name: string; effectLabel: string;
  icon: Exclude<CharacterPassiveDefinition['icon'], null>;
  startUnitBonus: number; crateDamageMultiplier: number; bossDamageMultiplier: number;
  gateIncrementBonus: number; gateBonusEvery: number; // extra gate growth on every Nth hit of one gate face; 0 = none
  contactGuardEvery: number; // 0 = no guard
}>;

const NO_BONUS = Object.freeze({
  startUnitBonus: 0, crateDamageMultiplier: 1, bossDamageMultiplier: 1, gateIncrementBonus: 0, gateBonusEvery: 0,
  contactGuardEvery: 0,
});

export const SQUAD_PASSIVES: Readonly<Record<CharacterId, SquadPassiveDefinition>> = Object.freeze({
  'player-default': Object.freeze({
    ...NO_BONUS, id: 'rin-reinforcements', name: '구름 지원군', effectLabel: '시작 부대원 +2명',
    icon: 'rin-cloud-tailwind', startUnitBonus: 2,
  }),
  'goth-student': Object.freeze({
    ...NO_BONUS, id: 'toa-crate-breaker', name: '고스트 해체반', effectLabel: '보급 상자 공격력 +20%',
    icon: 'toa-ghost-glide', crateDamageMultiplier: 1.2,
  }),
  'cogane-rang': Object.freeze({
    ...NO_BONUS, id: 'rang-boss-hunter', name: '호랑이 사냥꾼', effectLabel: '보스 공격력 +10%',
    icon: 'rang-tiger-spring', bossDamageMultiplier: 1.1,
  }),
  'hanayo-hiyori': Object.freeze({
    // Every second hit rather than every hit (2026-11-29): +1 on each hit gave about 50% more soldiers than any other hero.
    ...NO_BONUS, id: 'hiyori-gate-bloom', name: '벚꽃 개화', effectLabel: '같은 게이트를 2번 맞힐 때마다 숫자 +1 추가',
    icon: 'hiyori-blossom-ward', gateIncrementBonus: 1, gateBonusEvery: 2,
  }),
  'tokino-mary': Object.freeze({
    ...NO_BONUS, id: 'mary-steadfast', name: '곰인형 방패', effectLabel: '적과 부딪힐 때 5번 중 1번은 부대원이 줄지 않음',
    icon: 'mary-music-magnet', contactGuardEvery: 5,
  }),
});

export function getSquadPassive(characterId: CharacterId): SquadPassiveDefinition {
  return SQUAD_PASSIVES[characterId];
}

export type SquadCombinedPassive = Readonly<{
  startUnitBonus: number; crateDamageMultiplier: number; bossDamageMultiplier: number;
  gateIncrementBonus: number; gateBonusEvery: number; contactGuardEvery: number;
}>;

/** The smallest positive interval, so the most frequent effect wins; 0 when nobody has one. */
function mostFrequent(intervals: readonly number[]): number {
  const positive = intervals.filter((every) => every > 0);
  return positive.length > 0 ? Math.min(...positive) : 0;
}

/** Every deployed hero's passive applies: bonuses add, multipliers stack, and the most frequent interval wins. */
export function combineSquadPassives(characterIds: readonly CharacterId[]): SquadCombinedPassive {
  const passives = characterIds.map(getSquadPassive);
  return Object.freeze({
    startUnitBonus: passives.reduce((sum, passive) => sum + passive.startUnitBonus, 0),
    crateDamageMultiplier: passives.reduce((product, passive) => product * passive.crateDamageMultiplier, 1),
    bossDamageMultiplier: passives.reduce((product, passive) => product * passive.bossDamageMultiplier, 1),
    gateIncrementBonus: passives.reduce((sum, passive) => sum + passive.gateIncrementBonus, 0),
    gateBonusEvery: mostFrequent(passives.map(({ gateBonusEvery }) => gateBonusEvery)),
    contactGuardEvery: mostFrequent(passives.map(({ contactGuardEvery }) => contactGuardEvery)),
  });
}
