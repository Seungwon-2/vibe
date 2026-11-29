import { CHARACTERS } from '../characters/characterCatalog';
import type { CharacterId } from '../characters/characterTypes';
import { SQUAD_CONFIG } from './squadConfig';
import { getSectionIndexForZ, getSquadStage } from './squadStages';
import { HERO_OFFSETS, getFormationRadius } from './squadFormation';
import { combineSquadPassives } from './squadPassives';
import { getSquadSkill, skillLevelMultiplier } from './squadSkills';
import type {
  SquadBoss, SquadCourse, SquadCrate, SquadEnemy, SquadEvent, SquadGatePair, SquadHeroSlot, SquadHudSnapshot, SquadInput,
  SquadPendingWave, SquadResult, SquadRunSetup, SquadSide, SquadState,
} from './squadTypes';

const C = SQUAD_CONFIG;

type ProjectileHit =
  | { kind: 'enemy'; target: SquadEnemy }
  | { kind: 'crate'; target: SquadCrate }
  | { kind: 'gate'; target: SquadGatePair }
  | { kind: 'boss'; target: SquadBoss };

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function moveToward(value: number, target: number, maxStep: number): number {
  if (Math.abs(target - value) <= maxStep) return target;
  return value + Math.sign(target - value) * maxStep;
}

/** The characters left out of the formation, in catalog order; they become the shadow wave enemies. */
export function getEnemyRoster(heroIds: readonly CharacterId[]): readonly CharacterId[] {
  return CHARACTERS.map(({ id }) => id).filter((id) => !heroIds.includes(id));
}

function isIntegerInRange(value: number, min: number, max: number): boolean {
  return Number.isInteger(value) && value >= min && value <= max;
}

function validateSetup(setup: SquadRunSetup): void {
  const fail = (reason: string): never => {
    throw new Error(`Invalid squad setup: ${reason}`);
  };
  if (!Array.isArray(setup.heroes) || setup.heroes.length !== 3) fail('exactly three heroes are required');
  const ids = setup.heroes.map(({ characterId }) => characterId);
  if (ids.some((id) => !CHARACTERS.some((character) => character.id === id))) fail('unknown hero');
  if (new Set(ids).size !== ids.length) fail('heroes must be different characters');
  if (setup.heroes.some(({ level }) => !isIntegerInRange(level, 1, C.heroMaxLevel))) fail(`hero level must be 1-${C.heroMaxLevel}`);
  if (!isIntegerInRange(setup.stageNumber, 1, 10)) fail('stage number must be 1-10');
}

/** Runs the setup's stage course unless a test passes its own course; sections always follow the stage. */
export function createSquadState(setup: SquadRunSetup, customCourse?: SquadCourse): SquadState {
  validateSetup(setup);
  const stage = getSquadStage(setup.stageNumber);
  const course = customCourse ?? stage.course;
  const ids = setup.heroes.map(({ characterId }) => characterId);
  const passive = combineSquadPassives(ids);
  return {
    heroes: setup.heroes.map(({ characterId, level }) => ({
      characterId, level, fireCooldownMs: 0, skillReadyInMs: Math.round(getSquadSkill(characterId).cooldownMs / 2),
    })),
    stageNumber: setup.stageNumber,
    passive,
    enemyRoster: getEnemyRoster(ids),
    phase: 'ready',
    z: 0,
    x: 0,
    units: C.startUnits + passive.startUnitBonus,
    elapsedMs: 0,
    section: 1,
    upgrades: { fireRate: 0, damage: 0, multishot: 0 },
    firing: false,
    fireCooldownMs: 0,
    nextVolleyId: 0,
    nextProjectileId: 0,
    contactCount: 0,
    enemiesDefeated: 0,
    bossesDefeated: 0,
    gates: course.gates.map((gate) => ({
      id: `gate-${gate.z}`, z: gate.z, left: { ...gate.left }, right: { ...gate.right },
      lastHitVolley: { left: -1, right: -1 }, hits: { left: 0, right: 0 }, passed: false, chosenSide: null,
    })),
    enemies: [],
    crates: course.crates.map((crate) => ({
      id: `crate-${crate.z}`, x: crate.x, z: crate.z, hp: crate.hp, maxHp: crate.hp, reward: crate.reward,
      broken: false, passed: false,
    })),
    bosses: course.bosses.map((boss) => ({
      id: `boss-${boss.z}`, kind: boss.kind, z: boss.z, hp: boss.hp, maxHp: boss.hp,
      characterId: CHARACTERS[boss.characterIndex % CHARACTERS.length].id, defeated: false, settled: false,
    })),
    projectiles: [],
    pendingWaves: course.waves
      .map((wave, waveIndex) => ({ ...wave, id: `wave-${wave.z}`, waveIndex }))
      .sort((left, right) => left.z - right.z),
    buffs: { shieldMs: 0, rapidMs: 0 },
    sections: stage.sections,
  };
}

