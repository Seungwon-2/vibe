import type { CharacterId } from '../characters/characterTypes';
import type { RunnerBiomeId } from '../runner/runnerTypes';
import type { SquadCombinedPassive } from './squadPassives';
import type { SquadSkillId } from './squadSkills';

export type SquadPhase = 'ready' | 'running' | 'paused' | 'victory' | 'defeat';
export type SquadSectionIndex = 1 | 2 | 3;
export type SquadUpgradeKind = 'fireRate' | 'damage' | 'multishot';
export type SquadUpgradeLevels = Record<SquadUpgradeKind, number>;
export type SquadSide = 'left' | 'right';
export type SquadHeroSlot = 0 | 1 | 2;
export type SquadHeroLoadout = Readonly<{ characterId: CharacterId; level: number }>; // level: integer 1..10
export type SquadRunSetup = Readonly<{
  heroes: readonly [SquadHeroLoadout, SquadHeroLoadout, SquadHeroLoadout];
  stageNumber: number; // integer 1..10
}>;
export type SquadHeroState = { characterId: CharacterId; level: number; fireCooldownMs: number; skillReadyInMs: number };

export type SquadGateSide =
  | { kind: 'add'; value: number } // value may be negative; shooting raises it
  | { kind: 'multiply'; factor: 2 | 3 }; // never changes

export type SquadGateSpec = Readonly<{ z: number; left: SquadGateSide; right: SquadGateSide }>;
export type SquadWaveSpec = Readonly<{ z: number; x: number; count: number; hp: number }>;
export type SquadCrateSpec = Readonly<{ z: number; x: number; hp: number; reward: SquadUpgradeKind }>;
// characterIndex picks from CHARACTERS (modulo its length), so a boss may be a deployed hero's shadow.
export type SquadBossSpec = Readonly<{ z: number; kind: 'mid' | 'final'; hp: number; characterIndex: number }>;
export type SquadCourse = Readonly<{
  gates: readonly SquadGateSpec[];
  waves: readonly SquadWaveSpec[];
  crates: readonly SquadCrateSpec[];
  bosses: readonly SquadBossSpec[];
}>;
export type SquadBiomeId = Extract<RunnerBiomeId, 'dawn-city' | 'moonlit-forest' | 'cloud-skyway'>;
export type SquadSectionDefinition = Readonly<{
  index: SquadSectionIndex; biomeId: SquadBiomeId; startZ: number; label: string;
}>;

export type SquadGatePair = {
  id: string; z: number; left: SquadGateSide; right: SquadGateSide;
  lastHitVolley: Record<SquadSide, number>; // -1 = never hit
  hits: Record<SquadSide, number>; // counted volley hits per face, for every-Nth-hit passives
  passed: boolean; chosenSide: SquadSide | null;
};
export type SquadEnemy = { id: string; x: number; z: number; hp: number; maxHp: number; characterId: CharacterId; alive: boolean };
export type SquadCrate = { id: string; x: number; z: number; hp: number; maxHp: number; reward: SquadUpgradeKind; broken: boolean; passed: boolean };
export type SquadBoss = { id: string; kind: 'mid' | 'final'; z: number; hp: number; maxHp: number; characterId: CharacterId; defeated: boolean; settled: boolean };
export type SquadProjectile = {
  id: number; volleyId: number; source: 'soldier' | SquadHeroSlot;
  x: number; z: number; vx: number; damage: number; travelledM: number; alive: boolean;
};
export type SquadPendingWave = SquadWaveSpec & { id: string; waveIndex: number };

export type SquadState = {
  heroes: SquadHeroState[]; // length 3, setup order = slots 0, 1, 2
  stageNumber: number;
  passive: SquadCombinedPassive;
  enemyRoster: readonly CharacterId[]; // the two undeployed characters, CHARACTERS order
  phase: SquadPhase;
  z: number; x: number;
  units: number; // soldiers only; heroes never fall
  elapsedMs: number;
  section: SquadSectionIndex;
  upgrades: SquadUpgradeLevels;
  firing: boolean;
  fireCooldownMs: number;
  nextVolleyId: number;
  nextProjectileId: number;
  contactCount: number;
  enemiesDefeated: number;
  bossesDefeated: number;
  gates: SquadGatePair[];
  enemies: SquadEnemy[];
  crates: SquadCrate[];
  bosses: SquadBoss[];
  projectiles: SquadProjectile[];
  pendingWaves: SquadPendingWave[]; // sorted by z, removed when spawned
  buffs: { shieldMs: number; rapidMs: number }; // time left on Hiyori's ward and Mary's encore
  sections: readonly SquadSectionDefinition[]; // this stage's sections; stages 1-9 have one
};

export type SquadInput = Readonly<{ axis: -1 | 0 | 1; targetX: number | null; castSlots?: readonly SquadHeroSlot[] }>;

export type SquadEvent =
  | { type: 'volley'; count: number }
  | { type: 'gate-hit'; gateId: string; side: SquadSide; value: number }
  | { type: 'gate-passed'; gateId: string; side: SquadSide; unitsBefore: number; unitsAfter: number }
  | { type: 'enemy-defeated'; enemyId: string }
  | { type: 'units-lost'; count: number; cause: 'enemy' | 'gate' | 'boss'; guarded: boolean }
  | { type: 'crate-broken'; crateId: string; reward: SquadUpgradeKind; level: number; bonusUnits: number }
  | { type: 'boss-defeated'; bossId: string; kind: 'mid' | 'final'; byContact: boolean }
  | { type: 'section-changed'; section: SquadSectionIndex }
  | { type: 'finished'; outcome: 'victory' | 'defeat' }
  | { type: 'skill-cast'; slot: SquadHeroSlot; characterId: CharacterId; skillId: SquadSkillId }
  // Shots on ordinary enemies raise no damage event; bosses, crates and every skill hit do.
  | { type: 'damage'; targetId: string; kind: 'enemy' | 'crate' | 'boss'; amount: number; x: number; z: number; source: 'shot' | 'skill' };

export type SquadHudSnapshot = Readonly<{
  phase: SquadPhase; units: number; elapsedMs: number; stageNumber: number; section: SquadSectionIndex;
  upgrades: Readonly<SquadUpgradeLevels>;
  boss: Readonly<{ kind: 'mid' | 'final'; hp: number; maxHp: number }> | null;
  skills: readonly Readonly<{ slot: SquadHeroSlot; characterId: CharacterId; skillId: SquadSkillId; readyInMs: number; cooldownMs: number }>[];
}>;

export type SquadResult = Readonly<{
  heroes: readonly CharacterId[]; // formation order
  stageNumber: number;
  outcome: 'victory' | 'defeat';
  remainingUnits: number; elapsedMs: number; sectionReached: SquadSectionIndex;
  bossesDefeated: number; enemiesDefeated: number; finishedAtIso: string;
}>;
