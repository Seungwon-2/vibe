# Task: T04 Progress Store

## Status: done

## Goal
분신 대행진 전용 진행 저장소 `SquadProgressStore`를 만든다.
- 저장 키: `running-action:squad-progress:v1`
- 저장 내용: 별빛 코인, 영웅별 레벨·조각, 열린 스테이지, 클리어 목록, 스테이지별 최고 기록, 마지막 편성
- 함께 만드는 것: 클리어·실패 보상 계산, 레벨업 비용, 중복 정산 방지

P02-T03의 스테이지 선택·편성·결과 화면이 이 저장소만으로 동작하게 하는 것이 목표다. 이 Task에서는 화면에 연결하지 않는다.

## Decision Summary
- D05(코인 + 조각 레벨업, 최대 Lv10), D06(전용 저장소, 러너 프로필·지갑 불변), D09(스테이지별 클리어·최고 기록), D10-5(보상), D10-6(비용), D10-7(처음 상태·마지막 편성), D10-12(별빛 코인·영웅 조각).
- 기존 `PersonalBestStore`·`SquadRecordStore` 패턴(지연 로드, 저장소 주입, 손상 데이터 무시, 쓰기 실패 무시)을 따른다. `SquadRecordStore`는 P02-T03에서 화면 전환과 함께 삭제한다.

## Implementation

### I01. 보상·비용 순수 함수

- Related Files:
  - `src/game/squad/squadEconomy.ts` :: `SQUAD_ECONOMY`, `SquadRewards`, `calculateSquadRewards`, `getLevelUpCost`; new

#### Details
- ```typescript
  export const SQUAD_ECONOMY = Object.freeze({
    coinsPerStage: 50, firstClearCoinMultiplier: 2, defeatCoinRatio: 0.3,
    shardsPerClear: 2, shardsPerFirstClear: 5,
    levelUpCoinsPerLevel: 100, levelUpShardsPerLevel: 2, maxHeroLevel: 10,
  });
  export type SquadRewards = Readonly<{ coins: number; shards: Readonly<Partial<Record<CharacterId, number>>>; firstClear: boolean }>;
  export function calculateSquadRewards(result: SquadResult, alreadyCleared: boolean): SquadRewards;
  export function getLevelUpCost(level: number): Readonly<{ coins: number; shards: number }> | null; // level >= max이면 null
  ```
- `calculateSquadRewards`
  - victory, 첫 클리어(`!alreadyCleared`): `coins = 50*n*2`, 출전 영웅마다 조각 5, `firstClear: true`
  - victory, 재클리어: `coins = 50*n`, 출전 영웅마다 조각 2, `firstClear: false`
  - defeat: `coins = Math.floor(50*n*0.3)`, `shards = {}`, `firstClear: false`
- `getLevelUpCost(level)`: `{ coins: 100*level, shards: 2*level }`(Lv n → n+1). `level >= 10`이면 null.

### I02. 저장소

- Related Files:
  - `src/services/SquadProgressStore.ts` :: `SQUAD_PROGRESS_STORAGE_KEY`, `DEFAULT_SQUAD_FORMATION`, `SquadStageBest`, `SquadProgress`, `SquadSettlement`, `SquadLevelUpResult`, `SquadProgressStore`, `browserSquadProgressStore`; new
  - `src/services/SquadRecordStore.ts` :: `isIsoTimestamp`·검증 패턴 참고; read-only

