import { describe, expect, it } from 'vitest';
import { CHARACTERS } from '../characters/characterCatalog';
import type { CharacterId } from '../characters/characterTypes';
import { SQUAD_CONFIG } from './squadConfig';
import { SQUAD_COURSE } from './squadCourse';
import {
  advanceSquad, createSquadResult, createSquadState, getSquadHudSnapshot, setSquadPaused, startSquadRun,
} from './squadSimulation';
import { getSquadSkill } from './squadSkills';
import type {
  SquadCourse, SquadEvent, SquadGateSide, SquadHeroSlot, SquadInput, SquadRunSetup, SquadState,
} from './squadTypes';

const STEP = 1000 / 60;
const idle: SquadInput = { axis: 0, targetX: null };
const FIXED_DATE = new Date('2026-11-27T00:00:00.000Z');
const add = (value: number): SquadGateSide => ({ kind: 'add', value });
const mul = (factor: 2 | 3): SquadGateSide => ({ kind: 'multiply', factor });

type Trio = readonly [CharacterId, CharacterId, CharacterId];
const RIN = 'player-default';
const TOA = 'goth-student';
const RANG = 'cogane-rang';
const HIYORI = 'hanayo-hiyori';
const MARY = 'tokino-mary';
/** Five starting soldiers and no contact guard, so most rules read as plain numbers. */
const TRIO: Trio = [TOA, RANG, HIYORI];

function setup(ids: Trio, level = 1, stageNumber = 10): SquadRunSetup {
  const hero = (characterId: CharacterId) => ({ characterId, level });
  return { heroes: [hero(ids[0]), hero(ids[1]), hero(ids[2])], stageNumber };
}

function course(partial: Partial<SquadCourse>): SquadCourse {
  return { gates: [], waves: [], crates: [], bosses: [], ...partial };
}

function started(ids: Trio, testCourse: SquadCourse, level = 1): SquadState {
  const state = createSquadState(setup(ids, level), testCourse);
  startSquadRun(state);
  return state;
}

function holdFire(state: SquadState, heroesToo = true): void {
  state.fireCooldownMs = Infinity;
  if (heroesToo) state.heroes.forEach((hero) => { hero.fireCooldownMs = Infinity; });
}

const castInput = (slot: SquadHeroSlot): SquadInput => ({ axis: 0, targetX: null, castSlots: [slot] });

function placeEnemy(state: SquadState, id: string, x: number, dz: number, hp: number): void {
  state.enemies.push({ id, x, z: state.z + dz, hp, maxHp: hp, characterId: state.enemyRoster[0], alive: true });
}

function runFor(state: SquadState, ms: number, input: SquadInput | ((state: SquadState) => SquadInput) = idle): SquadEvent[] {
  const events: SquadEvent[] = [];
  for (let elapsed = 0; elapsed < ms - 1e-6 && state.phase === 'running'; elapsed += STEP) {
    events.push(...advanceSquad(state, STEP, typeof input === 'function' ? input(state) : input));
  }
  return events;
}

function ofType<T extends SquadEvent['type']>(events: SquadEvent[], type: T): Extract<SquadEvent, { type: T }>[] {
  return events.filter((event): event is Extract<SquadEvent, { type: T }> => event.type === type);
}

function gateOutcome(units: number, side: SquadGateSide): number {
  return side.kind === 'add' ? units + side.value : units * side.factor;
}

function greedyBot(state: SquadState): SquadInput {
  const gate = state.gates.find((candidate) => !candidate.passed && candidate.z - state.z <= 50);
  if (gate) {
    const left = gateOutcome(state.units, gate.left);
    const right = gateOutcome(state.units, gate.right);
    return { axis: 0, targetX: left >= right ? -2.5 : 2.5 };
  }
  const crate = state.crates.find((candidate) => !candidate.broken && !candidate.passed && candidate.z - state.z <= 40);
  return { axis: 0, targetX: crate ? crate.x : 0 };
}

/**
 * The greedy bot saves its skills for bosses, as a player would: once a boss is within 25m it casts every ready skill.
 * Casting on cooldown would make Mary's encore line up with some bosses and not others, which only measures stage length.
 */
function greedySkillBot(state: SquadState): SquadInput {
  const bossNear = state.bosses.some((boss) => !boss.defeated && !boss.settled && boss.z - state.z <= 25);
  return { ...greedyBot(state), castSlots: bossNear ? [0, 1, 2] : [] };
}

