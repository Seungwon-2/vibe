import { CHARACTERS } from '../game/characters/characterCatalog';
import type { CharacterId } from '../game/characters/characterTypes';
import { SQUAD_ECONOMY, calculateSquadRewards, getLevelUpCost, type SquadRewards } from '../game/squad/squadEconomy';
import { SQUAD_STAGE_COUNT } from '../game/squad/squadStages';
import type { SquadResult } from '../game/squad/squadTypes';

export const SQUAD_PROGRESS_STORAGE_KEY = 'running-action:squad-progress:v1';
export const DEFAULT_SQUAD_FORMATION: readonly [CharacterId, CharacterId, CharacterId] =
  Object.freeze(['player-default', 'hanayo-hiyori', 'tokino-mary'] as const);

const SETTLED_RUN_KEY_LIMIT = 50;

export type SquadHeroFormation = readonly [CharacterId, CharacterId, CharacterId];
export type SquadHeroProgress = Readonly<{ level: number; shards: number }>;
export type SquadStageBest = Readonly<{ remainingUnits: number; clearTimeMs: number; finishedAtIso: string }>;
export type SquadProgress = Readonly<{
  version: 1;
  coins: number;
  heroes: Readonly<Record<CharacterId, SquadHeroProgress>>;
  unlockedStage: number; // highest playable stage, 1..10
  clearedStages: readonly number[]; // ascending, no duplicates
  stageBest: Readonly<Record<string, SquadStageBest>>; // key = String(stageNumber)
  lastFormation: SquadHeroFormation;
  settledRunKeys: readonly string[]; // most recent runs, so one finish is never paid twice
}>;
export type SquadSettlement = Readonly<{
  rewards: SquadRewards; isNewBest: boolean; best: SquadStageBest | null;
  newlyUnlockedStage: number | null; progress: SquadProgress; alreadySettled: boolean;
}>;
export type SquadLevelUpResult = Readonly<{
  ok: boolean; reason?: 'max-level' | 'insufficient-coins' | 'insufficient-shards'; progress: SquadProgress;
}>;

type ProgressStorage = Pick<Storage, 'getItem' | 'setItem'>;

function isActiveCharacter(id: unknown): id is CharacterId {
  return typeof id === 'string' && CHARACTERS.some((character) => character.id === id && character.available);
}

function isIsoTimestamp(value: unknown): value is string {
  return typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
}

function isStageNumber(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 1 && (value as number) <= SQUAD_STAGE_COUNT;
}

function isCount(value: unknown, min = 0): value is number {
  return Number.isSafeInteger(value) && (value as number) >= min;
}

function isFormation(value: unknown): value is SquadHeroFormation {
  return Array.isArray(value) && value.length === 3 && value.every(isActiveCharacter) && new Set(value).size === 3;
}

function isStageBest(value: unknown): value is SquadStageBest {
  if (!value || typeof value !== 'object') return false;
  const best = value as Partial<SquadStageBest>;
  return isCount(best.remainingUnits, 1) && isCount(best.clearTimeMs) && isIsoTimestamp(best.finishedAtIso);
}

function defaultProgress(): SquadProgress {
  return {
    version: 1,
    coins: 0,
    heroes: Object.fromEntries(CHARACTERS.map(({ id }) => [id, { level: 1, shards: 0 }])) as Record<CharacterId, SquadHeroProgress>,
    unlockedStage: 1,
    clearedStages: [],
    stageBest: {},
    lastFormation: DEFAULT_SQUAD_FORMATION,
    settledRunKeys: [],
  };
}

/** Any field out of shape rejects the whole snapshot; the caller falls back to a fresh start. */
function parseProgress(raw: string): SquadProgress {
  const parsed = JSON.parse(raw) as Partial<Record<keyof SquadProgress, unknown>> | null;
  const fail = (field: string): never => {
    throw new TypeError(`Invalid squad progress: ${field}`);
  };
  if (!parsed || typeof parsed !== 'object' || parsed.version !== 1) fail('version');
  const data = parsed!;
  if (!isCount(data.coins)) fail('coins');

  const heroesRaw = data.heroes as Record<string, Partial<SquadHeroProgress>> | null;
  if (!heroesRaw || typeof heroesRaw !== 'object') fail('heroes');
  const heroes = {} as Record<CharacterId, SquadHeroProgress>;
  for (const { id } of CHARACTERS) {
    const hero = heroesRaw![id];
    if (!hero || !isCount(hero.level, 1) || hero.level! > SQUAD_ECONOMY.maxHeroLevel || !isCount(hero.shards)) fail(`heroes.${id}`);
    heroes[id] = { level: hero!.level!, shards: hero!.shards! };
  }

  if (!isStageNumber(data.unlockedStage)) fail('unlockedStage');
  const cleared = data.clearedStages;
  if (!Array.isArray(cleared) || !cleared.every(isStageNumber) || new Set(cleared).size !== cleared.length) fail('clearedStages');

  const bestRaw = data.stageBest;
  if (!bestRaw || typeof bestRaw !== 'object' || Array.isArray(bestRaw)) fail('stageBest');
  const stageBest: Record<string, SquadStageBest> = {};
  for (const [key, value] of Object.entries(bestRaw as Record<string, unknown>)) {
    if (!isStageNumber(Number(key)) || String(Number(key)) !== key || !isStageBest(value)) fail(`stageBest.${key}`);
    stageBest[key] = value as SquadStageBest;
  }

  if (!isFormation(data.lastFormation)) fail('lastFormation');
  const formation = data.lastFormation as SquadHeroFormation;
  const runKeys = data.settledRunKeys;
  if (!Array.isArray(runKeys) || !runKeys.every((key) => typeof key === 'string')) fail('settledRunKeys');

  return {
    version: 1,
    coins: data.coins as number,
    heroes,
    unlockedStage: data.unlockedStage as number,
    clearedStages: [...(cleared as number[])].sort((left, right) => left - right),
    stageBest,
    lastFormation: [formation[0], formation[1], formation[2]],
    settledRunKeys: [...(runKeys as string[])],
  };
}

