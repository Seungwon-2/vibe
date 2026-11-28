import { CHARACTERS } from '../game/characters/characterCatalog';
import type { CharacterId } from '../game/characters/characterTypes';
import type { SquadResult } from '../game/squad/squadTypes';

export const SQUAD_RECORDS_STORAGE_KEY = 'running-action:squad-records:v1';

export type SquadBest = Readonly<{ remainingUnits: number; clearTimeMs: number; finishedAtIso: string }>;
export type SquadRecordSnapshot = Readonly<{ version: 1; bestByCharacter: Partial<Record<CharacterId, SquadBest>> }>;
export type SquadRecordDecision = Readonly<{ isNewBest: boolean; best: SquadBest | null; previous: SquadBest | null }>;

type RecordStorage = Pick<Storage, 'getItem' | 'setItem'>;

function isActiveCharacter(id: unknown): id is CharacterId {
  return typeof id === 'string' && CHARACTERS.some((character) => character.id === id && character.available);
}

function isIsoTimestamp(value: unknown): value is string {
  return typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
}

function isValidBest(value: unknown): value is SquadBest {
  if (!value || typeof value !== 'object') return false;
  const best = value as Partial<SquadBest>;
  return Number.isSafeInteger(best.remainingUnits) && best.remainingUnits! >= 1 &&
    Number.isSafeInteger(best.clearTimeMs) && best.clearTimeMs! >= 0 &&
    isIsoTimestamp(best.finishedAtIso);
}

function emptySnapshot(): SquadRecordSnapshot {
  return { version: 1, bestByCharacter: {} };
}

function parseSnapshot(raw: string): SquadRecordSnapshot {
  const parsed: unknown = JSON.parse(raw);
  const record = parsed as { version?: unknown; bestByCharacter?: unknown } | null;
  if (!record || typeof record !== 'object' || record.version !== 1 || !record.bestByCharacter ||
      typeof record.bestByCharacter !== 'object' || Array.isArray(record.bestByCharacter)) {
    throw new TypeError('Invalid squad record snapshot');
  }
  const bestByCharacter: Partial<Record<CharacterId, SquadBest>> = {};
  for (const [id, value] of Object.entries(record.bestByCharacter as Record<string, unknown>)) {
    if (!isActiveCharacter(id)) continue;
    if (!isValidBest(value)) throw new TypeError(`Invalid squad record for ${id}`);
    bestByCharacter[id] = value;
  }
  return { version: 1, bestByCharacter };
}

/** Per-character Clone March clear records kept in this browser only. */
export class SquadRecordStore {
  private snapshot: SquadRecordSnapshot = emptySnapshot();
  private loaded = false;

  constructor(private readonly storage?: RecordStorage | null) {}

  private getStorage(): RecordStorage | null {
    if (this.storage !== undefined) return this.storage;
    try {
      return typeof window === 'undefined' ? null : window.localStorage;
    } catch {
      return null;
    }
  }

  private load(): void {
    if (this.loaded) return;
    this.loaded = true;
    try {
      const raw = this.getStorage()?.getItem(SQUAD_RECORDS_STORAGE_KEY);
      if (raw) this.snapshot = parseSnapshot(raw);
    } catch {
      this.snapshot = emptySnapshot();
    }
  }

  getBest(characterId: CharacterId): SquadBest | null {
    this.load();
    return this.snapshot.bestByCharacter[characterId] ?? null;
  }

  record(result: SquadResult): SquadRecordDecision {
    // TEMP(P01-T01): records stay keyed by the lead hero until P02-T03 replaces this store with SquadProgressStore.
    const characterId = result?.heroes?.[0];
    if (!result || !characterId || !isActiveCharacter(characterId) ||
        !Number.isFinite(result.remainingUnits) || result.remainingUnits < 0 ||
        !Number.isFinite(result.elapsedMs) || result.elapsedMs < 0 ||
        !isIsoTimestamp(result.finishedAtIso)) {
      throw new TypeError('Invalid squad result for record storage');
    }
    const previous = this.getBest(characterId);
    if (result.outcome !== 'victory' || result.remainingUnits < 1) return { isNewBest: false, best: previous, previous };

    const candidate: SquadBest = {
      remainingUnits: Math.round(result.remainingUnits),
      clearTimeMs: Math.round(result.elapsedMs),
      finishedAtIso: result.finishedAtIso,
    };
    const isNewBest = previous === null || candidate.remainingUnits > previous.remainingUnits ||
      (candidate.remainingUnits === previous.remainingUnits && candidate.clearTimeMs < previous.clearTimeMs);
    if (isNewBest) {
      this.snapshot = { version: 1, bestByCharacter: { ...this.snapshot.bestByCharacter, [characterId]: candidate } };
      try {
        this.getStorage()?.setItem(SQUAD_RECORDS_STORAGE_KEY, JSON.stringify(this.snapshot));
      } catch {
        // Private browsing and quota errors still leave this session's record usable.
      }
    }
    return { isNewBest, best: isNewBest ? candidate : previous, previous };
  }
}

// Construction is safe during SSR: browser storage is accessed only on first use.
export const browserSquadRecordStore = new SquadRecordStore();