export function startSquadRun(state: SquadState): void {
  if (state.phase === 'ready') state.phase = 'running';
}

export function setSquadPaused(state: SquadState, paused: boolean): void {
  if (paused && state.phase === 'running') state.phase = 'paused';
  else if (!paused && state.phase === 'paused') state.phase = 'running';
}

/** Advances the run in fixed sub-steps of at most 1/60s so results do not depend on frame rate. */
export function advanceSquad(state: SquadState, deltaMs: number, input: SquadInput): SquadEvent[] {
  const events: SquadEvent[] = [];
  if (state.phase !== 'running' || !Number.isFinite(deltaMs) || deltaMs <= 0) return events;
  for (const slot of new Set(input.castSlots ?? [])) {
    if (castSkill(state, slot, events)) return events;
  }
  let remaining = Math.min(deltaMs, C.maxFrameDeltaMs);
  while (remaining > 0 && state.phase === 'running') {
    const dt = Math.min(remaining, C.maxStepMs);
    stepSquad(state, dt, input, events);
    remaining -= dt;
  }
  return events;
}

export function getSquadHudSnapshot(state: SquadState): SquadHudSnapshot {
  let boss: SquadBoss | null = null;
  for (const candidate of state.bosses) {
    if (candidate.defeated || candidate.settled || candidate.z - state.z > C.hudBossVisibleAheadM) continue;
    if (!boss || candidate.z < boss.z) boss = candidate;
  }
  return {
    phase: state.phase,
    units: state.units,
    elapsedMs: state.elapsedMs,
    stageNumber: state.stageNumber,
    section: state.section,
    upgrades: { ...state.upgrades },
    boss: boss ? { kind: boss.kind, hp: Math.max(0, Math.ceil(boss.hp)), maxHp: boss.maxHp } : null,
    skills: state.heroes.map((hero, slot) => {
      const skill = getSquadSkill(hero.characterId);
      return {
        slot: slot as SquadHeroSlot, characterId: hero.characterId, skillId: skill.id,
        readyInMs: Math.ceil(hero.skillReadyInMs), cooldownMs: skill.cooldownMs,
      };
    }),
  };
}

export function createSquadResult(state: SquadState, finishedAt: Date): SquadResult {
  if (state.phase !== 'victory' && state.phase !== 'defeat') throw new Error('Squad run has not finished');
  return {
    heroes: state.heroes.map((hero) => hero.characterId),
    stageNumber: state.stageNumber,
    outcome: state.phase,
    remainingUnits: state.units,
    elapsedMs: Math.round(state.elapsedMs),
    sectionReached: state.section,
    bossesDefeated: state.bossesDefeated,
    enemiesDefeated: state.enemiesDefeated,
    finishedAtIso: finishedAt.toISOString(),
  };
}

