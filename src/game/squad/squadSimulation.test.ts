import { describe, expect, it } from 'vitest';
import { CHARACTERS } from '../characters/characterCatalog';
import type { CharacterId } from '../characters/characterTypes';
import { SQUAD_COURSE } from './squadCourse';
import {
  advanceSquad, createSquadResult, createSquadState, getSquadHudSnapshot, setSquadPaused, startSquadRun,
} from './squadSimulation';
import type { SquadCourse, SquadEvent, SquadGateSide, SquadInput, SquadState } from './squadTypes';

const STEP = 1000 / 60;
const idle: SquadInput = { axis: 0, targetX: null };
const FIXED_DATE = new Date('2026-11-27T00:00:00.000Z');
const add = (value: number): SquadGateSide => ({ kind: 'add', value });
const mul = (factor: 2 | 3): SquadGateSide => ({ kind: 'multiply', factor });

function course(partial: Partial<SquadCourse>): SquadCourse {
  return { gates: [], waves: [], crates: [], bosses: [], ...partial };
}

function started(characterId: CharacterId, testCourse: SquadCourse): SquadState {
  const state = createSquadState(characterId, testCourse);
  startSquadRun(state);
  return state;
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

function worstBot(state: SquadState): SquadInput {
  const gate = state.gates.find((candidate) => !candidate.passed && candidate.z - state.z <= 50);
  if (!gate) return { axis: 0, targetX: 0 };
  return { axis: 0, targetX: gateOutcome(state.units, gate.left) < gateOutcome(state.units, gate.right) ? -2.5 : 2.5 };
}

function playFullCourse(characterId: CharacterId, bot: (state: SquadState) => SquadInput): SquadState {
  const state = started(characterId, SQUAD_COURSE);
  runFor(state, 200_000, bot);
  return state;
}

describe('squad state', () => {
  it('starts with passive-adjusted units and a four-character enemy roster', () => {
    expect(createSquadState('player-default').units).toBe(7);
    const toa = createSquadState('goth-student');
    expect(toa.units).toBe(5);
    expect(toa.phase).toBe('ready');
    expect(toa.enemyRoster).toHaveLength(4);
    expect(toa.enemyRoster).not.toContain('goth-student');
  });

  it('copies course data so a run never mutates SQUAD_COURSE', () => {
    const state = createSquadState('player-default');
    const left = state.gates[0].left;
    if (left.kind === 'add') left.value = 999;
    expect(SQUAD_COURSE.gates[0].left).toEqual({ kind: 'add', value: 5 });
  });

  it('does nothing before the run starts and then moves forward at 10 m/s', () => {
    const state = createSquadState('goth-student', course({}));
    expect(advanceSquad(state, STEP, idle)).toEqual([]);
    expect(state.z).toBe(0);
    startSquadRun(state);
    runFor(state, 1000);
    expect(state.z).toBeCloseTo(10, 1);
    expect(state.elapsedMs).toBeCloseTo(1000, 0);
  });

  it('pauses and resumes only between running and paused', () => {
    const state = started('goth-student', course({}));
    setSquadPaused(state, true);
    expect(state.phase).toBe('paused');
    expect(advanceSquad(state, STEP, idle)).toEqual([]);
    setSquadPaused(state, false);
    expect(state.phase).toBe('running');
  });
});

describe('squad movement and gates', () => {
  it('clamps keyboard steering at the road limit and follows a pointer target at 12 m/s', () => {
    const keyboard = started('goth-student', course({}));
    runFor(keyboard, 1000, { axis: 1, targetX: null });
    expect(keyboard.x).toBe(4);
    const pointer = started('goth-student', course({}));
    runFor(pointer, 100, { axis: 0, targetX: -2 });
    expect(pointer.x).toBeCloseTo(-1.2, 5);
  });

  it('applies add, multiply and fatal negative gates on the side the squad passes', () => {
    const addGate = started('goth-student', course({ gates: [{ z: 5, left: add(5), right: mul(3) }] }));
    addGate.fireCooldownMs = Infinity;
    addGate.x = -2;
    runFor(addGate, 600);
    expect(addGate.units).toBe(10);

    const multiplyGate = started('goth-student', course({ gates: [{ z: 5, left: add(5), right: mul(3) }] }));
    multiplyGate.fireCooldownMs = Infinity;
    multiplyGate.x = 2;
    runFor(multiplyGate, 600);
    expect(multiplyGate.units).toBe(15);

    const fatal = started('goth-student', course({ gates: [{ z: 5, left: add(-10), right: mul(2) }] }));
    fatal.fireCooldownMs = Infinity;
    fatal.x = -2;
    const events = runFor(fatal, 600);
    expect(fatal.units).toBe(0);
    expect(ofType(events, 'units-lost')).toEqual([{ type: 'units-lost', count: 5, cause: 'gate', guarded: false }]);
    expect(ofType(events, 'finished')).toEqual([{ type: 'finished', outcome: 'defeat' }]);
  });

  it('raises an add gate by one per volley hit and by two for Hiyori, but never a multiply gate', () => {
    const measure = (characterId: CharacterId) => {
      const state = started(characterId, course({ gates: [{ z: 25, left: mul(2), right: add(-8) }] }));
      state.x = 2;
      const events = runFor(state, 2600, { axis: 0, targetX: 2 });
      const face = state.gates[0].right;
      return { value: face.kind === 'add' ? face.value : NaN, hits: ofType(events, 'gate-hit').length, volleys: ofType(events, 'volley').length };
    };
    const toa = measure('goth-student');
    expect(toa.hits).toBeGreaterThan(0);
    expect(toa.hits).toBeLessThanOrEqual(toa.volleys);
    expect(toa.value + 8).toBe(toa.hits);
    const hiyori = measure('hanayo-hiyori');
    expect(hiyori.value + 8).toBe(2 * hiyori.hits);

    const multiplyOnly = started('goth-student', course({ gates: [{ z: 25, left: add(-8), right: mul(2) }] }));
    multiplyOnly.x = 2;
    expect(ofType(runFor(multiplyOnly, 2600, { axis: 0, targetX: 2 }), 'gate-hit')).toHaveLength(0);
  });
});

describe('squad combat', () => {
  it('does not fire when nothing is in range', () => {
    expect(ofType(runFor(started('goth-student', course({})), 2000), 'volley')).toHaveLength(0);
  });

  it('fires min(units, 3 + 2 x multishot) projectiles per volley', () => {
    const target = course({ crates: [{ z: 20, x: 0, hp: 100_000, reward: 'damage' }] });
    const base = started('goth-student', target);
    expect(ofType(advanceSquad(base, STEP, idle), 'volley')).toEqual([{ type: 'volley', count: 3 }]);
    const spread = started('goth-student', target);
    spread.upgrades.multishot = 2;
    expect(ofType(advanceSquad(spread, STEP, idle), 'volley')).toEqual([{ type: 'volley', count: 5 }]);
  });

  it('loses a unit per enemy contact and lets Mary shrug off every fifth contact', () => {
    const one = started('goth-student', course({ waves: [{ z: 3, x: 0, count: 1, hp: 999 }] }));
    const events = runFor(one, 1000);
    expect(one.units).toBe(4);
    expect(ofType(events, 'units-lost')).toEqual([{ type: 'units-lost', count: 1, cause: 'enemy', guarded: false }]);

    const waves = [3, 13, 23, 33, 43].map((z) => ({ z, x: 0, count: 1, hp: 999 }));
    const mary = started('tokino-mary', course({ waves }));
    const contacts = ofType(runFor(mary, 5000), 'units-lost');
    expect(contacts).toHaveLength(5);
    expect(contacts.map(({ guarded }) => guarded)).toEqual([false, false, false, false, true]);
    expect(mary.units).toBe(1);
  });

  it('turns a broken crate into an upgrade level, or five units once maxed, with Toa dealing 20% more', () => {
    const crate = course({ crates: [{ z: 10, x: 0, hp: 1, reward: 'damage' }] });
    const first = started('goth-student', crate);
    expect(ofType(runFor(first, 1000), 'crate-broken')).toEqual([
      { type: 'crate-broken', crateId: 'crate-10', reward: 'damage', level: 1, bonusUnits: 0 },
    ]);
    expect(first.upgrades.damage).toBe(1);

    const maxed = started('goth-student', crate);
    maxed.upgrades.damage = 4;
    expect(ofType(runFor(maxed, 1000), 'crate-broken')[0]).toMatchObject({ level: 4, bonusUnits: 5 });
    expect(maxed.units).toBe(10);

    const sturdy = course({ crates: [{ z: 10, x: 0, hp: 1000, reward: 'damage' }] });
    const dealt = (characterId: CharacterId) => {
      const state = started(characterId, sturdy);
      runFor(state, 500);
      return 1000 - state.crates[0].hp;
    };
    expect(dealt('goth-student') / dealt('hanayo-hiyori')).toBeCloseTo(1.2, 5);
  });

  it('settles a boss reached alive as units versus remaining HP', () => {
    const boss = course({ bosses: [{ z: 20, kind: 'mid', hp: 30, rosterSlot: 0 }] });
    const strong = started('goth-student', boss);
    strong.units = 50;
    strong.fireCooldownMs = Infinity;
    const events = runFor(strong, 2000);
    expect(strong.units).toBe(20);
    expect(ofType(events, 'units-lost')).toEqual([{ type: 'units-lost', count: 30, cause: 'boss', guarded: false }]);
    expect(ofType(events, 'boss-defeated')).toEqual([{ type: 'boss-defeated', bossId: 'boss-20', kind: 'mid', byContact: true }]);

    const weak = started('goth-student', boss);
    weak.units = 10;
    weak.fireCooldownMs = Infinity;
    expect(ofType(runFor(weak, 2000), 'finished')).toEqual([{ type: 'finished', outcome: 'defeat' }]);
    expect(weak.units).toBe(0);

    const tough = course({ bosses: [{ z: 25, kind: 'mid', hp: 10_000, rosterSlot: 0 }] });
    const dealt = (characterId: CharacterId) => {
      const state = started(characterId, tough);
      runFor(state, 1000); // projectiles need ~0.55s to reach z=25; the squad settles only at z=23
      return 10_000 - state.bosses[0].hp;
    };
    expect(dealt('cogane-rang') / dealt('goth-student')).toBeCloseTo(1.1, 5);
  });

  it('wins exactly once when the final boss falls and then stops advancing', () => {
    const state = started('goth-student', course({ bosses: [{ z: 10, kind: 'final', hp: 1, rosterSlot: 2 }] }));
    const events = runFor(state, 2000);
    expect(ofType(events, 'finished')).toEqual([{ type: 'finished', outcome: 'victory' }]);
    expect(state.phase).toBe('victory');
    expect(advanceSquad(state, STEP, idle)).toEqual([]);
    expect(createSquadResult(state, FIXED_DATE)).toMatchObject({ outcome: 'victory', bossesDefeated: 1 });
  });

  it('reports section changes at 600m and 1,200m', () => {
    const state = started('goth-student', course({}));
    const sections = ofType(runFor(state, 125_000), 'section-changed').map(({ section }) => section);
    expect(sections).toEqual([2, 3]);
  });

  it('caps the squad at 999 units', () => {
    const state = started('goth-student', course({ gates: [{ z: 5, left: mul(2), right: mul(3) }] }));
    state.units = 600;
    state.x = -2;
    runFor(state, 600);
    expect(state.units).toBe(999);
  });

  it('exposes the nearest visible boss on the HUD snapshot', () => {
    const state = started('goth-student', course({ bosses: [{ z: 80, kind: 'final', hp: 2500, rosterSlot: 2 }] }));
    expect(getSquadHudSnapshot(state).boss).toEqual({ kind: 'final', hp: 2500, maxHp: 2500 });
  });

  it('produces identical results for identical input', { timeout: 60_000 }, () => {
    const first = createSquadResult(playFullCourse('player-default', greedyBot), FIXED_DATE);
    const second = createSquadResult(playFullCourse('player-default', greedyBot), FIXED_DATE);
    expect(second).toEqual(first);
  });
});

describe('squad balance', () => {
  it('lets a greedy player clear the course in about three minutes', { timeout: 60_000 }, () => {
    const state = playFullCourse('goth-student', greedyBot);
    expect(state.phase).toBe('victory');
    expect(state.units).toBeGreaterThan(0);
    expect(state.elapsedMs).toBeGreaterThanOrEqual(175_000);
    expect(state.elapsedMs).toBeLessThanOrEqual(185_000);
  });

  it('defeats a player who always picks the worse gate', { timeout: 60_000 }, () => {
    expect(playFullCourse('goth-student', worstBot).phase).toBe('defeat');
  });

  it.each(CHARACTERS.map(({ id }) => id))('lets a greedy %s clear the course', { timeout: 60_000 }, (characterId) => {
    expect(playFullCourse(characterId, greedyBot).phase).toBe('victory');
  });
});