function isBetter(candidate: SquadStageBest, previous: SquadStageBest | null): boolean {
  return previous === null || candidate.remainingUnits > previous.remainingUnits ||
    (candidate.remainingUnits === previous.remainingUnits && candidate.clearTimeMs < previous.clearTimeMs);
}

/** Clone March coins, hero levels and shards, stage unlocks and bests, kept in this browser only. */
export class SquadProgressStore {
  private progress: SquadProgress = defaultProgress();
  private loaded = false;

  constructor(private readonly storage?: ProgressStorage | null) {}

  private getStorage(): ProgressStorage | null {
    if (this.storage !== undefined) return this.storage;
    try {
      return typeof window === 'undefined' ? null : window.localStorage;
    } catch {
      return null;
    }
  }

  private save(next: SquadProgress): SquadProgress {
    this.progress = next;
    try {
      this.getStorage()?.setItem(SQUAD_PROGRESS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Private browsing and quota errors still leave this session's progress usable.
    }
    return next;
  }

  load(): SquadProgress {
    if (this.loaded) return this.progress;
    this.loaded = true;
    try {
      const raw = this.getStorage()?.getItem(SQUAD_PROGRESS_STORAGE_KEY);
      if (raw) this.progress = parseProgress(raw);
    } catch {
      this.progress = defaultProgress();
    }
    return this.progress;
  }

  saveFormation(formation: SquadHeroFormation): SquadProgress {
    if (!isFormation(formation)) throw new TypeError('A squad formation needs three different active heroes');
    return this.save({ ...this.load(), lastFormation: [formation[0], formation[1], formation[2]] });
  }

  settle(result: SquadResult): SquadSettlement {
    if (!result || !isFormation(result.heroes) || !isStageNumber(result.stageNumber) || !isIsoTimestamp(result.finishedAtIso) ||
        (result.outcome !== 'victory' && result.outcome !== 'defeat') ||
        !Number.isFinite(result.remainingUnits) || result.remainingUnits < 0 ||
        !Number.isFinite(result.elapsedMs) || result.elapsedMs < 0) {
      throw new TypeError('Invalid squad result for progress settlement');
    }
    const current = this.load();
    const stageNumber = result.stageNumber;
    const key = String(stageNumber);
    const previousBest = current.stageBest[key] ?? null;
    const alreadyCleared = current.clearedStages.includes(stageNumber);
    const rewards = calculateSquadRewards(result, alreadyCleared);
    const runKey = `${stageNumber}:${result.finishedAtIso}`;
    if (current.settledRunKeys.includes(runKey)) {
      return { rewards, isNewBest: false, best: previousBest, newlyUnlockedStage: null, progress: current, alreadySettled: true };
    }

    const heroes = { ...current.heroes };
    for (const [id, shards] of Object.entries(rewards.shards) as [CharacterId, number][]) {
      heroes[id] = { ...heroes[id], shards: heroes[id].shards + shards };
    }
    const victory = result.outcome === 'victory';
    const unlockedStage = victory ? Math.max(current.unlockedStage, Math.min(SQUAD_STAGE_COUNT, stageNumber + 1)) : current.unlockedStage;
    const candidate: SquadStageBest = {
      remainingUnits: Math.round(result.remainingUnits), clearTimeMs: Math.round(result.elapsedMs), finishedAtIso: result.finishedAtIso,
    };
    const isNewBest = victory && candidate.remainingUnits >= 1 && isBetter(candidate, previousBest);

    const progress = this.save({
      ...current,
      coins: current.coins + rewards.coins,
      heroes,
      unlockedStage,
      clearedStages: victory && !alreadyCleared
        ? [...current.clearedStages, stageNumber].sort((left, right) => left - right) : current.clearedStages,
      stageBest: isNewBest ? { ...current.stageBest, [key]: candidate } : current.stageBest,
      settledRunKeys: [...current.settledRunKeys, runKey].slice(-SETTLED_RUN_KEY_LIMIT),
    });
    return {
      rewards,
      isNewBest,
      best: isNewBest ? candidate : previousBest,
      newlyUnlockedStage: unlockedStage > current.unlockedStage ? unlockedStage : null,
      progress,
      alreadySettled: false,
    };
  }

  levelUp(characterId: CharacterId): SquadLevelUpResult {
    if (!isActiveCharacter(characterId)) throw new TypeError(`Unknown squad hero: ${String(characterId)}`);
    const current = this.load();
    const hero = current.heroes[characterId];
    const cost = getLevelUpCost(hero.level);
    if (!cost) return { ok: false, reason: 'max-level', progress: current };
    if (current.coins < cost.coins) return { ok: false, reason: 'insufficient-coins', progress: current };
    if (hero.shards < cost.shards) return { ok: false, reason: 'insufficient-shards', progress: current };
    const progress = this.save({
      ...current,
      coins: current.coins - cost.coins,
      heroes: { ...current.heroes, [characterId]: { level: hero.level + 1, shards: hero.shards - cost.shards } },
    });
    return { ok: true, progress };
  }
}

// Construction is safe during SSR: browser storage is accessed only on first use.
export const browserSquadProgressStore = new SquadProgressStore();
