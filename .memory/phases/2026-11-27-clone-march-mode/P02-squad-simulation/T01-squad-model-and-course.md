# Task: T01 Squad Model and Course

## Status: done

## Goal
분신 대행진 시뮬레이션의 기반을 만든다. 상태·이벤트 타입, 튜닝 상수, 캐릭터별 패시브, 부대 대형 계산, 3구간 코스 데이터가 대상이다. 모두 순수 TypeScript이고 vitest로 검증된다. T02 시뮬레이션 엔진과 P03 렌더러가 같은 정의를 공유해야 숫자와 규칙이 어긋나지 않는다.

## Decision Summary
- 좌표: `x` = 도로 좌우(m, 중앙 0, 도로 반폭 5), `z` = 진행 거리(m). 전진 속도 10 m/s로 1,800m = 180초(D09, D10).
- 난수 없음(결정적). Mary 패시브도 "5번째 접촉마다 무효"로 결정적으로 정의한다(D14).
- 새 모드는 `RunnerMode`와 섞지 않는다. 모든 파일은 `src/game/squad/` 아래에 둔다.

## Implementation

### I01. 타입 정의

- Related Files:
  - `src/game/squad/squadTypes.ts` :: 아래 모든 타입; new
  - `src/game/characters/characterTypes.ts` :: `CharacterId`; read-only
  - `src/game/runner/runnerTypes.ts` :: `RunnerBiomeId`(`'dawn-city' | 'moonlit-forest' | 'crystal-mine' | 'cloud-skyway' | 'starlight-rainbow'`); read-only

#### Details
- **Signatures & Types** (그대로 작성):
  ```typescript
  import type { CharacterId } from '../characters/characterTypes';
  import type { RunnerBiomeId } from '../runner/runnerTypes';

  export type SquadPhase = 'ready' | 'running' | 'paused' | 'victory' | 'defeat';
  export type SquadSectionIndex = 1 | 2 | 3;
  export type SquadUpgradeKind = 'fireRate' | 'damage' | 'multishot';
  export type SquadUpgradeLevels = Record<SquadUpgradeKind, number>;
  export type SquadSide = 'left' | 'right';

  export type SquadGateSide =
    | { kind: 'add'; value: number }          // value may be negative; shooting raises it
    | { kind: 'multiply'; factor: 2 | 3 };    // never changes

  export type SquadGateSpec = Readonly<{ z: number; left: SquadGateSide; right: SquadGateSide }>;
  export type SquadWaveSpec = Readonly<{ z: number; x: number; count: number; hp: number }>;
  export type SquadCrateSpec = Readonly<{ z: number; x: number; hp: number; reward: SquadUpgradeKind }>;
  export type SquadBossSpec = Readonly<{ z: number; kind: 'mid' | 'final'; hp: number; rosterSlot: 0 | 1 | 2 }>;
  export type SquadCourse = Readonly<{
    gates: readonly SquadGateSpec[];
    waves: readonly SquadWaveSpec[];
    crates: readonly SquadCrateSpec[];
    bosses: readonly SquadBossSpec[];
  }>;
  export type SquadSectionDefinition = Readonly<{
    index: SquadSectionIndex; biomeId: RunnerBiomeId; startZ: number; label: string;
  }>;

  export type SquadGatePair = {
    id: string; z: number; left: SquadGateSide; right: SquadGateSide;
    lastHitVolley: Record<SquadSide, number>;   // -1 = never hit
    passed: boolean; chosenSide: SquadSide | null;
  };
  export type SquadEnemy = { id: string; x: number; z: number; hp: number; maxHp: number; characterId: CharacterId; alive: boolean };
  export type SquadCrate = { id: string; x: number; z: number; hp: number; maxHp: number; reward: SquadUpgradeKind; broken: boolean; passed: boolean };
  export type SquadBoss = { id: string; kind: 'mid' | 'final'; z: number; hp: number; maxHp: number; characterId: CharacterId; defeated: boolean; settled: boolean };
  export type SquadProjectile = { id: number; volleyId: number; x: number; z: number; vx: number; damage: number; travelledM: number; alive: boolean };
  export type SquadPendingWave = SquadWaveSpec & { id: string; waveIndex: number };

  export type SquadState = {
    characterId: CharacterId;
    enemyRoster: readonly CharacterId[];   // the four other characters, CHARACTERS order
    phase: SquadPhase;
    z: number; x: number;
    units: number;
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
    pendingWaves: SquadPendingWave[];      // sorted by z, removed when spawned
  };

  export type SquadInput = Readonly<{ axis: -1 | 0 | 1; targetX: number | null }>;

  export type SquadEvent =
    | { type: 'volley'; count: number }
    | { type: 'gate-hit'; gateId: string; side: SquadSide; value: number }
    | { type: 'gate-passed'; gateId: string; side: SquadSide; unitsBefore: number; unitsAfter: number }
    | { type: 'enemy-defeated'; enemyId: string }
    | { type: 'units-lost'; count: number; cause: 'enemy' | 'gate' | 'boss'; guarded: boolean }
    | { type: 'crate-broken'; crateId: string; reward: SquadUpgradeKind; level: number; bonusUnits: number }
    | { type: 'boss-defeated'; bossId: string; kind: 'mid' | 'final'; byContact: boolean }
    | { type: 'section-changed'; section: SquadSectionIndex }
    | { type: 'finished'; outcome: 'victory' | 'defeat' };

  export type SquadHudSnapshot = Readonly<{
    phase: SquadPhase; units: number; elapsedMs: number; section: SquadSectionIndex;
    upgrades: Readonly<SquadUpgradeLevels>;
    boss: Readonly<{ kind: 'mid' | 'final'; hp: number; maxHp: number }> | null;
  }>;

  export type SquadResult = Readonly<{
    characterId: CharacterId; outcome: 'victory' | 'defeat';
    remainingUnits: number; elapsedMs: number; sectionReached: SquadSectionIndex;
    bossesDefeated: number; enemiesDefeated: number; finishedAtIso: string;
  }>;
  ```

