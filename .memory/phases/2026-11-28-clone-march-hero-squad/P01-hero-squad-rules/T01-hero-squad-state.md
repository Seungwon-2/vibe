# Task: T01 Hero Squad State

## Status: done

## Goal
시뮬레이션의 기준을 "캐릭터 1명"에서 "영웅 3명 + 병사"로 바꾼다.
- `createSquadState`는 `SquadRunSetup`(영웅 3명과 각 레벨, 스테이지 번호)을 받는다.
- 영웅은 각자 소품 탄환을 쏜다. 출전한 3명의 패시브를 합성한다.
- 웨이브 적은 출전하지 않은 2명의 그림자다. 보스 캐릭터는 코스 데이터의 지정값으로 정한다.

이후 스킬(T02)·스테이지(T03)·화면(P02)이 모두 이 상태 구조 위에 올라간다. 화면 흐름(P02-T03)이 생기기 전까지 앱이 그대로 동작하도록 호출부는 임시 브리지로 유지한다.

## Decision Summary
- D02(영웅 3명 + 병사, 영웅은 쓰러지지 않음, `units` = 병사 수), D07(패시브 3명 합성), D10-1(영웅 탄 레벨당 +10%, 병사 일제사격 유지), D10-8(웨이브 = 출전 안 한 2명, 보스 = 지정 캐릭터).
- 영웅 탄은 게이트를 맞히지 않는다. 기존 게이트 상승 밸런스(병사 일제사격 1회당 +1)를 보존하기 위해서다.

## Implementation

### I01. 타입 변경

- Related Files:
  - `src/game/squad/squadTypes.ts` :: `SquadHeroLoadout`, `SquadRunSetup`, `SquadHeroSlot`, `SquadHeroState`, `SquadState`, `SquadProjectile`, `SquadBossSpec`, `SquadResult`; modify

#### Details
- **Signatures & Types** (추가·변경분만):
  ```typescript
  export type SquadHeroSlot = 0 | 1 | 2;
  export type SquadHeroLoadout = Readonly<{ characterId: CharacterId; level: number }>; // level: integer 1..10
  export type SquadRunSetup = Readonly<{
    heroes: readonly [SquadHeroLoadout, SquadHeroLoadout, SquadHeroLoadout];
    stageNumber: number; // integer 1..10
  }>;
  export type SquadHeroState = { characterId: CharacterId; level: number; fireCooldownMs: number };

  // SquadBossSpec: rosterSlot 대신 characterIndex (CHARACTERS 배열 인덱스, 5로 나눈 나머지 사용)
  export type SquadBossSpec = Readonly<{ z: number; kind: 'mid' | 'final'; hp: number; characterIndex: number }>;

  // SquadProjectile에 발사원 추가
  export type SquadProjectile = { id: number; volleyId: number; source: 'soldier' | SquadHeroSlot;
    x: number; z: number; vx: number; damage: number; travelledM: number; alive: boolean };

  // SquadState: characterId 제거, 아래 필드 추가 (나머지 기존 필드 유지)
  //   heroes: SquadHeroState[];            // 길이 3, setup 순서 = 슬롯 0·1·2
  //   stageNumber: number;
  //   passive: SquadCombinedPassive;        // squadPassives.ts에서 import
  //   enemyRoster: readonly CharacterId[];  // 출전하지 않은 2명
  //   units: number;                         // 의미 변경: 병사 수(영웅 제외)

  // SquadResult: characterId 제거, 아래로 대체
  //   heroes: readonly CharacterId[];  // 편성 순서 3명
  //   stageNumber: number;
  ```
- `SquadHudSnapshot`은 이 Task에서 바꾸지 않는다(T02·T03에서 확장).

### I02. 패시브 합성과 영웅 배치

- Related Files:
  - `src/game/squad/squadPassives.ts` :: `SquadCombinedPassive`, `combineSquadPassives`; modify(추가)
  - `src/game/squad/squadFormation.ts` :: `HERO_OFFSETS`; modify(추가)
  - `src/game/squad/squadConfig.ts` :: `SQUAD_CONFIG`에 영웅 사격 상수 추가; modify

#### Details
- ```typescript
  export type SquadCombinedPassive = Readonly<{
    startUnitBonus: number; crateDamageMultiplier: number; bossDamageMultiplier: number;
    gateIncrementBonus: number; contactGuardEvery: number;
  }>;
  export function combineSquadPassives(characterIds: readonly CharacterId[]): SquadCombinedPassive;
  ```
  - `startUnitBonus`·`gateIncrementBonus`: 합
  - 두 multiplier: 곱
  - `contactGuardEvery`: 0보다 큰 값 중 최솟값, 없으면 0
  - 예: [Rin, Hiyori, Mary] → `{ startUnitBonus: 2, crateDamageMultiplier: 1, bossDamageMultiplier: 1, gateIncrementBonus: 1, contactGuardEvery: 5 }`
