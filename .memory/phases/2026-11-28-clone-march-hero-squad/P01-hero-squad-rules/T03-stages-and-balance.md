# Task: T03 Stages and Balance

## Status: pending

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
- [ ] 구현 완료
- [ ] 검증 통과
- commit: pending