function spawnWave(state: SquadState, wave: SquadPendingWave): void {
  const columns = Math.min(C.enemyColumns, wave.count);
  const limit = C.roadHalfWidthM - 0.4;
  for (let index = 0; index < wave.count; index += 1) {
    const column = index % columns;
    const row = Math.floor(index / columns);
    state.enemies.push({
      id: `${wave.id}-${index}`,
      x: clamp(wave.x + (column - (columns - 1) / 2) * C.enemyColumnSpacingM, -limit, limit),
      z: wave.z + row * C.enemyRowSpacingM,
      hp: wave.hp,
      maxHp: wave.hp,
      characterId: state.enemyRoster[(wave.waveIndex + index) % state.enemyRoster.length],
      alive: true,
    });
  }
}

function isAhead(targetZ: number, squadZ: number): boolean {
  return targetZ - squadZ > 0 && targetZ - squadZ <= C.projectileRangeM;
}

function hasTargetInRange(state: SquadState): boolean {
  return state.enemies.some((enemy) => enemy.alive && isAhead(enemy.z, state.z))
    || state.crates.some((crate) => !crate.broken && !crate.passed && isAhead(crate.z, state.z))
    || state.gates.some((gate) => !gate.passed && (gate.left.kind === 'add' || gate.right.kind === 'add')
      && isAhead(gate.z, state.z))
    || state.bosses.some((boss) => !boss.defeated && !boss.settled && isAhead(boss.z, state.z));
}

function fireVolley(state: SquadState, radius: number, events: SquadEvent[]): void {
  const count = Math.min(state.units, C.baseProjectilesPerVolley + C.projectilesPerMultishotLevel * state.upgrades.multishot);
  if (count <= 0) return;
  const total = state.units * C.unitDamage * (1 + C.damageBonusPerLevel * state.upgrades.damage)
    * (1 + C.multishotDamageBonusPerLevel * state.upgrades.multishot);
  const volleyId = state.nextVolleyId++;
  const spreadRadius = Math.min(radius, C.projectileMaxSpreadRadiusM);
  const halfAngle = C.multishotSpreadRadPerLevel * state.upgrades.multishot;
  for (let index = 0; index < count; index += 1) {
    const t = count === 1 ? 0 : (2 * index) / (count - 1) - 1;
    state.projectiles.push({
      id: state.nextProjectileId++, volleyId, source: 'soldier', x: state.x + spreadRadius * t, z: state.z + C.projectileSpawnAheadM,
      vx: C.projectileSpeedMps * Math.tan(halfAngle * t), damage: total / count, travelledM: 0, alive: true,
    });
  }
  events.push({ type: 'volley', count });
}

/** Mary's encore halves every fire interval while it lasts. */
function rapidFactor(state: SquadState): number {
  return state.buffs.rapidMs > 0 ? 0.5 : 1;
}

/** Each hero fires one straight shot on its own cooldown; hero shots raise no volley event. */
function fireHeroes(state: SquadState, dtMs: number): void {
  const fireRate = (1 + C.fireRateBonusPerLevel * state.upgrades.fireRate) / rapidFactor(state);
  const damageBonus = 1 + C.damageBonusPerLevel * state.upgrades.damage;
  state.heroes.forEach((hero, index) => {
    hero.fireCooldownMs -= dtMs;
    if (!state.firing) {
      hero.fireCooldownMs = Math.max(0, hero.fireCooldownMs);
      return;
    }
    if (hero.fireCooldownMs > 0) return;
    const slot = index as SquadHeroSlot;
    state.projectiles.push({
      id: state.nextProjectileId++, volleyId: -1, source: slot,
      x: state.x + HERO_OFFSETS[slot].dx, z: state.z + HERO_OFFSETS[slot].dz + C.projectileSpawnAheadM, vx: 0,
      damage: C.heroBaseDamage * (1 + C.heroDamagePerLevel * (hero.level - 1)) * damageBonus,
      travelledM: 0, alive: true,
    });
    hero.fireCooldownMs += C.heroFireIntervalMs / fireRate;
  });
}

function finishVictory(state: SquadState, events: SquadEvent[]): void {
  state.phase = 'victory';
  events.push({ type: 'finished', outcome: 'victory' });
}