### I02. 튜닝 상수

- Related Files:
  - `src/game/squad/squadConfig.ts` :: `SQUAD_CONFIG`; new

#### Details
- ```typescript
  export const SQUAD_CONFIG = Object.freeze({
    forwardSpeedMps: 10,
    roadHalfWidthM: 5,
    squadXLimitM: 4,
    keyboardLateralSpeedMps: 8,
    pointerLateralSpeedMps: 12,
    startUnits: 5,
    unitCap: 999,
    drawnUnitCap: 80,
    formationSpacingM: 0.28, // P03-T04에서 0.35→0.28 (화면 밖으로 잘림)
    formationBaseRadiusM: 0.45,
    leaderLeadM: 0.5,
    contactDistanceM: 0.8,
    contactLateralPaddingM: 0.3,
    enemyPassBehindM: 2,
    enemySpeedMps: 2,
    enemySteerDistanceM: 25,
    enemySteerSpeedMps: 2.5,
    enemyHalfWidthM: 0.35,
    enemyColumns: 6,
    enemyColumnSpacingM: 0.9,
    enemyRowSpacingM: 1.2,
    waveSpawnAheadM: 90,
    projectileSpeedMps: 45,
    projectileRangeM: 30,
    projectileSpawnAheadM: 0.5,
    projectileMaxSpreadRadiusM: 1.5,
    baseFireIntervalMs: 250,
    baseProjectilesPerVolley: 3,
    projectilesPerMultishotLevel: 2,
    unitDamage: 1,
    fireRateBonusPerLevel: 0.25,
    damageBonusPerLevel: 0.3,
    multishotDamageBonusPerLevel: 0.15,
    multishotSpreadRadPerLevel: 0.06,
    maxUpgradeLevel: 4,
    maxedUpgradeUnitBonus: 5,
    gateIncrementPerHit: 1,
    crateHalfWidthM: 1.2,
    bossStopDistanceM: 2,
    maxStepMs: 1000 / 60,
    maxFrameDeltaMs: 250,
    hudBossVisibleAheadM: 90,
  });
  ```