- ```typescript
  // squadFormation.ts — 앞줄 영웅 위치(부대 중심 기준, z는 앞쪽 +)
  export const HERO_OFFSETS: readonly Readonly<{ dx: number; dz: number }>[] = Object.freeze([
    { dx: -0.9, dz: 1.1 }, { dx: 0, dz: 1.4 }, { dx: 0.9, dz: 1.1 },
  ]);
  ```
- `SQUAD_CONFIG` 추가 필드: `heroFireIntervalMs: 300`, `heroBaseDamage: 4`, `heroDamagePerLevel: 0.1`, `heroMaxLevel: 10`.

### I03. 시뮬레이션 변경

- Related Files:
  - `src/game/squad/squadSimulation.ts` :: `getEnemyRoster`, `createSquadState`, `stepSquad`(내부), `fireVolley`(내부), `moveProjectiles`(내부), `createSquadResult`; modify
  - `src/game/squad/squadCourse.ts` :: `BOSSES`의 `rosterSlot` → `characterIndex`(0, 1, 2 그대로); modify
  - `src/game/characters/characterCatalog.ts` :: `CHARACTERS`; read-only

#### Details
- **Signatures**:
  ```typescript
  export function getEnemyRoster(heroIds: readonly CharacterId[]): readonly CharacterId[]; // CHARACTERS 순서, 출전 안 한 캐릭터
  export function createSquadState(setup: SquadRunSetup, course: SquadCourse = SQUAD_COURSE): SquadState;
  export function createSquadResult(state: SquadState, finishedAt: Date): SquadResult;
  ```
- `createSquadState`
  1. 검증: `heroes` 길이 3, `characterId` 중복 없음, `level`은 1..`heroMaxLevel` 정수, `stageNumber`는 1..10 정수. 위반하면 `throw new Error('Invalid squad setup: <이유>')`.
  2. `passive = combineSquadPassives(ids)`, `units = startUnits + passive.startUnitBonus`.
  3. `heroes = setup.heroes.map(({ characterId, level }) => ({ characterId, level, fireCooldownMs: 0 }))`, `stageNumber = setup.stageNumber`, `enemyRoster = getEnemyRoster(ids)`.
  4. 보스: `characterId: CHARACTERS[boss.characterIndex % CHARACTERS.length].id`.
  5. 웨이브 적의 `characterId = enemyRoster[(wave.waveIndex + k) % enemyRoster.length]`(명단 길이는 2).
- 패시브 참조: 기존 `getSquadPassive(state.characterId)` 호출을 모두 `state.passive`로 바꾼다(상자·보스 배율, 게이트 증가, 접촉 막기).
- 병사 일제사격(`fireVolley`): 투사체에 `source: 'soldier'`. 나머지 규칙은 그대로다.
- **영웅 사격** (`stepSquad`의 병사 발사 직후, 슬롯 0·1·2 순서):
  - `hero.fireCooldownMs -= dtMs`
  - `state.firing`이 false면 `hero.fireCooldownMs = Math.max(0, hero.fireCooldownMs)`
  - true이고 `<= 0`이면 투사체 1발을 만든다.
    - 위치: `x: state.x + HERO_OFFSETS[slot].dx`, `z: state.z + HERO_OFFSETS[slot].dz + projectileSpawnAheadM`, `vx: 0`
    - 피해: `heroBaseDamage * (1 + heroDamagePerLevel * (level - 1)) * (1 + damageBonusPerLevel * upgrades.damage)`
    - `source: slot`, `volleyId: -1`
  - 다음 쿨다운: `hero.fireCooldownMs += heroFireIntervalMs / (1 + fireRateBonusPerLevel * upgrades.fireRate)`
  - 영웅 사격은 `volley` 이벤트를 내지 않는다.
- **투사체 충돌**: 게이트 후보는 `projectile.source === 'soldier'`일 때만 검사한다(영웅 탄은 게이트를 통과). 적·상자·보스 처리는 기존과 같다.
- `createSquadResult`: `heroes: state.heroes.map((hero) => hero.characterId)`, `stageNumber: state.stageNumber`. 나머지 필드는 기존 그대로다.

### I04. 호출부 임시 브리지 (P02-T03에서 제거)

