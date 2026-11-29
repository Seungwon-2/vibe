import { SQUAD_COURSE, SQUAD_SECTIONS } from './squadCourse';
import type { SquadCourse, SquadSectionDefinition, SquadSectionIndex } from './squadTypes';

export const SQUAD_STAGE_COUNT = 10;

// Balance changes adjust these values (plus hero and skill numbers), never the gate values or simulation rules.
export const SQUAD_STAGE_TUNING = Object.freeze({
  difficultyStep: 0.25,
  shortBaseLengthM: 600,
  shortLengthStepM: 30,
  shortBossBaseHp: 6400, // 250 in the plan; soldiers alone burn ~9k HP at a boss, so the boss is the stage's real gate
  finalStageMultiplier: 1.5, // stage 10 waves, crates and mid-bosses
  finalBossHp: 70_000, // stage 10 final boss, set apart: 999 soldiers out-damage any multiplier the waves could bear (76k before the 2026-11-29 skill/Hiyori retune)
});

export type SquadStageDefinition = Readonly<{
  stageNumber: number; title: string; lengthM: number; difficulty: number;
  sections: readonly SquadSectionDefinition[]; course: SquadCourse;
}>;

/** Stages 1-9 stretch and scale the first section of the full course. */
const TEMPLATE_END_Z = 600;

function freezeCourse(course: SquadCourse): SquadCourse {
  return Object.freeze({
    gates: Object.freeze(course.gates.map((gate) => Object.freeze(gate))),
    waves: Object.freeze(course.waves.map((wave) => Object.freeze(wave))),
    crates: Object.freeze(course.crates.map((crate) => Object.freeze(crate))),
    bosses: Object.freeze(course.bosses.map((boss) => Object.freeze(boss))),
  });
}

function buildShortStage(stageNumber: number): SquadStageDefinition {
  const tuning = SQUAD_STAGE_TUNING;
  const difficulty = 1 + tuning.difficultyStep * (stageNumber - 1);
  const lengthM = tuning.shortBaseLengthM + tuning.shortLengthStepM * (stageNumber - 1);
  const stretch = lengthM / TEMPLATE_END_Z;
  const theme = SQUAD_SECTIONS[Math.floor((stageNumber - 1) / 3)]; // 1-3 city, 4-6 forest, 7-9 sky
  const inTemplate = ({ z }: { z: number }) => z < TEMPLATE_END_Z;
  const course = freezeCourse({
    gates: SQUAD_COURSE.gates.filter(inTemplate).map(({ z, left, right }) => ({ z: Math.round(z * stretch), left, right })),
    waves: SQUAD_COURSE.waves.filter(inTemplate).map(({ z, x, count, hp }) => ({
      z: Math.round(z * stretch), x, count: Math.round(count * difficulty), hp: Math.max(1, Math.round(hp * difficulty)),
    })),
    crates: SQUAD_COURSE.crates.filter(inTemplate).map(({ z, x, hp, reward }) => ({
      z: Math.round(z * stretch), x, hp: Math.round(hp * difficulty), reward,
    })),
    bosses: [{ z: lengthM, kind: 'final', hp: Math.round(tuning.shortBossBaseHp * difficulty), characterIndex: stageNumber - 1 }],
  });
  return Object.freeze({
    stageNumber, title: `스테이지 ${stageNumber}`, lengthM, difficulty, course,
    sections: Object.freeze([Object.freeze({ index: 1, biomeId: theme.biomeId, startZ: 0, label: theme.label })]),
  });
}

function buildFinalStage(): SquadStageDefinition {
  const multiplier = SQUAD_STAGE_TUNING.finalStageMultiplier;
  const course = freezeCourse({
    gates: SQUAD_COURSE.gates,
    waves: SQUAD_COURSE.waves.map((wave) => ({ ...wave, count: Math.round(wave.count * multiplier), hp: Math.round(wave.hp * multiplier) })),
    crates: SQUAD_COURSE.crates.map((crate) => ({ ...crate, hp: Math.round(crate.hp * multiplier) })),
    bosses: SQUAD_COURSE.bosses.map((boss, order) => ({
      ...boss, hp: boss.kind === 'final' ? SQUAD_STAGE_TUNING.finalBossHp : Math.round(boss.hp * multiplier), characterIndex: 9 + order,
    })),
  });
  return Object.freeze({
    stageNumber: SQUAD_STAGE_COUNT, title: `스테이지 ${SQUAD_STAGE_COUNT}`, lengthM: 1800, difficulty: multiplier,
    sections: SQUAD_SECTIONS, course,
  });
}

const stageCache = new Map<number, SquadStageDefinition>();

export function getSquadStage(stageNumber: number): SquadStageDefinition {
  if (!Number.isInteger(stageNumber) || stageNumber < 1 || stageNumber > SQUAD_STAGE_COUNT) {
    throw new RangeError(`Unknown squad stage: ${stageNumber}`);
  }
  let stage = stageCache.get(stageNumber);
  if (!stage) {
    stage = stageNumber === SQUAD_STAGE_COUNT ? buildFinalStage() : buildShortStage(stageNumber);
    stageCache.set(stageNumber, stage);
  }
  return stage;
}

/** The last section whose start the squad has reached. */
export function getSectionIndexForZ(sections: readonly SquadSectionDefinition[], z: number): SquadSectionIndex {
  let index: SquadSectionIndex = sections[0].index;
  for (const section of sections) if (section.startZ <= z) index = section.index;
  return index;
}
