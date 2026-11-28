# Task: T03 Squad Record Store

## Status: done

## Goal
분신 대행진 클리어 기록을 브라우저 localStorage의 `running-action:squad-records:v1`에 캐릭터별로 저장하고 읽는 `SquadRecordStore`를 만든다. 결과 화면(P03-T03)이 "새 최고 기록" 여부와 최고 기록을 보여 주려면 이 저장소가 필요하다.

## Decision Summary
- D16-9: 이 기기에만 저장하고, 서버 랭킹은 연결하지 않는다. 최고 기록은 클리어 시 남은 부대원 수가 많은 쪽이고, 같으면 더 빠른 시간이 우선한다. 실패한 판은 저장하지 않는다.
- 기존 `src/services/PersonalBestStore.ts`의 패턴(지연 로드, 저장소 주입, 손상 데이터 무시, 저장 실패 무시)을 따른다. 기존 저장소는 수정하지 않는다.

## Implementation

### I01. 저장소 구현

- Related Files:
  - `src/services/SquadRecordStore.ts` :: `SQUAD_RECORDS_STORAGE_KEY`, `SquadBest`, `SquadRecordSnapshot`, `SquadRecordDecision`, `SquadRecordStore`, `browserSquadRecordStore`; new
  - `src/services/PersonalBestStore.ts` :: `isActiveCharacter`, `isIsoTimestamp`, `getStorage` 패턴 참고; read-only
  - `src/game/squad/squadTypes.ts` :: `SquadResult`; read-only

#### Details
- **Signatures & Types**:
  ```typescript
  import { CHARACTERS } from '../game/characters/characterCatalog';
  import type { CharacterId } from '../game/characters/characterTypes';
  import type { SquadResult } from '../game/squad/squadTypes';

  export const SQUAD_RECORDS_STORAGE_KEY = 'running-action:squad-records:v1';
  export type SquadBest = Readonly<{ remainingUnits: number; clearTimeMs: number; finishedAtIso: string }>;
  export type SquadRecordSnapshot = Readonly<{ version: 1; bestByCharacter: Partial<Record<CharacterId, SquadBest>> }>;
  export type SquadRecordDecision = Readonly<{ isNewBest: boolean; best: SquadBest | null; previous: SquadBest | null }>;

  export class SquadRecordStore {
    constructor(storage?: Pick<Storage, 'getItem' | 'setItem'> | null);
    getBest(characterId: CharacterId): SquadBest | null;
    record(result: SquadResult): SquadRecordDecision;
  }
  export const browserSquadRecordStore: SquadRecordStore;
  ```
- **Data & Schema Fields**: 저장 JSON은 `{"version":1,"bestByCharacter":{"player-default":{"remainingUnits":42,"clearTimeMs":179800,"finishedAtIso":"2026-11-27T10:00:00.000Z"}}}`.
  - `remainingUnits`: 1 이상의 safe integer
  - `clearTimeMs`: 0 이상의 safe integer
  - `finishedAtIso`: `PersonalBestStore`의 `isIsoTimestamp`와 같은 규칙(`YYYY-MM-DDTHH:mm:ss.sssZ`, 왕복 변환 일치)
- **Execution Flow / Logic**:
  1. `getStorage()`: 생성자 인자가 `undefined`가 아니면 그것을 쓴다. 아니면 `window.localStorage`를 쓰되, 접근 예외나 SSR이면 `null`이다.
  2. `load()`(최초 1회): raw를 `JSON.parse`해서 검증한다. 형식이 틀리면(버전 ≠ 1, bestByCharacter가 객체가 아님, 항목 값 오류) **전체를 빈 스냅샷으로** 둔다. 활성 캐릭터가 아닌 키는 조용히 버린다. 예외는 삼킨다.
  3. `getBest(id)`: load 후 `bestByCharacter[id] ?? null`.
  4. `record(result)`:
     - 검증: `result.characterId`가 활성 캐릭터, `remainingUnits`·`elapsedMs`가 0 이상의 유한수, `finishedAtIso`가 유효해야 한다. 아니면 `throw new TypeError('Invalid squad result for record storage')`.
     - `previous = getBest(id)`.
     - `result.outcome !== 'victory' || result.remainingUnits < 1`이면 `{ isNewBest: false, best: previous, previous }`를 반환하고 저장하지 않는다.
     - `candidate = { remainingUnits: Math.round(remainingUnits), clearTimeMs: Math.round(elapsedMs), finishedAtIso }`
     - `isNewBest = previous === null || candidate.remainingUnits > previous.remainingUnits || (candidate.remainingUnits === previous.remainingUnits && candidate.clearTimeMs < previous.clearTimeMs)`
     - 새 기록이면 스냅샷을 불변 갱신하고 `setItem(SQUAD_RECORDS_STORAGE_KEY, JSON.stringify(snapshot))`. 쓰기 예외는 삼킨다(이번 세션 메모리에는 유지).
     - 반환: `{ isNewBest, best: isNewBest ? candidate : previous, previous }`
  5. `export const browserSquadRecordStore = new SquadRecordStore();`(생성 시 저장소에 접근하지 않음)

### I02. 테스트

- Related Files:
  - `src/services/SquadRecordStore.test.ts` :: 저장소 테스트; new

#### Details
- 메모리 저장소 fake: `{ data: new Map(), getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) }`.
- 케이스:
  1. 빈 저장소의 `getBest('player-default')`는 `null`.
  2. 첫 클리어(units 20, 170000ms)는 `isNewBest: true`이고 키 `running-action:squad-records:v1`에 저장된다.
  3. units가 더 적으면 새 기록이 아니다(`best`는 이전 값). units가 같고 시간이 더 빠르면 새 기록, 더 느리면 아니다.
  4. `outcome 'defeat'`는 저장하지 않는다(`setItem` 호출 없음).
  5. 손상 JSON(`'{bad'`)과 `version: 2`는 빈 기록으로 취급한다.
  6. 알 수 없는 캐릭터 키는 버리고 유효한 키는 읽는다.
  7. `setItem`이 예외를 던져도 `record`는 `isNewBest: true`를 반환하고, 같은 인스턴스의 `getBest`는 새 값을 돌려준다.
  8. `finishedAtIso`가 잘못되면 `TypeError`.
  9. 다른 인스턴스로 다시 읽어도 같은 값이다(직렬화 왕복).

## Acceptance Criteria
- [x] 9개 테스트 케이스가 통과한다.
- [x] 기존 저장 키(`running-action:records:v1`, `running-action:personal-best:v1`, `running-action:profile:v1`)를 건드리지 않는다.

## Validation
- `npx vitest run src/services/SquadRecordStore.test.ts` — 9 passed
- `npm run typecheck && npm run lint` — 오류 0
- `npm test` — 전체 통과

## Commit Message
```text
feat(squad): add local clone march record store

Plan: 2026-11-27-clone-march-mode
Phase: P02-squad-simulation
Task: T03-squad-record-store

- Persist per-character clear records under running-action:squad-records:v1
- Rank by remaining units then faster clear time; ignore defeats
- Tolerate corrupt data and storage write failures
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: see this task's commit in Git history
- 2026-11-27 실행 기록: 9개 케이스를 10개 테스트로 작성했다(손상 JSON과 version 2를 `it.each` 2건으로 분리). 전체 66 files 416 tests 통과, typecheck·lint 0 오류. 기존 `PersonalBestStore.ts`는 수정하지 않았다(검증 헬퍼는 같은 규칙으로 이 파일에 따로 둠).
