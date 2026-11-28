import { describe, expect, it } from 'vitest';
import type { CharacterId } from '../game/characters/characterTypes';
import type { RunnerSessionEnvelope, RunnerSessionScope } from '../game/runner/runnerSessionTypes';
import { createRunnerEngineCheckpoint } from '../game/runner/runnerSessionTestFixtures';
import { advanceRunner, createRunnerSnapshot, pauseRunner, resumeRunner, startRunner } from '../game/runner/RunnerSimulation';
import { BrowserRunnerSessionStore, createRunnerSessionKey, getSessionStoreWarning, RUNNER_SESSION_TTL_MS } from './RunnerSessionStore';

class MemoryStorage implements Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  readonly values = new Map<string, string>();
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  setItem(key: string, value: string): void { this.values.set(key, value); }
  removeItem(key: string): void { this.values.delete(key); }
}

const guest: RunnerSessionScope = { kind: 'guest' };
const accountA: RunnerSessionScope = { kind: 'account', id: 'home/id + A' };
const accountB: RunnerSessionScope = { kind: 'account', id: 'account-b' };
const savedAt = '2026-11-12T00:00:00.000Z';

function activeEnvelope(scope: RunnerSessionScope = guest): RunnerSessionEnvelope {
  const characterId: CharacterId = 'player-default';
  return {
    schemaVersion: 1,
    kind: 'active',
    savedAt,
    accountScope: scope,
    runId: 'run-1',
    payload: {
      characterId,
      mode: 'endless',
      storyStageId: null,
      snapshot: {
        phase: 'paused', characterId, mode: 'endless', storyStageId: null,
        speedPickupRemainingMs: 0, elapsedMs: 1_000,
        distanceMeters: 250, worldDistance: 250, speedUnitsPerSecond: 255,
        coins: 2, giantRemainingMs: 0, collectedPickupIds: [], passedGateIds: [],
        staggerRemainingMs: 0, protectionRemainingMs: 0, passiveChargesRemaining: 0,
        passiveEffectRemainingMs: 0, slideGuardRemainingMs: 0, slideGuardCooldownRemainingMs: 0,
        biomeId: 'dawn-city', finishedAtElapsedMs: null, finishReason: null,
        startedAtIso: savedAt, finishedAtIso: null,
      },
      engine: createRunnerEngineCheckpoint(),
    },
  };
}

function terminalEnvelope(scope: RunnerSessionScope = guest): RunnerSessionEnvelope {
  const characterId: CharacterId = 'player-default';
  return {
    schemaVersion: 1,
    kind: 'terminal',
    savedAt,
    accountScope: scope,
    runId: 'run-2',
    payload: {
      characterId, mode: 'endless', storyStageId: null,
      result: {
        characterId, mode: 'endless', storyStageId: null,
        distanceMeters: 500, coins: 4, durationMs: 20_000,
        finishedAtIso: savedAt, finishReason: 'timeout',
      },
      outcome: 'completed', settled: true,
    },
  };
}

function storyActiveEnvelope(scope: RunnerSessionScope = guest): RunnerSessionEnvelope {
  const envelope = activeEnvelope(scope);
  if (envelope.kind !== 'active') throw new Error('Expected active envelope');
  const stageId = 'dawn-city' as const;
  return {
    ...envelope,
    payload: {
      ...envelope.payload,
      mode: 'story',
      storyStageId: stageId,
      snapshot: { ...envelope.payload.snapshot, mode: 'story', storyStageId: stageId },
      engine: { ...envelope.payload.engine, pickupStageId: stageId },
    },
  };
}

