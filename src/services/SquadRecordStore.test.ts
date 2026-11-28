import { describe, expect, it, vi } from 'vitest';
import type { SquadResult } from '../game/squad/squadTypes';
import { SQUAD_RECORDS_STORAGE_KEY, SquadRecordStore } from './SquadRecordStore';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: vi.fn((key: string) => data.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => { data.set(key, value); }),
  };
}

function result(overrides: Partial<SquadResult> = {}): SquadResult {
  return {
    heroes: ['player-default', 'hanayo-hiyori', 'tokino-mary'], stageNumber: 10, outcome: 'victory', remainingUnits: 20, elapsedMs: 170_000,
    sectionReached: 3, bossesDefeated: 3, enemiesDefeated: 300, finishedAtIso: '2026-11-27T10:00:00.000Z',
    ...overrides,
  };
}

describe('SquadRecordStore', () => {
  it('has no record for a fresh browser', () => {
    expect(new SquadRecordStore(memoryStorage()).getBest('player-default')).toBeNull();
  });

  it('stores the first clear under the squad records key', () => {
    const storage = memoryStorage();
    const decision = new SquadRecordStore(storage).record(result());
    expect(decision).toEqual({
      isNewBest: true, previous: null,
      best: { remainingUnits: 20, clearTimeMs: 170_000, finishedAtIso: '2026-11-27T10:00:00.000Z' },
    });
    expect(JSON.parse(storage.data.get(SQUAD_RECORDS_STORAGE_KEY)!)).toEqual({
      version: 1, bestByCharacter: { 'player-default': decision.best },
    });
  });

  it('ranks by remaining units, then by the faster clear time', () => {
    const store = new SquadRecordStore(memoryStorage());
    store.record(result());
    expect(store.record(result({ remainingUnits: 19 })).isNewBest).toBe(false);
    expect(store.getBest('player-default')?.remainingUnits).toBe(20);
    expect(store.record(result({ elapsedMs: 171_000 })).isNewBest).toBe(false);
    expect(store.record(result({ elapsedMs: 169_000 })).isNewBest).toBe(true);
    expect(store.getBest('player-default')?.clearTimeMs).toBe(169_000);
  });

  it('never stores a defeat', () => {
    const storage = memoryStorage();
    const decision = new SquadRecordStore(storage).record(result({ outcome: 'defeat', remainingUnits: 0 }));
    expect(decision).toEqual({ isNewBest: false, best: null, previous: null });
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it.each(['{bad', JSON.stringify({ version: 2, bestByCharacter: {} })])('treats %s as an empty record', (raw) => {
    expect(new SquadRecordStore(memoryStorage({ [SQUAD_RECORDS_STORAGE_KEY]: raw })).getBest('player-default')).toBeNull();
  });

  it('drops unknown characters and keeps valid ones', () => {
    const best = { remainingUnits: 42, clearTimeMs: 179_800, finishedAtIso: '2026-11-27T10:00:00.000Z' };
    const raw = JSON.stringify({ version: 1, bestByCharacter: { 'player-default': best, 'retired-runner': best } });
    expect(new SquadRecordStore(memoryStorage({ [SQUAD_RECORDS_STORAGE_KEY]: raw })).getBest('player-default')).toEqual(best);
  });

  it('keeps a new best in memory when the browser refuses to save it', () => {
    const storage = memoryStorage();
    storage.setItem.mockImplementation(() => { throw new Error('QuotaExceededError'); });
    const store = new SquadRecordStore(storage);
    expect(store.record(result()).isNewBest).toBe(true);
    expect(store.getBest('player-default')?.remainingUnits).toBe(20);
  });

  it('rejects an invalid finish timestamp', () => {
    expect(() => new SquadRecordStore(memoryStorage()).record(result({ finishedAtIso: 'yesterday' }))).toThrow(TypeError);
  });

  it('reads back the same record from a new store instance', () => {
    const storage = memoryStorage();
    new SquadRecordStore(storage).record(result({ heroes: ['tokino-mary', 'player-default', 'hanayo-hiyori'], remainingUnits: 33 }));
    expect(new SquadRecordStore(storage).getBest('tokino-mary')).toMatchObject({ remainingUnits: 33 });
  });
});