function defeatBoss(state: SquadState, boss: SquadBoss, byContact: boolean, events: SquadEvent[]): boolean {
  boss.hp = 0;
  boss.defeated = true;
  state.bossesDefeated += 1;
  events.push({ type: 'boss-defeated', bossId: boss.id, kind: boss.kind, byContact });
  if (boss.kind !== 'final') return false;
  finishVictory(state, events);
  return true;
}

type DamageSource = 'shot' | 'skill';

function damageEnemy(state: SquadState, enemy: SquadEnemy, amount: number, source: DamageSource, events: SquadEvent[]): void {
  enemy.hp -= amount;
  if (source === 'skill') events.push({ type: 'damage', targetId: enemy.id, kind: 'enemy', amount, x: enemy.x, z: enemy.z, source });
  if (enemy.hp > 0) return;
  enemy.alive = false;
  state.enemiesDefeated += 1;
  events.push({ type: 'enemy-defeated', enemyId: enemy.id });
}

function damageCrate(state: SquadState, crate: SquadCrate, amount: number, source: DamageSource, events: SquadEvent[]): void {
  const dealt = amount * state.passive.crateDamageMultiplier;
  crate.hp -= dealt;
  events.push({ type: 'damage', targetId: crate.id, kind: 'crate', amount: dealt, x: crate.x, z: crate.z, source });
  if (crate.hp > 0) return;
  crate.broken = true;
  let bonusUnits = 0;
  if (state.upgrades[crate.reward] < C.maxUpgradeLevel) state.upgrades[crate.reward] += 1;
  else {
    bonusUnits = C.maxedUpgradeUnitBonus;
    state.units = Math.min(C.unitCap, state.units + bonusUnits);
  }
  events.push({ type: 'crate-broken', crateId: crate.id, reward: crate.reward, level: state.upgrades[crate.reward], bonusUnits });
}

/** Returns true when this hit fells the final boss and wins the run. */
function damageBoss(state: SquadState, boss: SquadBoss, amount: number, source: DamageSource, events: SquadEvent[]): boolean {
  const dealt = amount * state.passive.bossDamageMultiplier;
  boss.hp -= dealt;
  events.push({ type: 'damage', targetId: boss.id, kind: 'boss', amount: dealt, x: 0, z: boss.z, source });
  return boss.hp <= 0 && defeatBoss(state, boss, false, events);
}

/** Casts a ready hero skill. Returns true when the skill fells the final boss and wins the run. */
function castSkill(state: SquadState, slot: SquadHeroSlot, events: SquadEvent[]): boolean {
  const hero = state.heroes[slot];
  if (!hero || hero.skillReadyInMs > 0) return false;
  const skill = getSquadSkill(hero.characterId);
  hero.skillReadyInMs = skill.cooldownMs;
  events.push({ type: 'skill-cast', slot, characterId: hero.characterId, skillId: skill.id });
  if (skill.kind === 'shield') {
    state.buffs.shieldMs = skill.durationMs;
    return false;
  }
  if (skill.kind === 'rapid') {
    state.buffs.rapidMs = skill.durationMs;
    return false;
  }

  const power = skill.power * skillLevelMultiplier(hero.level);
  const inRange = (z: number) => z - state.z > 0 && z - state.z <= skill.rangeM;
  const inLane = (x: number) => Math.abs(x - state.x) <= skill.halfWidthM;
  for (const enemy of state.enemies) {
    if (!enemy.alive || !inRange(enemy.z) || !inLane(enemy.x)) continue;
    damageEnemy(state, enemy, power, 'skill', events);
    if (enemy.alive && skill.kind === 'shockwave') enemy.z += skill.pushBackM;
  }
  for (const crate of state.crates) {
    if (!crate.broken && !crate.passed && inRange(crate.z) && inLane(crate.x)) damageCrate(state, crate, power, 'skill', events);
  }
  for (const boss of state.bosses) {
    if (boss.defeated || boss.settled || !inRange(boss.z)) continue;
    if (damageBoss(state, boss, power * skill.bossMultiplier, 'skill', events)) return true;
  }
  return false;
}