function worstBot(state: SquadState): SquadInput {
  const gate = state.gates.find((candidate) => !candidate.passed && candidate.z - state.z <= 50);
  if (!gate) return { axis: 0, targetX: 0 };
  return { axis: 0, targetX: gateOutcome(state.units, gate.left) < gateOutcome(state.units, gate.right) ? -2.5 : 2.5 };
}

/** Plays the setup's own stage course to the end. */
function playStage(ids: Trio, stageNumber: number, level: number, bot: (state: SquadState) => SquadInput): SquadState {
  const state = createSquadState(setup(ids, level, stageNumber));
  startSquadRun(state);
  runFor(state, 200_000, bot);
  return state;
}

describe('squad state', () => {
  it('starts with combined-passive soldiers and a two-character enemy roster', () => {
    expect(createSquadState(setup([RIN, HIYORI, MARY])).units).toBe(7);
    const state = createSquadState(setup(TRIO));
    expect(state.units).toBe(5);
    expect(state.phase).toBe('ready');
    expect(state.stageNumber).toBe(10);
    expect(state.heroes).toEqual(TRIO.map((characterId) => ({
      characterId, level: 1, fireCooldownMs: 0, skillReadyInMs: getSquadSkill(characterId).cooldownMs / 2,
    })));
    expect(state.buffs).toEqual({ shieldMs: 0, rapidMs: 0 });
    expect(state.enemyRoster).toEqual([RIN, MARY]);
  });

  it.each([
    ['two heroes', { heroes: [{ characterId: RIN, level: 1 }, { characterId: TOA, level: 1 }], stageNumber: 1 }],
    ['a duplicate hero', setup([RIN, RIN, TOA])],
    ['level 0', setup(TRIO, 0)],
    ['level 11', setup(TRIO, 11)],
    ['stage 0', setup(TRIO, 1, 0)],
    ['stage 11', setup(TRIO, 1, 11)],
  ])('rejects a setup with %s', (_label, invalid) => {
    expect(() => createSquadState(invalid as SquadRunSetup)).toThrow(/Invalid squad setup/);
  });

  it('dresses wave enemies only as the two undeployed characters', () => {
    const state = started(TRIO, course({ waves: [{ z: 50, x: 0, count: 6, hp: 3 }] }));
    advanceSquad(state, STEP, idle);
    expect(state.enemies).toHaveLength(6);
    expect(new Set(state.enemies.map(({ characterId }) => characterId))).toEqual(new Set([RIN, MARY]));
  });

  it('picks the boss character from CHARACTERS by index, wrapping past the end', () => {
    const state = createSquadState(setup(TRIO), course({ bosses: [{ z: 50, kind: 'mid', hp: 10, characterIndex: 6 }] }));
    expect(state.bosses[0].characterId).toBe(CHARACTERS[1].id);
  });

  it('copies course data so a run never mutates SQUAD_COURSE', () => {
    const state = createSquadState(setup(TRIO));
    const left = state.gates[0].left;
    if (left.kind === 'add') left.value = 999;
    expect(SQUAD_COURSE.gates[0].left).toEqual({ kind: 'add', value: 5 });
  });

  it('does nothing before the run starts and then moves forward at 10 m/s', () => {
    const state = createSquadState(setup(TRIO), course({}));
    expect(advanceSquad(state, STEP, idle)).toEqual([]);
    expect(state.z).toBe(0);
    startSquadRun(state);
    runFor(state, 1000);
    expect(state.z).toBeCloseTo(10, 1);
    expect(state.elapsedMs).toBeCloseTo(1000, 0);
  });

  it('pauses and resumes only between running and paused', () => {
    const state = started(TRIO, course({}));
    setSquadPaused(state, true);
    expect(state.phase).toBe('paused');
    expect(advanceSquad(state, STEP, idle)).toEqual([]);
    setSquadPaused(state, false);
    expect(state.phase).toBe('running');
  });
});

