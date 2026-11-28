import { describe, expect, it, vi } from 'vitest';
import type { CharacterId } from '../game/characters/characterTypes';
import type { SquadResult } from '../game/squad/squadTypes';
import { DEFAULT_SQUAD_FORMATION, SQUAD_PROGRESS_STORAGE_KEY, SquadProgressStore, type SquadProgress } from './SquadProgressStore';

const RIN: CharacterId = 'player-default';
const HIYORI: CharacterId = 'hanayo-hiyori';
const MARY: CharacterId = 'tokino-mary';
const TOA: CharacterId = 'goth-student';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: vi.fn((key: string) => data.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => { data.set(key, value); }),
  };
}

let finishSecond = 0;
function result(overrides: Partial<SquadResult> = {}): SquadResult {
  finishSecond += 1;
  return {
    heroes: [RIN, HIYORI, MARY], stageNumber: 1, outcome: 'victory', remainingUnits: 30, elapsedMs: 60_000,
    sectionReached: 1, bossesDefeated: 1, enemiesDefeated: 40,
    finishedAtIso: new Date(Date.UTC(2026, 10, 28, 10, 0, finishSecond)).toISOString(),
    ...overrides,
  };
}

function storedProgress(overrides: Partial<Record<keyof SquadProgress, unknown>> = {}): string {
  const base = new SquadProgressStore(null).load();
  return JSON.stringify({ ...base, ...overrides });
}

