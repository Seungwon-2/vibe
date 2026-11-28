import type { CharacterId } from '../characters/characterTypes';
import { SQUAD_CONFIG } from './squadConfig';
import type { SquadResult } from './squadTypes';

// Clone March's own currencies (별빛 코인, 영웅 조각); the runner wallet and profile never change.
export const SQUAD_ECONOMY = Object.freeze({
  coinsPerStage: 50,
  firstClearCoinMultiplier: 2,
  defeatCoinRatio: 0.3,
  shardsPerClear: 2,
  shardsPerFirstClear: 5,
  levelUpCoinsPerLevel: 100,
  levelUpShardsPerLevel: 2,
  maxHeroLevel: SQUAD_CONFIG.heroMaxLevel,
});

export type SquadRewards = Readonly<{
  coins: number; shards: Readonly<Partial<Record<CharacterId, number>>>; firstClear: boolean;
}>;

/** Victory pays coins and shards to every deployed hero, doubled coins on a first clear; defeat pays 30% of the coins only. */
export function calculateSquadRewards(result: SquadResult, alreadyCleared: boolean): SquadRewards {
  const economy = SQUAD_ECONOMY;
  const baseCoins = economy.coinsPerStage * result.stageNumber;
  if (result.outcome !== 'victory') return { coins: Math.floor(baseCoins * economy.defeatCoinRatio), shards: {}, firstClear: false };
  const firstClear = !alreadyCleared;
  const shardsEach = firstClear ? economy.shardsPerFirstClear : economy.shardsPerClear;
  return {
    coins: firstClear ? baseCoins * economy.firstClearCoinMultiplier : baseCoins,
    shards: Object.fromEntries(result.heroes.map((id) => [id, shardsEach])),
    firstClear,
  };
}

/** Cost to go from `level` to `level + 1`, or null at the level cap. */
export function getLevelUpCost(level: number): Readonly<{ coins: number; shards: number }> | null {
  if (level >= SQUAD_ECONOMY.maxHeroLevel) return null;
  return { coins: SQUAD_ECONOMY.levelUpCoinsPerLevel * level, shards: SQUAD_ECONOMY.levelUpShardsPerLevel * level };
}