describe('squad movement and gates', () => {
  it('clamps keyboard steering at the road limit and follows a pointer target at 12 m/s', () => {
    const keyboard = started(TRIO, course({}));
    runFor(keyboard, 1000, { axis: 1, targetX: null });
    expect(keyboard.x).toBe(4);
    const pointer = started(TRIO, course({}));
    runFor(pointer, 100, { axis: 0, targetX: -2 });
    expect(pointer.x).toBeCloseTo(-1.2, 5);
  });

  it('applies add, multiply and fatal negative gates on the side the squad passes', () => {
    const addGate = started(TRIO, course({ gates: [{ z: 5, left: add(5), right: mul(3) }] }));
    holdFire(addGate);
    addGate.x = -2;
    runFor(addGate, 600);
    expect(addGate.units).toBe(10);

    const multiplyGate = started(TRIO, course({ gates: [{ z: 5, left: add(5), right: mul(3) }] }));
    holdFire(multiplyGate);
    multiplyGate.x = 2;
    runFor(multiplyGate, 600);
    expect(multiplyGate.units).toBe(15);

    const fatal = started(TRIO, course({ gates: [{ z: 5, left: add(-10), right: mul(2) }] }));
    holdFire(fatal);
    fatal.x = -2;
    const events = runFor(fatal, 600);
    expect(fatal.units).toBe(0);
    expect(ofType(events, 'units-lost')).toEqual([{ type: 'units-lost', count: 5, cause: 'gate', guarded: false }]);
    expect(ofType(events, 'finished')).toEqual([{ type: 'finished', outcome: 'defeat' }]);
  });

  it('raises an add gate by one per volley hit, one more on every second hit with Hiyori, but never a multiply gate', () => {
    const measure = (ids: Trio) => {
      const state = started(ids, course({ gates: [{ z: 25, left: mul(2), right: add(-8) }] }));
      state.x = 2;
      const events = runFor(state, 2600, { axis: 0, targetX: 2 });
      const face = state.gates[0].right;
      return { value: face.kind === 'add' ? face.value : NaN, hits: ofType(events, 'gate-hit').length, volleys: ofType(events, 'volley').length };
    };
    const plain = measure([TOA, RANG, MARY]);
    expect(plain.hits).toBeGreaterThan(0);
    expect(plain.hits).toBeLessThanOrEqual(plain.volleys);
    expect(plain.value + 8).toBe(plain.hits);
    const hiyori = measure([TOA, RANG, HIYORI]);
    expect(hiyori.hits).toBeGreaterThan(2);
    expect(hiyori.value + 8).toBe(hiyori.hits + Math.floor(hiyori.hits / 2));

    const multiplyOnly = started(TRIO, course({ gates: [{ z: 25, left: add(-8), right: mul(2) }] }));
    multiplyOnly.x = 2;
    expect(ofType(runFor(multiplyOnly, 2600, { axis: 0, targetX: 2 }), 'gate-hit')).toHaveLength(0);
  });

  it('lets hero shots fly through gates without raising them', () => {
    const state = started(TRIO, course({ gates: [{ z: 25, left: mul(2), right: add(-8) }] }));
    holdFire(state, false);
    state.x = 2;
    let heroShots = 0;
    const events: SquadEvent[] = [];
    for (let elapsed = 0; elapsed < 2000; elapsed += STEP) {
      events.push(...advanceSquad(state, STEP, { axis: 0, targetX: 2 }));
      heroShots = Math.max(heroShots, state.projectiles.filter(({ source }) => source !== 'soldier').length);
    }
    expect(heroShots).toBeGreaterThan(0);
    expect(ofType(events, 'gate-hit')).toHaveLength(0);
    expect(state.gates[0].right).toEqual({ kind: 'add', value: -8 });
  });
});