describe('SquadProgressStore', () => {
  it('starts fresh with Rin, Hiyori and Mary on stage 1', () => {
    const progress = new SquadProgressStore(memoryStorage()).load();
    expect(progress).toMatchObject({ version: 1, coins: 0, unlockedStage: 1, clearedStages: [], stageBest: {}, settledRunKeys: [] });
    expect(progress.lastFormation).toEqual(DEFAULT_SQUAD_FORMATION);
    expect(DEFAULT_SQUAD_FORMATION).toEqual([RIN, HIYORI, MARY]);
    expect(Object.values(progress.heroes)).toEqual(Array(5).fill({ level: 1, shards: 0 }));
  });

  it('pays a first clear, unlocks the next stage and records the best', () => {
    const store = new SquadProgressStore(memoryStorage());
    const settlement = store.settle(result());
    expect(settlement).toMatchObject({
      rewards: { coins: 100, firstClear: true }, isNewBest: true, newlyUnlockedStage: 2, alreadySettled: false,
      best: { remainingUnits: 30, clearTimeMs: 60_000 },
    });
    expect(settlement.progress).toMatchObject({ coins: 100, unlockedStage: 2, clearedStages: [1] });
    for (const id of [RIN, HIYORI, MARY]) expect(settlement.progress.heroes[id].shards).toBe(5);
    expect(settlement.progress.heroes[TOA].shards).toBe(0);
  });

  it('never pays the same finished run twice', () => {
    const store = new SquadProgressStore(memoryStorage());
    const run = result();
    store.settle(run);
    const again = store.settle(run);
    expect(again.alreadySettled).toBe(true);
    expect(again.progress.coins).toBe(100);
    expect(again.newlyUnlockedStage).toBeNull();
  });

  it('pays normal coins and two shards for a repeat clear', () => {
    const store = new SquadProgressStore(memoryStorage());
    store.settle(result());
    const repeat = store.settle(result({ remainingUnits: 10 }));
    expect(repeat.rewards).toMatchObject({ coins: 50, firstClear: false });
    expect(repeat.progress.coins).toBe(150);
    expect(repeat.progress.heroes[RIN].shards).toBe(7);
    expect(repeat.newlyUnlockedStage).toBeNull();
    expect(repeat.progress.clearedStages).toEqual([1]);
  });

  it('pays 30% coins on a defeat without shards, unlocks or records', () => {
    const settlement = new SquadProgressStore(memoryStorage()).settle(result({ outcome: 'defeat', remainingUnits: 0 }));
    expect(settlement).toMatchObject({ rewards: { coins: 15, shards: {} }, isNewBest: false, best: null, newlyUnlockedStage: null });
    expect(settlement.progress).toMatchObject({ coins: 15, unlockedStage: 1, clearedStages: [], stageBest: {} });
  });

  it('keeps stage 10 as the last unlocked stage', () => {
    const storage = memoryStorage({ [SQUAD_PROGRESS_STORAGE_KEY]: storedProgress({ unlockedStage: 10 }) });
    const settlement = new SquadProgressStore(storage).settle(result({ stageNumber: 10, sectionReached: 3, bossesDefeated: 3 }));
    expect(settlement.progress.unlockedStage).toBe(10);
    expect(settlement.newlyUnlockedStage).toBeNull();
    expect(settlement.rewards.coins).toBe(1000);
  });

  it('ranks stage bests by soldiers left, then by clear time', () => {
    const store = new SquadProgressStore(memoryStorage());
    store.settle(result({ remainingUnits: 30, elapsedMs: 60_000 }));
    expect(store.settle(result({ remainingUnits: 20, elapsedMs: 50_000 })).isNewBest).toBe(false);
    expect(store.settle(result({ remainingUnits: 30, elapsedMs: 59_000 })).isNewBest).toBe(true);
    const more = store.settle(result({ remainingUnits: 31, elapsedMs: 70_000 }));
    expect(more.isNewBest).toBe(true);
    expect(more.progress.stageBest['1']).toMatchObject({ remainingUnits: 31, clearTimeMs: 70_000 });
  });

  it('levels a hero by spending coins and shards, and refuses when short or maxed', () => {
    const store = new SquadProgressStore(memoryStorage());
    expect(store.levelUp(RIN)).toMatchObject({ ok: false, reason: 'insufficient-coins' });
    store.settle(result());
    const levelled = store.levelUp(RIN);
    expect(levelled.ok).toBe(true);
    expect(levelled.progress.coins).toBe(0);
    expect(levelled.progress.heroes[RIN]).toEqual({ level: 2, shards: 3 });

    const rich = new SquadProgressStore(memoryStorage({ [SQUAD_PROGRESS_STORAGE_KEY]: storedProgress({ coins: 100_000 }) }));
    expect(rich.levelUp(TOA)).toMatchObject({ ok: false, reason: 'insufficient-shards' });
    expect(rich.load().coins).toBe(100_000);

    const heroes = { ...rich.load().heroes, [MARY]: { level: 10, shards: 99 } };
    const maxed = new SquadProgressStore(memoryStorage({ [SQUAD_PROGRESS_STORAGE_KEY]: storedProgress({ coins: 100_000, heroes }) }));
    expect(maxed.levelUp(MARY)).toMatchObject({ ok: false, reason: 'max-level' });
  });

  it('saves a formation of three different heroes and rejects duplicates', () => {
    const storage = memoryStorage();
    const store = new SquadProgressStore(storage);
    expect(() => store.saveFormation([RIN, RIN, TOA])).toThrow(TypeError);
    store.saveFormation([TOA, MARY, RIN]);
    expect(new SquadProgressStore(storage).load().lastFormation).toEqual([TOA, MARY, RIN]);
  });

  it.each([
    ['broken JSON', '{'],
    ['version 2', storedProgress({ version: 2 })],
    ['a level 11 hero', storedProgress({ heroes: { ...new SquadProgressStore(null).load().heroes, [RIN]: { level: 11, shards: 0 } } })],
    ['a duplicate formation', storedProgress({ lastFormation: [RIN, RIN, MARY] })],
    ['stage 11 unlocked', storedProgress({ unlockedStage: 11 })],
  ])('falls back to a fresh start for %s', (_label, raw) => {
    const progress = new SquadProgressStore(memoryStorage({ [SQUAD_PROGRESS_STORAGE_KEY]: raw })).load();
    expect(progress).toEqual(new SquadProgressStore(null).load());
  });

  it('keeps progress in memory when the browser refuses to save it', () => {
    const storage = memoryStorage();
    storage.setItem.mockImplementation(() => { throw new Error('QuotaExceededError'); });
    const store = new SquadProgressStore(storage);
    expect(store.settle(result()).progress.coins).toBe(100);
    expect(store.load().coins).toBe(100);
  });

  it('writes only its own storage key, never the runner profile', () => {
    const storage = memoryStorage();
    const store = new SquadProgressStore(storage);
    store.settle(result());
    store.levelUp(RIN);
    store.saveFormation([TOA, MARY, RIN]);
    expect(new Set(storage.setItem.mock.calls.map(([key]) => key))).toEqual(new Set([SQUAD_PROGRESS_STORAGE_KEY]));
  });

  it('rejects a result that is not a three-hero stage run', () => {
    const store = new SquadProgressStore(memoryStorage());
    expect(() => store.settle(result({ heroes: [RIN, HIYORI] }))).toThrow(TypeError);
    expect(() => store.settle(result({ stageNumber: 0 }))).toThrow(TypeError);
    expect(() => store.settle(result({ finishedAtIso: 'yesterday' }))).toThrow(TypeError);
  });
});
