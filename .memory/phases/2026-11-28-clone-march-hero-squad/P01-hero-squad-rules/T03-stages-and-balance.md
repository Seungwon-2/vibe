# Task: T03 Stages and Balance

## Status: done

## Goal
스테이지 10개를 정의한다.
- 스테이지 1~9: 1구간 코스 틀에 스테이지 번호 기반 난이도 배율을 곱한 60~84초 코스, 끝에 최종 보스 1체
- 스테이지 10: 기존 3분 코스에 배율을 곱한 최종 스테이지
- 스테이지마다 구간·테마를 갖는다.

밸런스 봇으로 "레벨을 올려야 깰 수 있다"는 성장 곡선을 검증한다. 진행 저장소(T04)와 스테이지 선택 화면(P02-T03)이 이 정의를 쓴다.

## Decision Summary
- D04(스테이지 10개, 10 = 기존 코스), D10-3(1~9: 60~90초, 테마 1~3 도심·4~6 숲길·7~9 하늘길, 배율 1 + 0.25×(n−1)), D10-4(10은 Lv1로 어렵고 키워야 클리어), D10-8(보스 캐릭터는 스테이지 번호로 5명 순환).
- 튜닝은 `SQUAD_STAGE_TUNING`, `SQUAD_CONFIG`의 영웅 수치, 스킬 표 수치(쿨다운 15~25초 유지)만 조정한다. 게이트 값과 규칙 코드는 바꾸지 않는다.

## Implementation

### I01. 스테이지 정의

- Related Files:
  - `src/game/squad/squadStages.ts` :: `SQUAD_STAGE_COUNT`, `SQUAD_STAGE_TUNING`, `SquadStageDefinition`, `getSquadStage`, `getSectionIndexForZ`; new
  - `src/game/squad/squadCourse.ts` :: `SQUAD_COURSE`, `SQUAD_SECTIONS`; read-only(템플릿·스테이지 10 원본)

#### Details
- ```typescript
  export const SQUAD_STAGE_COUNT = 10;
  export const SQUAD_STAGE_TUNING = Object.freeze({
    difficultyStep: 0.25, shortBaseLengthM: 600, shortLengthStepM: 30, shortBossBaseHp: 250, finalStageMultiplier: 1.5,
  });
  export type SquadStageDefinition = Readonly<{
    stageNumber: number; title: string; lengthM: number; difficulty: number;
    sections: readonly SquadSectionDefinition[]; course: SquadCourse;
  }>;
  export function getSquadStage(stageNumber: number): SquadStageDefinition; // 1..10 정수가 아니면 RangeError
  export function getSectionIndexForZ(sections: readonly SquadSectionDefinition[], z: number): SquadSectionIndex; // startZ <= z인 마지막 구간
  ```
- **스테이지 n = 1..9**
  - 난이도 `d = 1 + difficultyStep*(n-1)`, 길이 `L = shortBaseLengthM + shortLengthStepM*(n-1)`, 비율 `s = L / 600`
  - 템플릿: `SQUAD_COURSE`에서 z < 600인 게이트·웨이브·상자(1구간: 게이트 5, 웨이브 4, 상자 2)
  - 게이트: `{ z: Math.round(z*s), left, right }`(값은 그대로)
  - 웨이브: `{ z: Math.round(z*s), x, count: Math.round(count*d), hp: Math.max(1, Math.round(hp*d)) }`
  - 상자: `{ z: Math.round(z*s), x, hp: Math.round(hp*d), reward }`
  - 보스: `[{ z: L, kind: 'final', hp: Math.round(shortBossBaseHp*d), characterIndex: n - 1 }]`
  - 구간: `[{ index: 1, biomeId, startZ: 0, label }]`. n 1~3은 `dawn-city`/`새벽 도심`, 4~6은 `moonlit-forest`/`달빛 숲길`, 7~9는 `cloud-skyway`/`구름 위 하늘길`.
  - `title: \`스테이지 ${n}\``
- **스테이지 10**
  - `m = finalStageMultiplier`
  - `SQUAD_COURSE`를 복사하고 웨이브 `count`·`hp`, 상자 `hp`, 보스 `hp`에 `m`을 곱해 반올림한다.
  - 보스 `characterIndex = 9 + k`(k는 보스 순서 0·1·2)
  - `sections = SQUAD_SECTIONS`, `lengthM = 1800`, `difficulty = m`, `title = '스테이지 10'`
- 결과 객체는 `Object.freeze`하고, 같은 번호 호출에는 캐시한 같은 객체를 반환한다(모듈 내부 `Map`).

### I02. 시뮬레이션·화면 연결

- Related Files:
  - `src/game/squad/squadTypes.ts` :: `SquadState.sections`, `SquadHudSnapshot.stageNumber`; modify
  - `src/game/squad/squadSimulation.ts` :: `createSquadState` 기본 코스, 구간 계산, `getSquadHudSnapshot`; modify
  - `src/game/squad/squadAssets.ts` :: `SQUAD_SECTION_STYLES`(구간 번호 키) → `SQUAD_BIOME_STYLES`(biomeId 키); modify
  - `src/game/squad/SquadScene.ts` :: `renderWorld` 팔레트·도로 스타일 조회; modify
  - `src/app/screens/SquadRunScreen.tsx` :: HUD 구간 라벨·구간 음악 조회; modify

