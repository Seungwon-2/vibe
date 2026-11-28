import type {
  SquadBossSpec, SquadCourse, SquadCrateSpec, SquadGateSide, SquadGateSpec, SquadSectionDefinition, SquadSectionIndex,
  SquadWaveSpec,
} from './squadTypes';

export const SQUAD_SECTIONS: readonly SquadSectionDefinition[] = Object.freeze([
  Object.freeze({ index: 1, biomeId: 'dawn-city', startZ: 0, label: '새벽 도심' }),
  Object.freeze({ index: 2, biomeId: 'moonlit-forest', startZ: 600, label: '달빛 숲길' }),
  Object.freeze({ index: 3, biomeId: 'cloud-skyway', startZ: 1200, label: '구름 위 하늘길' }),
]);

export function getSectionForZ(z: number): SquadSectionIndex {
  if (z >= 1200) return 3;
  if (z >= 600) return 2;
  return 1;
}

export function getSquadSection(index: SquadSectionIndex): SquadSectionDefinition {
  return SQUAD_SECTIONS[index - 1];
}

const add = (value: number): SquadGateSide => Object.freeze({ kind: 'add', value });
const mul = (factor: 2 | 3): SquadGateSide => Object.freeze({ kind: 'multiply', factor });

const GATES: SquadGateSpec[] = [
  { z: 60, left: add(5), right: mul(2) },
  { z: 180, left: add(-8), right: add(6) },
  { z: 300, left: mul(2), right: add(-12) },
  { z: 420, left: add(10), right: add(-16) },
  { z: 520, left: add(-20), right: mul(2) },
  { z: 660, left: add(12), right: add(-10) },
  { z: 780, left: add(30), right: add(-25) },
  { z: 900, left: add(-30), right: add(20) },
  { z: 1020, left: add(25), right: add(-35) },
  { z: 1120, left: add(40), right: add(-40) },
  { z: 1260, left: add(-45), right: add(30) },
  { z: 1380, left: add(80), right: add(-50) },
  { z: 1500, left: add(-50), right: add(35) },
  { z: 1620, left: add(60), right: add(-60) },
  { z: 1720, left: add(50), right: add(-70) },
];

const WAVES: SquadWaveSpec[] = [
  { z: 120, x: 0, count: 6, hp: 3 },
  { z: 240, x: -2, count: 10, hp: 3 },
  { z: 360, x: 2, count: 14, hp: 3 },
  { z: 470, x: 0, count: 18, hp: 3 },
  { z: 720, x: 0, count: 16, hp: 6 },
  { z: 840, x: 2, count: 22, hp: 6 },
  { z: 960, x: -2, count: 28, hp: 6 },
  { z: 1070, x: 0, count: 34, hp: 6 },
  { z: 1320, x: -2, count: 40, hp: 20 },
  { z: 1440, x: 2, count: 60, hp: 20 },
  { z: 1560, x: 0, count: 80, hp: 20 },
  { z: 1670, x: 0, count: 100, hp: 20 },
];

const CRATES: SquadCrateSpec[] = [
  { z: 150, x: -2.5, hp: 25, reward: 'damage' },
  { z: 330, x: 2.5, hp: 40, reward: 'fireRate' },
  { z: 750, x: -2.5, hp: 80, reward: 'multishot' },
  { z: 930, x: 2.5, hp: 110, reward: 'damage' },
  { z: 1350, x: 2.5, hp: 160, reward: 'fireRate' },
  { z: 1530, x: -2.5, hp: 200, reward: 'multishot' },
];

const BOSSES: SquadBossSpec[] = [
  { z: 600, kind: 'mid', hp: 250, characterIndex: 0 },
  { z: 1200, kind: 'mid', hp: 2000, characterIndex: 1 },
  { z: 1800, kind: 'final', hp: 8000, characterIndex: 2 },
];

// Three one-minute sections at 10 m/s: mid-bosses at 600m and 1,200m, the final boss at 1,800m.
export const SQUAD_COURSE: SquadCourse = Object.freeze({
  gates: Object.freeze(GATES.map((gate) => Object.freeze(gate))),
  waves: Object.freeze(WAVES.map((wave) => Object.freeze(wave))),
  crates: Object.freeze(CRATES.map((crate) => Object.freeze(crate))),
  bosses: Object.freeze(BOSSES.map((boss) => Object.freeze(boss))),
});