/** Moves projectiles and applies at most one hit each. Returns true when the final boss falls. */
function moveProjectiles(state: SquadState, dtS: number, events: SquadEvent[]): boolean {
  for (const projectile of state.projectiles) {
    if (!projectile.alive) continue;
    const previousZ = projectile.z;
    const dz = C.projectileSpeedMps * dtS;
    projectile.z += dz;
    projectile.x += projectile.vx * dtS;
    projectile.travelledM += dz;
    if (projectile.travelledM > C.projectileRangeM || Math.abs(projectile.x) > C.roadHalfWidthM + 1) {
      projectile.alive = false;
      continue;
    }

    // Each projectile hits only the nearest target it crossed this step.
    let hit: ProjectileHit | null = null;
    let bestZ = Number.POSITIVE_INFINITY;
    for (const enemy of state.enemies) {
      if (enemy.alive && Math.abs(projectile.x - enemy.x) <= C.enemyHalfWidthM
        && enemy.z >= previousZ - 0.5 && enemy.z <= projectile.z + 0.5 && enemy.z < bestZ) {
        hit = { kind: 'enemy', target: enemy };
        bestZ = enemy.z;
      }
    }
    for (const crate of state.crates) {
      if (!crate.broken && !crate.passed && Math.abs(projectile.x - crate.x) <= C.crateHalfWidthM
        && crate.z >= previousZ && crate.z <= projectile.z && crate.z < bestZ) {
        hit = { kind: 'crate', target: crate };
        bestZ = crate.z;
      }
    }
    const side: SquadSide = projectile.x < 0 ? 'left' : 'right';
    // Hero shots fly through gates so gate growth stays one step per soldier volley.
    for (const gate of state.gates) {
      if (projectile.source === 'soldier' && !gate.passed && gate[side].kind === 'add'
        && gate.z >= previousZ && gate.z <= projectile.z && gate.z < bestZ) {
        hit = { kind: 'gate', target: gate };
        bestZ = gate.z;
      }
    }
    for (const boss of state.bosses) {
      if (!boss.defeated && !boss.settled && boss.z >= previousZ && boss.z <= projectile.z + 0.5 && boss.z < bestZ) {
        hit = { kind: 'boss', target: boss };
        bestZ = boss.z;
      }
    }
    if (!hit) continue;
    projectile.alive = false;

    if (hit.kind === 'enemy') {
      damageEnemy(state, hit.target, projectile.damage, 'shot', events);
    } else if (hit.kind === 'crate') {
      damageCrate(state, hit.target, projectile.damage, 'shot', events);
    } else if (hit.kind === 'gate') {
      const gate = hit.target;
      const face = gate[side];
      if (face.kind === 'add' && gate.lastHitVolley[side] !== projectile.volleyId) {
        gate.hits[side] += 1;
        const { gateBonusEvery, gateIncrementBonus } = state.passive;
        const bonus = gateBonusEvery > 0 && gate.hits[side] % gateBonusEvery === 0 ? gateIncrementBonus : 0;
        face.value += C.gateIncrementPerHit + bonus;
        gate.lastHitVolley[side] = projectile.volleyId;
        events.push({ type: 'gate-hit', gateId: gate.id, side, value: face.value });
      }
    } else if (damageBoss(state, hit.target, projectile.damage, 'shot', events)) {
      return true;
    }
  }
  return false;
}

