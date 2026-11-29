import type { CharacterId } from '../characters/characterTypes';

export type SquadSkillId = 'rin-cloud-storm' | 'toa-phantom-pierce' | 'rang-bell-shockwave' | 'hiyori-blossom-ward' | 'mary-encore';
export type SquadSkillKind = 'area' | 'pierce' | 'shockwave' | 'shield' | 'rapid';
export type SquadSkillDefinition = Readonly<{
  id: SquadSkillId; name: string; description: string; kind: SquadSkillKind; cooldownMs: number;
  power: number; rangeM: number; halfWidthM: number; bossMultiplier: number; durationMs: number; pushBackM: number;
}>;

const NO_EFFECT = Object.freeze({ power: 0, rangeM: 0, halfWidthM: 0, bossMultiplier: 1, durationMs: 0, pushBackM: 0 });

// Balance changes adjust these values only. Ranges are metres ahead of the squad; halfWidthM is measured from the squad centre.
// Damage skills hit bosses for about a third of the stage 1 boss at Lv1 (2026-11-29; was x5, which barely scratched a boss).
export const SQUAD_SKILLS: Readonly<Record<CharacterId, SquadSkillDefinition>> = Object.freeze({
  'player-default': Object.freeze({
    ...NO_EFFECT, id: 'rin-cloud-storm', name: '구름 폭풍', description: '앞쪽 넓은 범위의 적에게 피해', kind: 'area',
    cooldownMs: 20_000, power: 40, rangeM: 25, halfWidthM: 4, bossMultiplier: 60,
  }),
  'goth-student': Object.freeze({
    ...NO_EFFECT, id: 'toa-phantom-pierce', name: '유령 일점사', description: '부대 앞 직선의 적을 모두 꿰뚫음', kind: 'pierce',
    cooldownMs: 15_000, power: 60, rangeM: 40, halfWidthM: 0.8, bossMultiplier: 40,
  }),
  'cogane-rang': Object.freeze({
    ...NO_EFFECT, id: 'rang-bell-shockwave', name: '방울 충격파', description: '가까운 적에게 피해를 주고 뒤로 밀어냄', kind: 'shockwave',
    cooldownMs: 18_000, power: 30, rangeM: 12, halfWidthM: 5, bossMultiplier: 60, pushBackM: 8,
  }),
  'hanayo-hiyori': Object.freeze({
    ...NO_EFFECT, id: 'hiyori-blossom-ward', name: '벚꽃 결계', description: '5초 동안 적과 부딪혀도 병사가 줄지 않음', kind: 'shield',
    cooldownMs: 25_000, durationMs: 5000,
  }),
  'tokino-mary': Object.freeze({
    ...NO_EFFECT, id: 'mary-encore', name: '음표 응원', description: '6초 동안 부대 연사 속도 2배', kind: 'rapid',
    cooldownMs: 22_000, durationMs: 6000,
  }),
});

export function getSquadSkill(characterId: CharacterId): SquadSkillDefinition {
  return SQUAD_SKILLS[characterId];
}

/** Skill power grows 8% per hero level above 1. */
export function skillLevelMultiplier(level: number): number {
  return 1 + 0.08 * (level - 1);
}