#### Details
- ```typescript
  export const SQUAD_PROGRESS_STORAGE_KEY = 'running-action:squad-progress:v1';
  export const DEFAULT_SQUAD_FORMATION: readonly [CharacterId, CharacterId, CharacterId] = ['player-default', 'hanayo-hiyori', 'tokino-mary'];
  export type SquadStageBest = Readonly<{ remainingUnits: number; clearTimeMs: number; finishedAtIso: string }>;
  export type SquadProgress = Readonly<{
    version: 1;
    coins: number;
    heroes: Readonly<Record<CharacterId, Readonly<{ level: number; shards: number }>>>;
    unlockedStage: number;                       // 1..10, 플레이 가능한 최고 스테이지
    clearedStages: readonly number[];            // 오름차순, 중복 없음
    stageBest: Readonly<Record<string, SquadStageBest>>; // 키 = String(stageNumber)
    lastFormation: readonly [CharacterId, CharacterId, CharacterId];
    settledRunKeys: readonly string[];           // 최근 50개, 중복 정산 방지
  }>;
  export type SquadSettlement = Readonly<{
    rewards: SquadRewards; isNewBest: boolean; best: SquadStageBest | null;
    newlyUnlockedStage: number | null; progress: SquadProgress; alreadySettled: boolean;
  }>;
  export type SquadLevelUpResult = Readonly<{ ok: boolean; reason?: 'max-level' | 'insufficient-coins' | 'insufficient-shards'; progress: SquadProgress }>;

  export class SquadProgressStore {
    constructor(storage?: Pick<Storage, 'getItem' | 'setItem'> | null);
    load(): SquadProgress;
    saveFormation(formation: readonly [CharacterId, CharacterId, CharacterId]): SquadProgress;
    settle(result: SquadResult): SquadSettlement;
    levelUp(characterId: CharacterId): SquadLevelUpResult;
  }
  export const browserSquadProgressStore: SquadProgressStore;
  ```
- **기본값**: `coins 0`, 5명 모두 `{ level: 1, shards: 0 }`, `unlockedStage 1`, `clearedStages []`, `stageBest {}`, `lastFormation = DEFAULT_SQUAD_FORMATION`, `settledRunKeys []`.
- **로드**: JSON을 파싱해 검증한다. 하나라도 틀리면 기본값을 쓴다(예외 삼킴).
  - `version 1`
  - `coins`: 0 이상 safe integer
  - `heroes`: 5명 모두 존재, `level` 1..10, `shards` 0 이상 정수
  - `unlockedStage`: 1..10
  - `clearedStages`: 각 1..10, 중복 없음
  - `stageBest`: 키 `"1"`~`"10"`, 값은 `SquadRecordStore`와 같은 규칙(`remainingUnits` 1 이상 정수, `clearTimeMs` 0 이상 정수, `isIsoTimestamp`)
  - `lastFormation`: 서로 다른 활성 캐릭터 3명
  - `settledRunKeys`: 문자열 배열
- **saveFormation**: 서로 다른 활성 캐릭터 3명이 아니면 `TypeError`. 저장 후 새 progress를 반환한다.
- **settle(result)**
  1. 검증: 결과의 `heroes` 3명, `stageNumber` 1..10, `finishedAtIso` 유효. 아니면 `TypeError`.
  2. `runKey = \`${result.stageNumber}:${result.finishedAtIso}\``가 이미 `settledRunKeys`에 있으면 아무것도 바꾸지 않고 `alreadySettled: true`로 현재 상태를 반환한다(보상 재계산 값을 담되 적용하지 않음).
  3. `alreadyCleared = clearedStages.includes(n)`, `rewards = calculateSquadRewards(result, alreadyCleared)`
  4. 코인을 더하고, 조각은 출전 영웅에게 더한다.
  5. victory이면 `clearedStages`에 n을 추가하고, `unlockedStage = max(unlockedStage, min(10, n+1))`이다. 실제로 늘었으면 `newlyUnlockedStage`에 그 값을 넣는다.
  6. victory이고 `remainingUnits >= 1`이면 기록을 비교한다. 이전이 없거나 병사가 더 많거나, 같고 시간이 더 짧으면 새 기록이다.
  7. `settledRunKeys`에 추가한다(최근 50개만 유지).
  8. 저장하고(쓰기 실패는 삼키고 메모리 상태 유지) `SquadSettlement`를 반환한다.
- **levelUp(id)**: `getLevelUpCost(level)`이 null이면 `max-level`, 코인이 부족하면 `insufficient-coins`, 조각이 부족하면 `insufficient-shards`(검사 순서 그대로)로 `ok: false`를 반환하고 상태는 그대로다. 성공하면 코인·조각을 빼고 레벨 +1, 저장 후 `ok: true`.

### I03. 테스트