- 숫자는 T02 밸런스 테스트에서만 조정할 수 있다(규칙 로직이 아니라 이 상수와 코스 데이터만 조정).

### I03. 캐릭터 패시브

- Related Files:
  - `src/game/squad/squadPassives.ts` :: `SquadPassiveDefinition`, `SQUAD_PASSIVES`, `getSquadPassive`; new
  - `src/app/components/CharacterAbilityIcon.tsx` :: icon prop type `Exclude<CharacterPassiveDefinition['icon'], null>`; read-only
  - `src/game/characters/characterAbilities.ts` :: `CharacterPassiveDefinition`; read-only(type import)

#### Details
- ```typescript
  import type { CharacterPassiveDefinition } from '../characters/characterAbilities';
  import type { CharacterId } from '../characters/characterTypes';

  export type SquadPassiveId = 'rin-reinforcements' | 'toa-crate-breaker' | 'rang-boss-hunter' | 'hiyori-gate-bloom' | 'mary-steadfast';
  export type SquadPassiveDefinition = Readonly<{
    id: SquadPassiveId; name: string; effectLabel: string;
    icon: Exclude<CharacterPassiveDefinition['icon'], null>;
    startUnitBonus: number; crateDamageMultiplier: number; bossDamageMultiplier: number;
    gateIncrementBonus: number; contactGuardEvery: number;   // 0 = no guard
  }>;
  export const SQUAD_PASSIVES: Readonly<Record<CharacterId, SquadPassiveDefinition>>;
  export function getSquadPassive(characterId: CharacterId): SquadPassiveDefinition;
  ```
- 값(명시하지 않은 필드는 `startUnitBonus 0`, 두 multiplier `1`, `gateIncrementBonus 0`, `contactGuardEvery 0`):
  | characterId | id | name | effectLabel | icon | 고유 값 |
  | --- | --- | --- | --- | --- | --- |
  | `player-default` | `rin-reinforcements` | 구름 지원군 | 시작 부대원 +2명 | `rin-cloud-tailwind` | `startUnitBonus: 2` |
  | `goth-student` | `toa-crate-breaker` | 고스트 해체반 | 보급 상자 공격력 +20% | `toa-ghost-glide` | `crateDamageMultiplier: 1.2` |
  | `cogane-rang` | `rang-boss-hunter` | 호랑이 사냥꾼 | 보스 공격력 +10% | `rang-tiger-spring` | `bossDamageMultiplier: 1.1` |
  | `hanayo-hiyori` | `hiyori-gate-bloom` | 벚꽃 개화 | 게이트를 맞히면 숫자 +2 (기본 +1) | `hiyori-blossom-ward` | `gateIncrementBonus: 1` |
  | `tokino-mary` | `mary-steadfast` | 곰인형 방패 | 적과 부딪힐 때 5번 중 1번은 부대원이 줄지 않음 | `mary-music-magnet` | `contactGuardEvery: 5` |
- 객체는 `Object.freeze`로 고정한다.

### I04. 부대 대형

- Related Files:
  - `src/game/squad/squadFormation.ts` :: `FormationOffset`, `GOLDEN_ANGLE_RAD`, `getFormationRadius`, `getFormationOffsets`; new

#### Details
- ```typescript
  export type FormationOffset = Readonly<{ dx: number; dz: number }>;
  export const GOLDEN_ANGLE_RAD = 2.399963229728653;
  export function getFormationRadius(units: number): number;
  export function getFormationOffsets(units: number): FormationOffset[];
  ```