#### Details
- `createSquadState(setup, course = getSquadStage(setup.stageNumber).course)`
  - `state.sections = getSquadStage(setup.stageNumber).sections`
  - 구간 갱신은 `getSectionIndexForZ(state.sections, state.z)`를 쓴다(1~9는 항상 1이라 `section-changed`가 나지 않음).
- `getSquadHudSnapshot`에 `stageNumber: state.stageNumber`를 추가한다.
- `SQUAD_BIOME_STYLES: Readonly<Record<'dawn-city' | 'moonlit-forest' | 'cloud-skyway', SquadSectionStyle>>`. 값은 기존 1·2·3 스타일을 그대로 옮긴다.
- `SquadScene.renderWorld`: `const biomeId = this.state.sections[this.state.section - 1].biomeId`로 팔레트와 `SQUAD_BIOME_STYLES[biomeId]`를 쓴다.
- `SquadRunScreen`: `const section = getSquadStage(hud.stageNumber).sections[hud.section - 1]`로 라벨(`{hud.section}구간 · {section.label}` 유지)과 음악 `section.biomeId`를 쓴다. HUD 문구 재설계는 P02-T02에서 한다.
- `getSectionForZ`·`getSquadSection`(squadCourse.ts)은 스테이지 10 구간용으로 남긴다.

### I03. 테스트와 밸런스

- Related Files:
  - `src/game/squad/squadStages.test.ts`; new
  - `src/game/squad/squadSimulation.test.ts`; modify(밸런스 섹션 교체)
  - `src/game/squad/squadAssets.test.ts`; modify(스타일 키 변경)

#### Details
- squadStages:
  - 1~10 모두 반환한다. 0·11·1.5는 RangeError.
  - n=1..9
    - `lengthM`이 600+30(n−1)이다.
    - 보스는 1체이고 `kind 'final'`, `z === lengthM`, `hp = round(250*d)`, `characterIndex = n-1`이다.
    - 모든 엔티티 z가 오름차순이고 `lengthM` 미만이다(보스 제외).
    - 웨이브 수 합이 `round(48*d)` 근처다(각각 반올림).
    - 구간 1개이고 테마 그룹이 맞다.
  - n=10: 구간 3개, 보스 hp가 원본×1.5 반올림, kind [mid, mid, final], `lengthM` 1800.
  - 같은 번호는 같은 객체(캐시).
- simulation:
  - 스테이지 4 상태의 `sections[0].biomeId === 'moonlit-forest'`
  - 스테이지 1~9는 `section-changed`가 없다.
  - HUD `stageNumber`가 맞다.
- **밸런스 봇**(편성 `[Rin, Hiyori, Mary]`, 세 영웅 같은 레벨, greedy는 준비된 스킬을 모두 발동):
  | 스테이지 | 봇 | 레벨 | 기대 |
  | --- | --- | --- | --- |
  | 1 | greedy | 1 | victory |
  | 1 | worst | 1 | defeat |
  | 5 | greedy | 3 | victory |
  | 9 | greedy | 5 | victory |
  | 9 | greedy | 1 | defeat |
  | 10 | greedy | 6 | victory |
  | 10 | greedy | 3 | defeat |
  - 기존 `SQUAD_COURSE` 기준 밸런스 테스트(탐욕 175~185초, 최악 패배, 캐릭터 5명 탐욕)는 위 표로 **대체**한다. 결정성 테스트는 스테이지 10 기본 코스로 유지한다.
  - 실패하면 `SQUAD_STAGE_TUNING`, `SQUAD_CONFIG.heroBaseDamage`/`heroFireIntervalMs`/`heroDamagePerLevel`, 스킬 `power`/`cooldownMs`(15000~25000)만 조정한다. 최종 값을 Progress 표에 기록하고, 결정 파일 D10 수치와 다르면 함께 적는다.
  - 테스트 시간이 길어지면 각 `it`에 `{ timeout: 60_000 }`을 준다.

## Acceptance Criteria
- [ ] `getSquadStage(1..10)`이 결정대로 코스·구간·보스를 만든다.
- [ ] 시뮬레이션과 렌더러·HUD가 스테이지별 구간(테마)을 따른다.
- [ ] 밸런스 표 7개 케이스가 통과한다.
- [ ] 전체 테스트·typecheck·lint가 통과한다.

## Validation
- `npx vitest run src/game/squad` — 전부 통과
- `npm test && npm run typecheck && npm run lint` — 성공

## Commit Message
```text
feat(squad): add ten scaled stages with a level-gated balance curve

Plan: 2026-11-28-clone-march-hero-squad
Phase: P01-hero-squad-rules
Task: T03-stages-and-balance

- Build stages 1-9 from the first-section template with a difficulty multiplier and stage 10 from the full course
- Drive sections, themes and HUD stage number from the stage definition
- Verify with greedy/worst bots that higher hero levels are needed for later stages
```