describe('squad combat', () => {
  it('does not fire when nothing is in range', () => {
    const state = started(TRIO, course({}));
    expect(ofType(runFor(state, 2000), 'volley')).toHaveLength(0);
    expect(state.projectiles).toHaveLength(0);
  });

  it('fires min(units, 3 + 2 x multishot) soldier projectiles per volley', () => {
    const target = course({ crates: [{ z: 20, x: 0, hp: 100_000, reward: 'damage' }] });
    const base = started(TRIO, target);
    expect(ofType(advanceSquad(base, STEP, idle), 'volley')).toEqual([{ type: 'volley', count: 3 }]);
    expect(base.projectiles.filter(({ source }) => source === 'soldier')).toHaveLength(3);
    const spread = started(TRIO, target);
    spread.upgrades.multishot = 2;
    expect(ofType(advanceSquad(spread, STEP, idle), 'volley')).toEqual([{ type: 'volley', count: 5 }]);
  });

  it('fires one shot per hero on their own cooldown while soldiers hold fire', () => {
    const state = started(TRIO, course({ crates: [{ z: 10, x: 0, hp: 1000, reward: 'damage' }] }));
    holdFire(state, false);
    const sources = new Set<SquadState['projectiles'][number]['source']>();
    const events: SquadEvent[] = [];
    for (let elapsed = 0; elapsed < 1000; elapsed += STEP) {
      events.push(...advanceSquad(state, STEP, idle));
      for (const { source } of state.projectiles) sources.add(source);
    }
    expect(sources).toEqual(new Set([0, 1, 2]));
    expect(ofType(events, 'volley')).toHaveLength(0);
    expect(state.crates[0].hp).toBeLessThan(1000);
  });

  it('adds heroDamagePerLevel hero damage per level', () => {
    const dealt = (level: number) => {
      const state = started(TRIO, course({ crates: [{ z: 10, x: 0, hp: 10_000, reward: 'damage' }] }), level);
      holdFire(state, false);
      runFor(state, 1000);
      return 10_000 - state.crates[0].hp;
    };
    expect(dealt(10) / dealt(1)).toBeCloseTo(1 + 9 * SQUAD_CONFIG.heroDamagePerLevel, 2);
  });

  it('loses a soldier per enemy contact and lets a deployed Mary shrug off every fifth contact', () => {
    const one = started(TRIO, course({ waves: [{ z: 3, x: 0, count: 1, hp: 999 }] }));
    const events = runFor(one, 1000);
    expect(one.units).toBe(4);
    expect(ofType(events, 'units-lost')).toEqual([{ type: 'units-lost', count: 1, cause: 'enemy', guarded: false }]);

    const waves = [3, 13, 23, 33, 43].map((z) => ({ z, x: 0, count: 1, hp: 1_000_000 })); // tough enough to survive hero fire
    const mary = started([MARY, TOA, RANG], course({ waves }));
    const contacts = ofType(runFor(mary, 5000), 'units-lost');
    expect(contacts).toHaveLength(5);
    expect(contacts.map(({ guarded }) => guarded)).toEqual([false, false, false, false, true]);
    expect(mary.units).toBe(1);
  });

  it('turns a broken crate into an upgrade level, or five soldiers once maxed, with Toa dealing 20% more', () => {
    const crate = course({ crates: [{ z: 10, x: 0, hp: 1, reward: 'damage' }] });
    const first = started(TRIO, crate);
    expect(ofType(runFor(first, 1000), 'crate-broken')).toEqual([
      { type: 'crate-broken', crateId: 'crate-10', reward: 'damage', level: 1, bonusUnits: 0 },
    ]);
    expect(first.upgrades.damage).toBe(1);

    const maxed = started(TRIO, crate);
    maxed.upgrades.damage = 4;
    expect(ofType(runFor(maxed, 1000), 'crate-broken')[0]).toMatchObject({ level: 4, bonusUnits: 5 });
    expect(maxed.units).toBe(10);

    const sturdy = course({ crates: [{ z: 10, x: 0, hp: 1000, reward: 'damage' }] });
    const dealt = (ids: Trio) => {
      const state = started(ids, sturdy);
      runFor(state, 500);
      return 1000 - state.crates[0].hp;
    };
    expect(dealt([TOA, RANG, HIYORI]) / dealt([RANG, HIYORI, MARY])).toBeCloseTo(1.2, 5);
  });

  it('settles a boss reached alive as soldiers versus remaining HP', () => {
    const boss = course({ bosses: [{ z: 20, kind: 'mid', hp: 30, characterIndex: 0 }] });
    const strong = started(TRIO, boss);
    strong.units = 50;
    holdFire(strong);
    const events = runFor(strong, 2000);
    expect(strong.units).toBe(20);
    expect(ofType(events, 'units-lost')).toEqual([{ type: 'units-lost', count: 30, cause: 'boss', guarded: false }]);
    expect(ofType(events, 'boss-defeated')).toEqual([{ type: 'boss-defeated', bossId: 'boss-20', kind: 'mid', byContact: true }]);

    const weak = started(TRIO, boss);
    weak.units = 10;
    holdFire(weak);
    expect(ofType(runFor(weak, 2000), 'finished')).toEqual([{ type: 'finished', outcome: 'defeat' }]);
    expect(weak.units).toBe(0);

    const tough = course({ bosses: [{ z: 25, kind: 'mid', hp: 10_000, characterIndex: 0 }] });
    const dealt = (ids: Trio) => {
      const state = started(ids, tough);
      runFor(state, 1000); // projectiles need ~0.55s to reach z=25; the squad settles only at z=23
      return 10_000 - state.bosses[0].hp;
    };
    expect(dealt([RANG, TOA, HIYORI]) / dealt([TOA, HIYORI, MARY])).toBeCloseTo(1.1, 5);
  });

  it('wins exactly once when the final boss falls and then stops advancing', () => {
    const state = started(TRIO, course({ bosses: [{ z: 10, kind: 'final', hp: 1, characterIndex: 2 }] }));
    const events = runFor(state, 2000);
    expect(ofType(events, 'finished')).toEqual([{ type: 'finished', outcome: 'victory' }]);
    expect(state.phase).toBe('victory');
    expect(advanceSquad(state, STEP, idle)).toEqual([]);
    expect(createSquadResult(state, FIXED_DATE)).toMatchObject({
      heroes: [...TRIO], stageNumber: 10, outcome: 'victory', bossesDefeated: 1,
    });
  });

  it('reports section changes at 600m and 1,200m', () => {
    const state = started(TRIO, course({}));
    const sections = ofType(runFor(state, 125_000), 'section-changed').map(({ section }) => section);
    expect(sections).toEqual([2, 3]);
  });

  it('caps the squad at 999 soldiers', () => {
    const state = started(TRIO, course({ gates: [{ z: 5, left: mul(2), right: mul(3) }] }));
    state.units = 600;
    state.x = -2;
    runFor(state, 600);
    expect(state.units).toBe(999);
  });

  it('exposes the nearest visible boss on the HUD snapshot', () => {
    const state = started(TRIO, course({ bosses: [{ z: 80, kind: 'final', hp: 2500, characterIndex: 2 }] }));
    expect(getSquadHudSnapshot(state).boss).toEqual({ kind: 'final', hp: 2500, maxHp: 2500 });
  });

  it('produces identical results for identical input', { timeout: 60_000 }, () => {
    const first = createSquadResult(playStage([RIN, HIYORI, MARY], 10, 6, greedySkillBot), FIXED_DATE);
    const second = createSquadResult(playStage([RIN, HIYORI, MARY], 10, 6, greedySkillBot), FIXED_DATE);
    expect(second).toEqual(first);
  });
});