- `drawn = Math.max(0, Math.min(Math.floor(units), SQUAD_CONFIG.drawnUnitCap))`
- `getFormationRadius(units) = SQUAD_CONFIG.formationSpacingM * Math.sqrt(Math.max(0, drawn - 1)) + SQUAD_CONFIG.formationBaseRadiusM`. 예: units 1 → 0.45, units 80 → 0.35×√79+0.45 ≈ 3.561.
- `getFormationOffsets(units)`는 길이 `drawn`인 배열을 반환한다. `drawn === 0`이면 `[]`.
  - index 0(리더): `{ dx: 0, dz: SQUAD_CONFIG.leaderLeadM }`
  - index i ≥ 1: `r = spacing * Math.sqrt(i)`, `a = i * GOLDEN_ANGLE_RAD`, `{ dx: r * Math.cos(a), dz: r * Math.sin(a) * 0.75 - 0.6 }`

### I05. 코스 데이터와 구간

- Related Files:
  - `src/game/squad/squadCourse.ts` :: `SQUAD_SECTIONS`, `SQUAD_COURSE`, `getSectionForZ`, `getSquadSection`; new

#### Details
- ```typescript
  export const SQUAD_SECTIONS: readonly SquadSectionDefinition[] = Object.freeze([
    { index: 1, biomeId: 'dawn-city', startZ: 0, label: '새벽 도심' },
    { index: 2, biomeId: 'moonlit-forest', startZ: 600, label: '달빛 숲길' },
    { index: 3, biomeId: 'cloud-skyway', startZ: 1200, label: '구름 위 하늘길' },
  ]);
  export function getSectionForZ(z: number): SquadSectionIndex;   // z >= 1200 → 3, z >= 600 → 2, else 1
  export function getSquadSection(index: SquadSectionIndex): SquadSectionDefinition;
  export const SQUAD_COURSE: SquadCourse;
  ```
- `SQUAD_COURSE` 데이터(이 값 그대로, 배열은 z 오름차순, `Object.freeze`):
  - gates (`add(n)` = `{ kind: 'add', value: n }`, `mul(f)` = `{ kind: 'multiply', factor: f }`):
    | z | left | right |
    | --- | --- | --- |
    | 60 | add(5) | mul(2) |
    | 180 | add(-8) | add(6) |
    | 300 | mul(2) | add(-12) |
    | 420 | add(10) | add(-16) |
    | 520 | add(-20) | mul(2) |
    | 660 | add(12) | add(-10) |
    | 780 | add(30) ← mul(2) (P02-T02 튜닝) | add(-25) |
    | 900 | add(-30) | add(20) |
    | 1020 | add(25) | add(-35) |
    | 1120 | add(40) ← mul(2) (P02-T02 튜닝) | add(-40) |
    | 1260 | add(-45) | add(30) |
    | 1380 | add(80) ← add(40) (P02-T02 튜닝) | add(-50) ← mul(2) (P02-T02 튜닝) |
    | 1500 | add(-50) | add(35) |
    | 1620 | add(60) ← mul(2) (P02-T02 튜닝) | add(-60) |
    | 1720 | add(50) | add(-70) |
  - waves `{ z, x, count, hp }`: (120, 0, 6, 3), (240, -2, 10, 3), (360, 2, 14, 3), (470, 0, 18, 3), (720, 0, 16, 6), (840, 2, 22, 6), (960, -2, 28, 6), (1070, 0, 34, 6), (1320, -2, 40, 20), (1440, 2, 60, 20), (1560, 0, 80, 20), (1670, 0, 100, 20) — P02-T02 튜닝 전에는 (30,10), (40,10), (50,10), (60,10)
  - crates `{ z, x, hp, reward }`: (150, -2.5, 25, 'damage'), (330, 2.5, 40, 'fireRate'), (750, -2.5, 80, 'multishot'), (930, 2.5, 110, 'damage'), (1350, 2.5, 160, 'fireRate'), (1530, -2.5, 200, 'multishot')
  - bosses `{ z, kind, hp, rosterSlot }`: (600, 'mid', 250, 0), (1200, 'mid', 2000, 1), (1800, 'final', 8000, 2) — P02-T02 튜닝 전에는 900, 2500