## Progress
- [x] 구현 완료 (2026-11-28)
- [x] 검증 통과
  - `npx vitest run src/game/squad`: 9 files, 95 tests 통과. 밸런스 표 7개와 스테이지 10 약 3분 케이스가 통과했다.
  - `npm test`: 489 tests 중 팀원의 `App flow > keeps cloud-authenticated runs…` 1개가 부하로 2초를 넘겨 실패했다. `npx vitest run src/App.test.tsx`로 단독 실행하면 14개 모두 통과한다(기존 부하 문제, 분신 대행진과 무관). typecheck, lint 성공.
- **밸런스 조사 결과** (편성 Rin·Hiyori·Mary, 임시 probe 테스트로 측정 후 삭제)
  - 처음 수치(영웅 탄 4, +10%/Lv, 스테이지 보스 250×d)로는 greedy가 모든 스테이지·레벨에서 이겼다. 최악 선택 봇도 스테이지 1~8을 이겼다.
    - 1~9의 게이트(−8~−20)는 사격으로 금방 양수가 된다. 게이트 통과 후 병사가 250~330명(스테이지 10은 999명)이 된다.
    - 보스 피해의 대부분을 병사가 낸다. 영웅 레벨 1→10의 차이는 보스 처리 능력의 약 9%였다.
  - 스킬을 준비되는 즉시 쓰는 봇은 Mary 응원(6초 연사 2배)이 보스와 겹치는지에 따라 보스 처리 능력이 2배까지 달라졌다. 스테이지 길이만 재는 셈이라 봇 정책을 바꿨다.
  - 최종 수치에서 보스 처리 능력(보스 직전 병사 + 보스에 준 피해)은 스테이지 1~9 모두 같다:

    | Lv | 1 | 2 | 3 | 4 | 5 | 6 | 8 | 10 |
    | --- | --- | --- | --- | --- | --- | --- | --- | --- |
    | 1~9 | 15328 | 16654 | 17981 | 19307 | 20634 | 21960 | 24613 | 27266 |
    | 10 | 69146 | 71159 | 73172 | 75184 | 77197 | 79210 | 83236 | 87261 |

    최악 선택 봇은 스테이지 1에서 4896이다.
  - 그 결과 필요한 레벨은 다음과 같다(재클리어 없이 첫 클리어 보상으로 모두 감당 가능).

    | 스테이지 | 1~6 | 7 | 8 | 9 | 10 |
    | --- | --- | --- | --- | --- | --- |
    | 필요 Lv | 1 | 2 | 3 | 4~5 | 5 |
- **최종 수치와 결정 D10과의 차이**

  | 항목 | 계획(D10) | 최종 |
  | --- | --- | --- |
  | `SQUAD_CONFIG.heroBaseDamage` | 4 | **80** |
  | `SQUAD_CONFIG.heroDamagePerLevel` | 0.1 (+10%/Lv) | **0.2 (+20%/Lv)** |
  | `SQUAD_CONFIG.heroFireIntervalMs` | 300 | 300 |
  | `SQUAD_STAGE_TUNING.shortBossBaseHp` | 250 | **6400** (스테이지 1 6400 → 9 19200) |
  | `SQUAD_STAGE_TUNING.difficultyStep` | 0.25 | 0.25 |
  | `SQUAD_STAGE_TUNING.finalStageMultiplier` | 1.5 | 1.5 (웨이브·상자·중간 보스) |
  | `SQUAD_STAGE_TUNING.finalBossHp` | 없음(8000×1.5) | **76000** (새 필드) |
  | 스킬 표 | — | 변경 없음 |
- 청사진과 다르게 한 점:
  - 스테이지 10 최종 보스 HP를 `finalStageMultiplier`와 분리했다(`finalBossHp`). 같은 배율로 맞추려면 배율이 9.5가 되어야 하고, 그러면 웨이브가 950명이 된다.
  - 밸런스 greedy 봇은 "준비된 스킬 즉시 발동" 대신 "보스가 25m 안이면 준비된 스킬 모두 발동"이다. 이유는 위 조사 결과와 같다.
  - `SquadSectionDefinition.biomeId`를 `SquadBiomeId`(세 테마)로 좁혔다. `SQUAD_BIOME_STYLES`를 빠짐없이 조회하기 위해서다.
  - 접촉 테스트(Mary 막기·결계) 적 HP를 999 → 1,000,000으로 올렸다. 영웅 탄이 강해져 접촉 전에 쓰러졌기 때문이다(규칙 검증 의도는 같음).
  - `getSquadSection`(squadCourse.ts)은 청사진대로 남겼지만, 이제 호출하는 곳이 없다.
- 알려진 영향: P02-T03 전까지 앱의 임시 브리지는 스테이지 10 Lv1로 시작하므로 최종 보스를 이길 수 없다(설계상 Lv5 필요). P02-T03에서 스테이지 선택으로 바뀐다.
- commit: see this task's commit in Git history