- Related Files:
  - `src/game/squad/createSquadGameConfig.ts` :: `createSquadGameConfig(parent, setup, inputBridge, callbacks, paused)`; registry 키 `squadCharacterId` → `squadSetup`; modify
  - `src/game/squad/SquadScene.ts` :: `preload`, `create`; modify
  - `src/game/squad/SquadGame.tsx` :: `SquadGameProps.setup`; modify
  - `src/app/screens/SquadRunScreen.tsx` :: `SquadRunScreenProps.setup`; modify
  - `src/app/screens/SquadResultScreen.tsx` :: 캐릭터 미리보기를 `result.heroes[0]`로; modify
  - `src/services/SquadRecordStore.ts` :: `result.characterId` → `result.heroes[0]`; modify
  - `src/App.tsx` :: `startSquadRun`, squad-run 분기; modify

#### Details
- `SquadScene`
  - `this.setup = registry.get('squadSetup') as SquadRunSetup`
  - **이 Task에서는** 화면 표현용 `this.characterId = this.setup.heroes[0].characterId`(리더)로 뒷모습 프레임·애니메이션·탄환 스타일을 그대로 쓴다. 영웅 3명 표현은 P02-T01에서 한다.
  - 그림자 텍스처는 `CHARACTERS` 5명 전체를 preload한다(보스가 출전 영웅의 그림자일 수 있음).
  - `createSquadState(this.setup)`
- `SquadGame`
  - props `setup: SquadRunSetup`
  - **함정**: setup 객체의 정체성(identity)이 렌더마다 바뀌면 게임이 매번 다시 만들어진다. `const setupKey = JSON.stringify(setup)`를 effect deps로 쓰고, effect 안에서는 `setupRef.current`를 읽는다.
- `SquadRunScreen`: props `characterId` → `setup: SquadRunSetup`. 화면 이름표(aria-label)는 `getCharacter(setup.heroes[0].characterId).displayName`, 초기 HUD는 `createSquadState(setup)`.
- `App.tsx`
  - 파일 상단에 임시 상수 `SQUAD_BRIDGE_ORDER: readonly CharacterId[] = ['player-default', 'hanayo-hiyori', 'tokino-mary', 'goth-student', 'cogane-rang']`와 함수 `bridgeSquadSetup(characterId): SquadRunSetup`를 둔다.
    - 반환값: `heroes = [characterId, ...ORDER.filter(id => id !== characterId)].slice(0, 3)`을 레벨 1로, `stageNumber: 10`
    - 주석: `// TEMP(P01-T01): removed in P02-T03 when stage select and formation screens exist`
  - squad-run 분기에서 `useMemo`로 만든 setup을 전달한다(`[squadRunId, selectedCharacterId]` 의존).
- `SquadRecordStore`·`SquadResultScreen`: `result.characterId` 대신 `result.heroes[0]`를 쓴다(P02-T03에서 둘 다 대체·삭제).

### I05. 테스트 갱신과 추가

- Related Files:
  - `src/game/squad/squadSimulation.test.ts`; modify
  - `src/game/squad/squadPassives.test.ts`; modify(합성 테스트 추가)
  - `src/app/screens/SquadRunScreen.test.tsx`, `src/app/screens/SquadResultScreen.test.tsx`, `src/services/SquadRecordStore.test.ts`, `src/App.test.tsx`; modify(필드명만)

#### Details
- 헬퍼: `const setup = (ids: [CharacterId, CharacterId, CharacterId], level = 1, stageNumber = 10): SquadRunSetup => ({ heroes: ids.map((characterId) => ({ characterId, level })) as SquadRunSetup['heroes'], stageNumber })`
- 기존 케이스 기대값 조정(규칙 의미는 그대로):
  - 시작 병사: `[Rin, Hiyori, Mary]` → 7, `[Toa, Rang, Hiyori]` → 5
  - Hiyori 게이트 +2: `[Toa, Rang, Hiyori]`(포함) vs `[Toa, Rang, Mary]`(미포함)
  - Toa 상자 1.2배: `[Toa, Rang, Hiyori]` vs `[Rang, Hiyori, Mary]`(둘 다 병사 5명, 영웅 사격 동일 → 비율 정확히 1.2)
  - Rang 보스 1.1배: `[Rang, Toa, Hiyori]` vs `[Toa, Hiyori, Mary]`
  - Mary 5번째 막기: `[Mary, Toa, Rang]`
  - 정산·게이트 통과처럼 사격을 배제하는 케이스는 `state.fireCooldownMs = Infinity`에 더해 `state.heroes.forEach((h) => { h.fireCooldownMs = Infinity; })`도 설정한다.