- Related Files:
  - `src/game/squad/squadEconomy.test.ts`; new
  - `src/services/SquadProgressStore.test.ts`; new

#### Details
- economy:
  - 첫 클리어·재클리어·패배 보상 값(스테이지 3 기준: 300/150/45 코인, 조각 5/2/0)
  - `getLevelUpCost(1)` → `{100, 2}`, `(9)` → `{900, 18}`, `(10)` → null
  - **경제 검증**: 스테이지 1~9 첫 클리어(같은 3명) 보상 합(코인 4500, 영웅당 조각 45)으로 Lv1→Lv6 비용 3명분(코인 4500, 영웅당 조각 30)을 낼 수 있다.
- store(메모리 저장소 fake):
  1. 빈 저장소 → 기본값(Rin·Hiyori·Mary, 스테이지 1)
  2. 스테이지 1 승리 정산 → 코인 100, 세 영웅 조각 5, `unlockedStage 2`, `newlyUnlockedStage 2`, 새 기록
  3. 같은 결과 재정산 → `alreadySettled: true`, 코인 변화 없음
  4. 재클리어 → 코인 50, 조각 2, `firstClear: false`
  5. 패배 → 코인 15(스테이지 1), 조각 없음, 해금 없음, 기록 없음
  6. 스테이지 10 승리 → `unlockedStage` 10 유지
  7. 기록 비교(병사 수 우선, 같으면 시간)
  8. 레벨업 성공(코인 100, 조각 2 차감, Lv2), 코인 부족, 조각 부족, Lv10 `max-level`
  9. `saveFormation` 중복 영웅 → TypeError, 정상 → 다음 load에 유지
  10. 손상 JSON·`version 2`·레벨 11 → 기본값
  11. `setItem` 예외에도 메모리 상태가 유지된다.
  12. 러너 프로필 키(`running-action:profile:v1`)에 쓰지 않는다(fake의 `setItem` 키 확인).

## Acceptance Criteria
- [ ] 보상·비용·경제 검증 테스트가 통과한다.
- [ ] 진행 저장소 12개 케이스가 통과한다.
- [ ] 러너 프로필과 기존 저장 키를 바꾸지 않는다.

## Validation
- `npx vitest run src/game/squad/squadEconomy.test.ts src/services/SquadProgressStore.test.ts` — 전부 통과
- `npm test && npm run typecheck && npm run lint` — 성공

## Commit Message
```text
feat(squad): add hero progress store with rewards and level-up costs

Plan: 2026-11-28-clone-march-hero-squad
Phase: P01-hero-squad-rules
Task: T04-progress-store

- Persist coins, hero levels and shards, stage unlocks, stage bests and last formation
- Settle clear and defeat rewards once per run and gate level-ups by coins and shards
- Verify that first clears of stages 1-9 fund three heroes to level 6
```

## Progress
- [x] 구현 완료 (2026-11-28)
- [x] 검증 통과
  - economy 4개, store 17개(손상 데이터 5종 `it.each` 포함) 테스트 통과
  - `npm test`: 76 files, 510 tests 통과. typecheck, lint 성공.
- 청사진과 다르게 한 점:
  - `SQUAD_ECONOMY.maxHeroLevel`은 숫자를 따로 적지 않고 `SQUAD_CONFIG.heroMaxLevel`(10)을 참조한다. 최대 레벨 기준을 하나로 두기 위해서다.
  - `isActiveCharacter`·`isIsoTimestamp`는 `SquadRecordStore`에서 import하지 않고 복사했다. 그 파일은 P02-T03에서 삭제된다.
  - `levelUp`에 알 수 없는 캐릭터 id가 오면 `TypeError`를 낸다(청사진에 없던 방어).
  - 손상 데이터 테스트에 "중복 편성"과 "스테이지 11 해금"을 더했다.
- 저장 형식(예): `{"version":1,"coins":100,"heroes":{"player-default":{"level":1,"shards":5},…},"unlockedStage":2,"clearedStages":[1],"stageBest":{"1":{…}},"lastFormation":[…],"settledRunKeys":["1:2026-…Z"]}`
- commit: see this task's commit in Git history