function stepSquad(state: SquadState, dtMs: number, input: SquadInput, events: SquadEvent[]): void {
  const dtS = dtMs / 1000;
  const passive = state.passive;
  state.elapsedMs += dtMs;
  for (const hero of state.heroes) hero.skillReadyInMs = Math.max(0, hero.skillReadyInMs - dtMs);
  state.buffs.shieldMs = Math.max(0, state.buffs.shieldMs - dtMs);
  state.buffs.rapidMs = Math.max(0, state.buffs.rapidMs - dtMs);

  if (input.targetX !== null) {
    state.x = moveToward(state.x, clamp(input.targetX, -C.squadXLimitM, C.squadXLimitM), C.pointerLateralSpeedMps * dtS);
  } else if (input.axis !== 0) {
    state.x = clamp(state.x + input.axis * C.keyboardLateralSpeedMps * dtS, -C.squadXLimitM, C.squadXLimitM);
  }
  state.z += C.forwardSpeedMps * dtS;

  const section = getSectionIndexForZ(state.sections, state.z);
  if (section !== state.section) {
    state.section = section;
    events.push({ type: 'section-changed', section });
  }

  while (state.pendingWaves.length > 0 && state.pendingWaves[0].z <= state.z + C.waveSpawnAheadM) {
    spawnWave(state, state.pendingWaves.shift()!);
  }

  const radius = getFormationRadius(state.units);
  for (const enemy of state.enemies) {
    if (!enemy.alive) continue;
    enemy.z -= C.enemySpeedMps * dtS;
    if (enemy.z - state.z < C.enemySteerDistanceM) enemy.x = moveToward(enemy.x, state.x, C.enemySteerSpeedMps * dtS);
    if (enemy.z - state.z <= C.contactDistanceM && Math.abs(enemy.x - state.x) <= radius + C.contactLateralPaddingM) {
      enemy.alive = false;
      state.contactCount += 1;
      const guarded = state.buffs.shieldMs > 0
        || (passive.contactGuardEvery > 0 && state.contactCount % passive.contactGuardEvery === 0);
      if (!guarded) state.units = Math.max(0, state.units - 1);
      events.push({ type: 'units-lost', count: guarded ? 0 : 1, cause: 'enemy', guarded });
    } else if (enemy.z < state.z - C.enemyPassBehindM) {
      enemy.alive = false;
    }
  }

  state.firing = hasTargetInRange(state);
  state.fireCooldownMs -= dtMs;
  if (!state.firing) {
    state.fireCooldownMs = Math.max(0, state.fireCooldownMs);
  } else if (state.fireCooldownMs <= 0) {
    fireVolley(state, radius, events);
    state.fireCooldownMs += (C.baseFireIntervalMs * rapidFactor(state)) / (1 + C.fireRateBonusPerLevel * state.upgrades.fireRate);
  }
  fireHeroes(state, dtMs);

  if (moveProjectiles(state, dtS, events)) return;
  state.projectiles = state.projectiles.filter((projectile) => projectile.alive);
  state.enemies = state.enemies.filter((enemy) => enemy.alive);

  for (const gate of state.gates) {
    if (gate.passed || gate.z > state.z) continue;
    const side: SquadSide = state.x < 0 ? 'left' : 'right';
    const face = gate[side];
    const before = state.units;
    state.units = face.kind === 'add'
      ? clamp(state.units + face.value, 0, C.unitCap)
      : Math.min(C.unitCap, state.units * face.factor);
    gate.passed = true;
    gate.chosenSide = side;
    events.push({ type: 'gate-passed', gateId: gate.id, side, unitsBefore: before, unitsAfter: state.units });
    if (state.units < before) events.push({ type: 'units-lost', count: before - state.units, cause: 'gate', guarded: false });
  }

  for (const crate of state.crates) {
    if (!crate.passed && crate.z <= state.z) crate.passed = true;
  }

  for (const boss of state.bosses) {
    if (boss.defeated || boss.settled || state.z < boss.z - C.bossStopDistanceM) continue;
    const remaining = Math.ceil(boss.hp);
    boss.settled = true;
    if (state.units > remaining) {
      state.units -= remaining;
      if (remaining > 0) events.push({ type: 'units-lost', count: remaining, cause: 'boss', guarded: false });
      if (defeatBoss(state, boss, true, events)) return;
    } else {
      const lost = state.units;
      state.units = 0;
      events.push({ type: 'units-lost', count: lost, cause: 'boss', guarded: false });
    }
  }

  if (state.phase === 'running' && state.units <= 0) {
    state.phase = 'defeat';
    events.push({ type: 'finished', outcome: 'defeat' });
  }
}
