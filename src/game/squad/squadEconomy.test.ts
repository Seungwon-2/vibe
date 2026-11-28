import { describe, expect, it } from 'vitest';
import type { CharacterId } from '../characters/characterTypes';
import { calculateSquadRewards, getLevelUpCost } from './squadEconomy';
import type { SquadResult } from './squadTypes';

const HEROES: readonly CharacterId[] = ['player-default', 'hanayo-hiyori', 'tokino-mary'];

function result(stageNumber: number, outcome: SquadResult['outcome']): SquadResult {
  return {
    heroes: HEROES, stageNumber, outcome, remainingUnits: outcome === 'victory' ? 30 : 0, elapsedMs: 60_000,
    sectionReached: 1, bossesDefeated: outcome === 'victory' ? 1 : 0, enemiesDefeated: 40, finishedAtIso: '2026-11-28T10:00:00.000Z',
  };
}

const eachHero = (count: number) => Object.fromEntries(HEROES.map((id) => [id, count]));

describe('squad economy', () => {
  it('pays doubled coins and five shards per hero on a first clear, then normal coins and two shards', () => {
    expect(calculateSquadRewards(result(3, 'victory'), false)).toEqual({ coins: 300, shards: eachHero(5), firstClear: true });
    expect(calculateSquadRewards(result(3, 'victory'), true)).toEqual({ coins: 150, shards: eachHero(2), firstClear: false });
  });

  it('pays 30% of the coins and no shards on a defeat', () => {
    expect(calculateSquadRewards(result(3, 'defeat'), false)).toEqual({ coins: 45, shards: {}, firstClear: false });
    expect(calculateSquadRewards(result(1, 'defeat'), true).coins).toBe(15);
  });

  it('charges 100 coins and 2 shards per current level, with no cost past level 10', () => {
    expect(getLevelUpCost(1)).toEqual({ coins: 100, shards: 2 });
    expect(getLevelUpCost(9)).toEqual({ coins: 900, shards: 18 });
    expect(getLevelUpCost(10)).toBeNull();
  });

  it('funds three heroes to level 6 from the first clears of stages 1-9', () => {
    let coins = 0;
    const shards = new Map<CharacterId, number>();
    for (let stage = 1; stage <= 9; stage += 1) {
      const rewards = calculateSquadRewards(result(stage, 'victory'), false);
      coins += rewards.coins;
      for (const [id, count] of Object.entries(rewards.shards) as [CharacterId, number][]) shards.set(id, (shards.get(id) ?? 0) + count);
    }
    expect(coins).toBe(4500);
    expect([...shards.values()]).toEqual([45, 45, 45]);

    let costCoins = 0;
    let costShards = 0;
    for (let level = 1; level < 6; level += 1) {
      costCoins += getLevelUpCost(level)!.coins;
      costShards += getLevelUpCost(level)!.shards;
    }
    expect(3 * costCoins).toBeLessThanOrEqual(coins);
    expect(costShards).toBeLessThanOrEqual(45);
    expect({ costCoins: 3 * costCoins, costShards }).toEqual({ costCoins: 4500, costShards: 30 });
  });
});