- 새 케이스:
  1. `combineSquadPassives` 합성 규칙(합·곱·최솟값·빈 값 0)
  2. `createSquadState` 검증: 영웅 2명, 중복, 레벨 0·11, 스테이지 0·11 → 각각 throw
  3. `enemyRoster`는 길이 2이고 출전 영웅을 포함하지 않는다. 웨이브 적의 `characterId`는 그 2명 중 하나다.
  4. 영웅 사격: `fireCooldownMs = Infinity`(병사만 차단), hp 1000 상자 앞에서 1초 → 상자 피해 > 0, 투사체 `source`가 0·1·2
  5. 영웅 레벨 효과: 같은 조건에서 Lv10 영웅 피해 / Lv1 영웅 피해 = 1.9(±0.01)
  6. 영웅 탄은 게이트를 올리지 않는다: 병사 사격 차단 + `add(-8)` 게이트 앞 2초 → `gate-hit` 0개
  7. 보스 `characterIndex` 6 → `CHARACTERS[1].id`
- 밸런스 봇 테스트(기존 3종)는 `setup([Rin, Hiyori, Mary])` 등으로 바꿔 유지한다. 실패하면 `SQUAD_CONFIG.heroBaseDamage`·`heroFireIntervalMs`만 조정하고 Progress에 기록한다(스테이지별 밸런스는 T03).

## Acceptance Criteria
- [ ] `SquadState`·`SquadResult`에 `characterId`가 없고, 영웅 3명·스테이지 번호 기반으로 동작한다.
- [ ] 영웅 사격, 패시브 합성, 적 명단 2명, 보스 캐릭터 지정이 테스트로 검증된다.
- [ ] 앱 화면은 임시 브리지로 기존과 같은 흐름으로 동작한다(캐릭터 선택 → 3분 코스).
- [ ] 전체 테스트·typecheck·lint·build가 통과한다.

## Validation
- `npx vitest run src/game/squad` — 전부 통과
- `npm test` — 전체 통과
- `npm run typecheck && npm run lint && npm run build` — 성공

## Commit Message
```text
feat(squad): run the squad as three heroes with clone soldiers

Plan: 2026-11-28-clone-march-hero-squad
Phase: P01-hero-squad-rules
Task: T01-hero-squad-state

- Replace the single character with a three-hero SquadRunSetup and stage number
- Add per-hero shots that skip gates, combined passives and a two-character enemy roster
- Keep current screens working through a temporary setup bridge
```

## Progress
- [x] 구현 완료 (2026-11-28)
- [x] 검증 통과
  - `npx vitest run src/game/squad`: 7 files, 63 tests 통과. 밸런스 봇 3종(약 3분 클리어, 나쁜 선택 패배, 5명이 각각 선두인 브리지 편성 클리어)이 수치 조정 없이 통과했다. `heroBaseDamage 4`, `heroFireIntervalMs 300`은 그대로다.
  - `npm test`: 72 files, 457 tests 통과. `npm run typecheck`, `npm run lint`, `npm run build` 성공.
  - 브라우저: 패널이 숨겨져 rAF가 0프레임이었다. 그래서 같은 `createSquadGameConfig`로 setTimeout 루프를 쓰는 별도 Phaser 인스턴스를 만들어 실제 씬을 확인했다.
    - 편성 Toa Lv3·Rang·Hiyori: 카운트다운 3→0, running, z 59, 병사 5
    - 탄 발사원 0·1·2·soldier
    - `gate-hit` 12 = `volley` 12 (영웅 탄이 게이트를 올리지 않음)
    - 적 명단 Rin·Mary, 보스는 `CHARACTERS[0..2]`
  - 확인 후 dev 서버를 껐다.
- 청사진과 다르게 한 점:
  - App의 squad-run 분기는 `useMemo` 대신 렌더할 때 `bridgeSquadSetup(selectedCharacterId)`를 바로 만든다. 조건 분기 안에는 hook을 둘 수 없고, `SquadGame`이 `JSON.stringify(setup)`로 비교하므로 객체가 새로 만들어져도 게임을 다시 만들지 않는다.
  - `bridgeSquadSetup`과 테스트 헬퍼는 배열을 튜플로 캐스팅하지 않고 구조 분해로 3칸 튜플을 만든다. `ids.map(...) as SquadRunSetup['heroes']`는 TS2352(길이 불일치) 오류가 난다.
  - `SquadRecordStore`의 검증에 `heroes[0]`이 비어 있는 경우를 추가했다(`TypeError`).
  - App 테스트 mock은 `data-character` 대신 `data-heroes`·`data-stage`를 노출한다(P02-T03 흐름 테스트에서도 그대로 쓴다).
- commit: see this task's commit in Git history