- 이 데이터는 T02의 밸런스 테스트 결과에 따라 값만 조정될 수 있다.

### I06. 단위 테스트

- Related Files:
  - `src/game/squad/squadFormation.test.ts` :: formation 테스트; new
  - `src/game/squad/squadCourse.test.ts` :: course·section 테스트; new
  - `src/game/squad/squadPassives.test.ts` :: passive 테스트; new

#### Details
- formation: `getFormationOffsets(0)` → `[]`; `(1)` → `[{dx:0,dz:0.5}]`; `(500)` 길이 80; 80개 offset이 모두 서로 다르다; `getFormationRadius(1) === 0.45`; `getFormationRadius(80)` ≈ 3.561(소수 3자리); `getFormationRadius(500) === getFormationRadius(80)`; 모든 offset의 `|dx| ≤ getFormationRadius(80)`.
- course: 모든 배열이 z 오름차순; 게이트 15개, 웨이브 12개, 상자 6개, 보스 3개; 보스 z = [600, 1200, 1800], 마지막만 `final`; 모든 z가 0 초과 1800 이하; 모든 `|x| ≤ SQUAD_CONFIG.roadHalfWidthM`; `multiply` factor는 2 또는 3; 같은 z에 게이트·상자·보스가 겹치지 않는다; `getSectionForZ(0)===1`, `(599.9)===1`, `(600)===2`, `(1199.9)===2`, `(1200)===3`, `(1800)===3`.
- passives: 다섯 캐릭터 모두 정의가 있고 `name`·`effectLabel`이 비어 있지 않다; Rin `startUnitBonus 2`, Toa `crateDamageMultiplier 1.2`, Rang `bossDamageMultiplier 1.1`, Hiyori `gateIncrementBonus 1`, Mary `contactGuardEvery 5`; 나머지 필드는 기본값이다.

## Acceptance Criteria
- [x] `src/game/squad/`에 `squadTypes.ts`, `squadConfig.ts`, `squadPassives.ts`, `squadFormation.ts`, `squadCourse.ts`와 테스트 3개가 있다.
- [x] 새 테스트가 모두 통과하고 기존 366개 테스트도 통과한다.
- [x] `src/game/runner/**`와 `src/game/characters/**`는 수정하지 않았다(타입 import만).

## Validation
- `npx vitest run src/game/squad` — 새 테스트 전부 통과
- `npm run typecheck` — 오류 0
- `npm run lint` — 오류 0
- `npm test` — 전체 통과

## Commit Message
```text
feat(squad): add clone march model, passives, formation and course

Plan: 2026-11-27-clone-march-mode
Phase: P02-squad-simulation
Task: T01-squad-model-and-course

- Define squad state, event, HUD and result types
- Add tuning constants, per-character squad passives and golden-angle formation
- Add the three-section 1,800m course with gates, waves, crates and bosses
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: see this task's commit in Git history
- 2026-11-27 실행 기록:
  - 코스 데이터는 `as` 캐스트 없이 `SquadGateSpec[]`·`SquadWaveSpec[]`·`SquadCrateSpec[]`·`SquadBossSpec[]`로 타입을 붙인 상수를 만든 뒤 `Object.freeze`했다. 보상 종류 오타 등을 typecheck가 잡는다.
  - 패시브는 공통 기본값 `NO_BONUS`를 펼친 뒤 캐릭터별 값만 덮어쓴다(청사진의 "명시하지 않은 필드는 기본값" 규칙).
  - 검증: `npx vitest run src/game/squad` 3 files 16 tests passed, `npm test` 64 files 382 tests passed(기존 366 + 16), `typecheck`·`lint` 0 오류. `src/game/runner`·`src/game/characters` diff 없음.