describe('squad stages in the simulation', () => {
  it("takes its sections and course from the setup's stage", () => {
    const forest = createSquadState(setup(TRIO, 1, 4));
    expect(forest.sections.map(({ biomeId }) => biomeId)).toEqual(['moonlit-forest']);
    expect(forest.bosses).toHaveLength(1);
    expect(createSquadState(setup(TRIO, 1, 10)).sections).toHaveLength(3);
  });

  it('never changes section on a one-section stage', () => {
    const state = started(TRIO, course({}));
    state.sections = createSquadState(setup(TRIO, 1, 5)).sections;
    expect(ofType(runFor(state, 90_000), 'section-changed')).toHaveLength(0);
  });

  it('shows the stage number on the HUD', () => {
    expect(getSquadHudSnapshot(createSquadState(setup(TRIO, 1, 7))).stageNumber).toBe(7);
  });
});

describe('squad skills', () => {
  it('starts half charged and casts only once the cooldown has run out', () => {
    const state = started([RIN, HIYORI, MARY], course({}));
    expect(state.heroes[0].skillReadyInMs).toBe(10_000);
    expect(ofType(advanceSquad(state, STEP, castInput(0)), 'skill-cast')).toHaveLength(0);
    runFor(state, 10_000);
    expect(ofType(advanceSquad(state, STEP, castInput(0)), 'skill-cast')).toEqual([
      { type: 'skill-cast', slot: 0, characterId: RIN, skillId: 'rin-cloud-storm' },
    ]);
    expect(state.heroes[0].skillReadyInMs).toBeCloseTo(20_000 - STEP, 5);
    expect(ofType(advanceSquad(state, STEP, castInput(0)), 'skill-cast')).toHaveLength(0);
  });

  it('ignores casts before the run starts and while paused', () => {
    const ready = createSquadState(setup(TRIO), course({}));
    ready.heroes[0].skillReadyInMs = 0;
    expect(advanceSquad(ready, STEP, castInput(0))).toEqual([]);
    expect(ready.heroes[0].skillReadyInMs).toBe(0);

    const paused = started(TRIO, course({}));
    paused.heroes[0].skillReadyInMs = 0;
    setSquadPaused(paused, true);
    expect(advanceSquad(paused, STEP, castInput(0))).toEqual([]);
    setSquadPaused(paused, false);
    expect(ofType(advanceSquad(paused, STEP, castInput(0)), 'skill-cast')).toHaveLength(1);
  });

  it("hits every enemy in Rin's wide area ahead and nothing beyond its range", () => {
    const state = started([RIN, HIYORI, MARY], course({}));
    holdFire(state);
    state.heroes[0].skillReadyInMs = 0;
    placeEnemy(state, 'near', 0, 10, 30);
    placeEnemy(state, 'far', 0, 40, 30);
    const events = advanceSquad(state, STEP, castInput(0));
    expect(ofType(events, 'damage')).toEqual([
      { type: 'damage', targetId: 'near', kind: 'enemy', amount: 40, x: 0, z: 10, source: 'skill' },
    ]);
    expect(ofType(events, 'enemy-defeated')).toEqual([{ type: 'enemy-defeated', enemyId: 'near' }]);
    expect(state.enemies.map(({ id, hp }) => [id, hp])).toEqual([['far', 30]]);
  });

  it("pierces a narrow line with Toa's skill all the way to 40m", () => {
    const state = started(TRIO, course({}));
    holdFire(state);
    state.heroes[0].skillReadyInMs = 0;
    placeEnemy(state, 'centre', 0.5, 10, 100);
    placeEnemy(state, 'wide', 2, 10, 100);
    placeEnemy(state, 'deep', 0, 35, 100);
    const hit = ofType(advanceSquad(state, STEP, castInput(0)), 'damage').map(({ targetId }) => targetId);
    expect(hit).toEqual(['centre', 'deep']);
    expect(state.enemies.find(({ id }) => id === 'wide')?.hp).toBe(100);
  });

  it("pushes enemies that survive Rang's shockwave back by 8m", () => {
    const state = started([RANG, TOA, HIYORI], course({}));
    holdFire(state);
    state.heroes[0].skillReadyInMs = 0;
    placeEnemy(state, 'close', 0, 10, 100);
    placeEnemy(state, 'outside', 0, 20, 100);
    advanceSquad(state, STEP, castInput(0));
    const z = (id: string) => state.enemies.find((enemy) => enemy.id === id)!.z - state.z;
    const stepMove = (10 + 2) * (STEP / 1000); // squad forward plus enemy approach during the step
    expect(z('close')).toBeCloseTo(18 - stepMove, 5);
    expect(z('outside')).toBeCloseTo(20 - stepMove, 5);
    expect(state.enemies.find(({ id }) => id === 'close')?.hp).toBe(70);
  });

  it("guards every contact during Hiyori's five-second ward and lets it expire", () => {
    const waves = [3, 13, 23, 33, 80].map((z) => ({ z, x: 0, count: 1, hp: 1_000_000 })); // tough enough to survive hero fire
    const state = started([HIYORI, TOA, RANG], course({ waves }));
    state.heroes[0].skillReadyInMs = 0;
    const events = advanceSquad(state, STEP, castInput(0));
    events.push(...runFor(state, 8000));
    expect(ofType(events, 'units-lost').map(({ guarded }) => guarded)).toEqual([true, true, true, true, false]);
    expect(state.units).toBe(4);
    expect(state.buffs.shieldMs).toBe(0);
  });

  it("doubles the fire rate during Mary's encore", () => {
    const volleys = (cast: boolean) => {
      const state = started([MARY, TOA, RANG], course({ crates: [{ z: 25, x: 0, hp: 1_000_000, reward: 'damage' }] }));
      state.heroes[0].skillReadyInMs = 0;
      const events = cast ? advanceSquad(state, STEP, castInput(0)) : advanceSquad(state, STEP, idle);
      events.push(...runFor(state, 2000 - STEP));
      return ofType(events, 'volley').length;
    };
    const normal = volleys(false);
    expect(normal).toBeGreaterThan(4);
    expect(Math.abs(volleys(true) - 2 * normal)).toBeLessThanOrEqual(1);
  });

  it('deals skill power x level x boss multiplier x passive to a boss', () => {
    const state = started([RIN, RANG, HIYORI], course({ bosses: [{ z: 20, kind: 'mid', hp: 10_000, characterIndex: 0 }] }), 3);
    holdFire(state);
    state.heroes[0].skillReadyInMs = 0;
    const [damage] = ofType(advanceSquad(state, STEP, castInput(0)), 'damage');
    expect(damage).toMatchObject({ targetId: 'boss-20', kind: 'boss', x: 0, z: 20, source: 'skill' });
    expect(damage.amount).toBeCloseTo(40 * 1.16 * getSquadSkill(RIN).bossMultiplier * 1.1, 6);
    expect(state.bosses[0].hp).toBeCloseTo(10_000 - damage.amount, 6);
  });

  it('wins at once when a skill fells the final boss', () => {
    const state = started([RIN, HIYORI, MARY], course({ bosses: [{ z: 20, kind: 'final', hp: 100, characterIndex: 2 }] }));
    state.heroes[0].skillReadyInMs = 0;
    const events = advanceSquad(state, STEP, castInput(0));
    expect(ofType(events, 'finished')).toEqual([{ type: 'finished', outcome: 'victory' }]);
    expect(state.z).toBe(0);
  });

  it('reports shot damage on crates and bosses but not on ordinary enemies', () => {
    const targets = started(TRIO, course({
      crates: [{ z: 10, x: 0, hp: 30, reward: 'damage' }], bosses: [{ z: 25, kind: 'mid', hp: 10_000, characterIndex: 0 }],
    }));
    const kinds = new Set(ofType(runFor(targets, 1500), 'damage').map(({ kind, source }) => `${kind}:${source}`));
    expect(kinds).toEqual(new Set(['crate:shot', 'boss:shot']));

    const crowd = started(TRIO, course({ waves: [{ z: 20, x: 0, count: 6, hp: 999 }] }));
    const events = runFor(crowd, 1000);
    expect(ofType(events, 'volley').length).toBeGreaterThan(0);
    expect(ofType(events, 'damage')).toHaveLength(0);
  });

  it('exposes three skill cards on the HUD in slot order with whole-millisecond timers', () => {
    const state = started([RIN, HIYORI, MARY], course({}));
    advanceSquad(state, STEP, idle);
    const { skills } = getSquadHudSnapshot(state);
    expect(skills.map(({ slot, characterId, skillId, cooldownMs }) => [slot, characterId, skillId, cooldownMs])).toEqual([
      [0, RIN, 'rin-cloud-storm', 20_000], [1, HIYORI, 'hiyori-blossom-ward', 25_000], [2, MARY, 'mary-encore', 22_000],
    ]);
    expect(skills.map(({ readyInMs }) => readyInMs)).toEqual([9984, 12_484, 10_984]);
  });
});

describe('squad balance', () => {
  // Rin, Hiyori and Mary at one shared level: later stages need levelled heroes, and careless gate picks lose stage 1.
  it.each([
    [1, 'greedy', 1, 'victory'],
    [1, 'worst', 1, 'defeat'],
    [5, 'greedy', 3, 'victory'],
    [9, 'greedy', 5, 'victory'],
    [9, 'greedy', 1, 'defeat'],
    [10, 'greedy', 6, 'victory'],
    [10, 'greedy', 3, 'defeat'],
  ] as const)('stage %i with a %s bot at level %i ends in %s', { timeout: 60_000 }, (stageNumber, bot, level, outcome) => {
    const state = playStage([RIN, HIYORI, MARY], stageNumber, level, bot === 'greedy' ? greedySkillBot : worstBot);
    expect(state.phase).toBe(outcome);
  });

  it('runs stage 10 for about three minutes', { timeout: 60_000 }, () => {
    const state = playStage([RIN, HIYORI, MARY], 10, 6, greedySkillBot);
    expect(state.elapsedMs).toBeGreaterThanOrEqual(175_000);
    expect(state.elapsedMs).toBeLessThanOrEqual(185_000);
  });
});