describe('BrowserRunnerSessionStore', () => {
  it('preserves recovery across resume and accepts old saves with no recovery field', () => {
    const store = new BrowserRunnerSessionStore(new MemoryStorage());
    const envelope = activeEnvelope();
    if (envelope.kind !== 'active') throw new Error('Expected active envelope');
    expect(store.write(envelope).ok).toBe(true);
    expect(store.read(guest, new Date(savedAt))).toEqual({ ok: true, value: envelope });
    const recovery = { ...envelope, payload: { ...envelope.payload,
      snapshot: { ...envelope.payload.snapshot, giantRecoveryRemainingMs: 650 } } };
    expect(store.write(recovery).ok).toBe(true);
    const restored = store.read(guest, new Date(savedAt));
    if (!restored.ok || restored.value?.kind !== 'active') throw new Error('Expected active recovery');
    const resumed = resumeRunner(restored.value.payload.snapshot);
    expect(advanceRunner(resumed, 100).state.giantRecoveryRemainingMs).toBe(550);
    for (const invalid of [-1, Number.NaN, Number.POSITIVE_INFINITY, 1_001]) {
      expect(store.write({ ...recovery, payload: { ...recovery.payload,
        snapshot: { ...recovery.payload.snapshot, giantRecoveryRemainingMs: invalid } } }).ok).toBe(false);
    }
  });
  it('uses isolated guest and encoded account keys', () => {
    expect(createRunnerSessionKey(guest)).toBe('stella-runner:session:v1:guest');
    expect(createRunnerSessionKey(accountA)).toBe('stella-runner:session:v1:account:home%2Fid%20%2B%20A');
    expect(createRunnerSessionKey(accountA)).not.toBe(createRunnerSessionKey(accountB));
  });

  it('round-trips active and terminal envelopes without sharing account data', () => {
    const storage = new MemoryStorage();
    const store = new BrowserRunnerSessionStore(storage);
    const active = activeEnvelope(accountA);
    const terminal = terminalEnvelope(guest);

    expect(store.write(active)).toEqual({ ok: true, value: undefined });
    expect(store.write(terminal)).toEqual({ ok: true, value: undefined });
    const accountRead = store.read(accountA, new Date(savedAt));
    const guestRead = store.read(guest, new Date(savedAt));
    if (!accountRead.ok || !guestRead.ok) throw new Error('Expected saved session envelopes');
    expect(accountRead.value).toEqual(active);
    expect(guestRead.value).toEqual(terminal);
    expect(store.read(accountB, new Date(savedAt))).toEqual({ ok: true, value: null });
  });

  it('round-trips first and paused story checkpoints under the same scope', () => {
    const storage = new MemoryStorage();
    const store = new BrowserRunnerSessionStore(storage);
    const firstCheckpoint = storyActiveEnvelope(accountA);
    const pausedCheckpoint = storyActiveEnvelope(accountA);

    expect(store.write(firstCheckpoint)).toEqual({ ok: true, value: undefined });
    expect(store.read(accountA, new Date(savedAt))).toEqual({ ok: true, value: firstCheckpoint });
    expect(store.write(pausedCheckpoint)).toEqual({ ok: true, value: undefined });
    expect(store.read(accountA, new Date(savedAt))).toEqual({ ok: true, value: pausedCheckpoint });
  });

  it.each([undefined, 2] as const)('round-trips Skyway course revision %s', (storyCourseRevision) => {
    const store = new BrowserRunnerSessionStore(new MemoryStorage());
    const envelope = storyActiveEnvelope(accountA);
    if (envelope.kind !== 'active') throw new Error('Expected active envelope');
    const storyStageId = 'cloud-skyway' as const;
    const checkpoint = { ...envelope, payload: { ...envelope.payload, storyStageId,
      snapshot: { ...envelope.payload.snapshot, storyStageId, storyCourseRevision },
      engine: { ...envelope.payload.engine, pickupStageId: storyStageId } } };
    expect(store.write(checkpoint).ok).toBe(true);
    const loaded = store.read(accountA, new Date(savedAt));
    if (!loaded.ok || loaded.value?.kind !== 'active') throw new Error('Expected restored Skyway session');
    expect(loaded.value.payload.snapshot.storyCourseRevision).toBe(storyCourseRevision);
  });

  it('round-trips Story progress through JSON and continues after resuming', () => {
    const storage = new MemoryStorage();
    const store = new BrowserRunnerSessionStore(storage);
    const envelope = storyActiveEnvelope(accountA);
    if (envelope.kind !== 'active') throw new Error('Expected active envelope');
    const active = advanceRunner(startRunner(createRunnerSnapshot('player-default', new Date(savedAt),
      { mode: 'story', storyStageId: 'dawn-city' })), 1_000).state;
    const checkpoint = { ...envelope, payload: { ...envelope.payload, snapshot: pauseRunner(active) } };
    expect(store.write(checkpoint)).toEqual({ ok: true, value: undefined });
    expect(JSON.parse(storage.getItem(createRunnerSessionKey(accountA))!).payload.snapshot).not.toHaveProperty('remainingMs');
    const loaded = store.read(accountA, new Date(savedAt));
    expect(loaded).toEqual({ ok: true, value: checkpoint });
    if (!loaded.ok || loaded.value?.kind !== 'active') throw new Error('Expected restored active Story');
    const resumed = advanceRunner(resumeRunner(loaded.value.payload.snapshot), 500);
    expect(resumed.result).toBeNull();
    expect(resumed.state.distanceMeters).toBeGreaterThan(active.distanceMeters);
  });

  it.each(['endless', 'story'] as const)('ignores the legacy timer in %s saves and continues on resume', (mode) => {
    const storage = new MemoryStorage();
    const store = new BrowserRunnerSessionStore(storage);
    const envelope = mode === 'story' ? storyActiveEnvelope() : activeEnvelope();
    if (envelope.kind !== 'active') throw new Error('Expected active envelope');
    storage.setItem(createRunnerSessionKey(guest), JSON.stringify({ ...envelope, payload: {
      ...envelope.payload, snapshot: { ...envelope.payload.snapshot, remainingMs: mode === 'story' ? null : 0 } } }));
    const loaded = store.read(guest, new Date(savedAt));
    expect(loaded).toEqual({ ok: true, value: envelope });
    if (!loaded.ok || loaded.value?.kind !== 'active') throw new Error('Expected restored active session');
    const resumed = advanceRunner(resumeRunner(loaded.value.payload.snapshot), 1_000);
    expect(resumed.result).toBeNull();
    expect(resumed.state.worldDistance).toBeGreaterThan(envelope.payload.snapshot.worldDistance);
  });

  it('rejects story checkpoints whose stage identity differs across payload and engine', () => {
    const store = new BrowserRunnerSessionStore(new MemoryStorage());
    const envelope = storyActiveEnvelope();
    if (envelope.kind !== 'active') throw new Error('Expected active envelope');
    const invalid = { ...envelope, payload: { ...envelope.payload,
      engine: { ...envelope.payload.engine, pickupStageId: 'moonlit-forest' as const } } };

    expect(store.write(invalid)).toEqual({ ok: false, reason: 'invalid' });
  });

  it('rejects and removes data saved under a different account scope', () => {
    const storage = new MemoryStorage();
    const store = new BrowserRunnerSessionStore(storage);
    const key = createRunnerSessionKey(accountA);
    storage.setItem(key, JSON.stringify(activeEnvelope(accountB)));

    expect(store.read(accountA, new Date(savedAt))).toEqual({ ok: false, reason: 'invalid' });
    expect(storage.getItem(key)).toBeNull();
    expect(storage.getItem(createRunnerSessionKey(accountB))).toBeNull();
  });

  it('expires data at the seven-day boundary and removes only that scope', () => {
    const storage = new MemoryStorage();
    const store = new BrowserRunnerSessionStore(storage);
    const key = createRunnerSessionKey(accountA);
    storage.setItem(key, JSON.stringify(activeEnvelope(accountA)));
    storage.setItem(createRunnerSessionKey(accountB), JSON.stringify(activeEnvelope(accountB)));

    expect(store.read(accountA, new Date(Date.parse(savedAt) + RUNNER_SESSION_TTL_MS)))
      .toEqual({ ok: false, reason: 'expired' });
    expect(storage.getItem(key)).toBeNull();
    expect(storage.getItem(createRunnerSessionKey(accountB))).not.toBeNull();
  });

  it('removes malformed JSON and unsupported schema versions', () => {
    const storage = new MemoryStorage();
    const store = new BrowserRunnerSessionStore(storage);
    const key = createRunnerSessionKey(guest);
    storage.setItem(key, '{not-json');
    expect(store.read(guest, new Date(savedAt))).toEqual({ ok: false, reason: 'invalid' });
    storage.setItem(key, JSON.stringify({ ...activeEnvelope(), schemaVersion: 99 }));
    expect(store.read(guest, new Date(savedAt))).toEqual({ ok: false, reason: 'invalid' });
    expect(storage.getItem(key)).toBeNull();
  });

  it('reports denied storage and quota errors instead of throwing', () => {
    const deniedStorage = {
      getItem: () => { throw new DOMException('Blocked', 'SecurityError'); },
      setItem: () => undefined,
      removeItem: () => undefined,
    };
    const deniedStore = new BrowserRunnerSessionStore(deniedStorage);
    expect(deniedStore.read(guest, new Date(savedAt))).toMatchObject({ ok: false, reason: 'unavailable' });

    const quotaStorage = {
      getItem: () => null,
      setItem: () => { throw new DOMException('Full', 'QuotaExceededError'); },
      removeItem: () => undefined,
    };
    const quotaStore = new BrowserRunnerSessionStore(quotaStorage);
    expect(quotaStore.write(activeEnvelope())).toMatchObject({ ok: false, reason: 'quota' });
  });

  it('maps storage operations and reasons to actionable warnings', () => {
    expect(getSessionStoreWarning('write', 'quota')).toContain('저장 공간');
    expect(getSessionStoreWarning('write', 'unavailable')).toContain('복구되지 않을 수 있습니다');
    expect(getSessionStoreWarning('read', 'invalid')).toContain('이전 런은 복구되지 않습니다');
    expect(getSessionStoreWarning('read', 'expired')).toContain('7일');
    expect(getSessionStoreWarning('remove', 'invalid')).toContain('다시 표시될 수 있습니다');
  });

  it('removes only the requested account key', () => {
    const storage = new MemoryStorage();
    const store = new BrowserRunnerSessionStore(storage);
    store.write(activeEnvelope(accountA));
    store.write(activeEnvelope(accountB));

    expect(store.remove(accountA)).toEqual({ ok: true, value: undefined });
    expect(storage.getItem(createRunnerSessionKey(accountA))).toBeNull();
    expect(storage.getItem(createRunnerSessionKey(accountB))).not.toBeNull();
  });
});
