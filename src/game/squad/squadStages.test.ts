import { describe, expect, it } from 'vitest';
import { SQUAD_COURSE, SQUAD_SECTIONS } from './squadCourse';
import { SQUAD_STAGE_COUNT, SQUAD_STAGE_TUNING, getSectionIndexForZ, getSquadStage } from './squadStages';

const SHORT_STAGES = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const difficulty = (stageNumber: number) => 1 + SQUAD_STAGE_TUNING.difficultyStep * (stageNumber - 1);

describe('squad stages', () => {
  it('defines stages 1-10 and rejects anything else', () => {
    expect(SQUAD_STAGE_COUNT).toBe(10);
    for (let stageNumber = 1; stageNumber <= 10; stageNumber += 1) {
      expect(getSquadStage(stageNumber)).toMatchObject({ stageNumber, title: `스테이지 ${stageNumber}` });
    }
    for (const invalid of [0, 11, 1.5, Number.NaN]) expect(() => getSquadStage(invalid)).toThrow(RangeError);
  });

  it.each(SHORT_STAGES)('builds stage %i from the first section with one final boss', (stageNumber) => {
    const stage = getSquadStage(stageNumber);
    const d = difficulty(stageNumber);
    expect(stage.lengthM).toBe(600 + 30 * (stageNumber - 1));
    expect(stage.difficulty).toBe(d);
    expect(stage.course.bosses).toEqual([{
      z: stage.lengthM, kind: 'final', hp: Math.round(SQUAD_STAGE_TUNING.shortBossBaseHp * d), characterIndex: stageNumber - 1,
    }]);
    expect(stage.course.gates).toHaveLength(5);
    expect(stage.course.waves).toHaveLength(4);
    expect(stage.course.crates).toHaveLength(2);
    for (const list of [stage.course.gates, stage.course.waves, stage.course.crates]) {
      const zs = list.map(({ z }) => z);
      expect(zs).toEqual([...zs].sort((left, right) => left - right));
      expect(Math.max(...zs)).toBeLessThan(stage.lengthM);
    }
    const waveTotal = stage.course.waves.reduce((sum, { count }) => sum + count, 0);
    expect(Math.abs(waveTotal - 48 * d)).toBeLessThanOrEqual(2);
    expect(stage.course.gates.map(({ left, right }) => [left, right]))
      .toEqual(SQUAD_COURSE.gates.slice(0, 5).map(({ left, right }) => [left, right]));
  });

  it('themes stages 1-3 as the city, 4-6 as the forest and 7-9 as the sky road', () => {
    const themes = SHORT_STAGES.map((stageNumber) => getSquadStage(stageNumber).sections.map(({ biomeId }) => biomeId));
    expect(themes).toEqual([
      ['dawn-city'], ['dawn-city'], ['dawn-city'],
      ['moonlit-forest'], ['moonlit-forest'], ['moonlit-forest'],
      ['cloud-skyway'], ['cloud-skyway'], ['cloud-skyway'],
    ]);
  });

  it('scales the full three-section course for stage 10 and gives it its own final boss', () => {
    const stage = getSquadStage(10);
    const m = SQUAD_STAGE_TUNING.finalStageMultiplier;
    expect(stage).toMatchObject({ lengthM: 1800, difficulty: m, sections: SQUAD_SECTIONS });
    expect(stage.course.bosses.map(({ kind, hp, characterIndex }) => [kind, hp, characterIndex])).toEqual([
      ['mid', Math.round(SQUAD_COURSE.bosses[0].hp * m), 9],
      ['mid', Math.round(SQUAD_COURSE.bosses[1].hp * m), 10],
      ['final', SQUAD_STAGE_TUNING.finalBossHp, 11],
    ]);
    expect(stage.course.waves.map(({ count }) => count)).toEqual(SQUAD_COURSE.waves.map(({ count }) => Math.round(count * m)));
    expect(stage.course.gates).toEqual(SQUAD_COURSE.gates);
  });

  it('returns the same frozen object for the same stage', () => {
    expect(getSquadStage(3)).toBe(getSquadStage(3));
    expect(Object.isFrozen(getSquadStage(3).course.waves[0])).toBe(true);
  });

  it('finds the last section the squad has reached', () => {
    const { sections } = getSquadStage(10);
    expect([0, 599.9, 600, 1199.9, 1200, 1800].map((z) => getSectionIndexForZ(sections, z))).toEqual([1, 1, 2, 2, 3, 3]);
    expect(getSectionIndexForZ(getSquadStage(4).sections, 5000)).toBe(1);
  });
});
