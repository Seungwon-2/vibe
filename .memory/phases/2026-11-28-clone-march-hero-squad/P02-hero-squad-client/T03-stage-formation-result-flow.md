# Task: T03 Stage, Formation and Result Flow

## Status: done

## Goal
분신 대행진의 화면 흐름을 완성한다.
- 흐름: 모드 선택 → 스테이지 선택 → 영웅 편성(3명 선택·레벨업) → 전투 → 결과(보상·다음 스테이지)
- 진행은 `SquadProgressStore`(P01-T04)에 저장한다.
- 함께 정리할 것: P01-T01의 임시 브리지, 캐릭터별 기록 저장소, `CharacterSelect`의 squad 변형

## Decision Summary
- D04(스테이지 10개 순차 해금), D05(레벨업), D06(전용 저장소), D08(편성·육성 통합 화면, CharacterSelect squad 변형 제거), D09(스테이지별 기록·결과), D10-5·6·7·12.
- `CharacterSelect.tsx`·`CharacterSelect.test.tsx`는 `project02` 원본과 **완전히 같아지도록** 되돌린다(병합 충돌 최소화).

## Implementation

### I01. 스테이지 선택 화면

- Related Files:
  - `src/app/screens/SquadStageSelect.tsx` :: `SquadStageSelectProps`, `SquadStageSelect`; new
  - `src/app/screens/SquadStageSelect.css`; new
  - `src/game/squad/squadStages.ts` :: `getSquadStage`, `SQUAD_STAGE_COUNT`; read-only

#### Details
- ```typescript
  export type SquadStageSelectProps = {
    progress: SquadProgress; selectedStage: number;
    onSelect(stageNumber: number): void; onNext(): void; onBack(): void;
  };
  ```
- 마크업: `main.progression-screen > section.progression-panel.squad-stage-panel[aria-labelledby="squad-stage-title"]`
  - `p.eyebrow` CLONE MARCH, `h1#squad-stage-title` "어느 스테이지로 출발할까요?", `p.squad-coins` `` `별빛 코인 ${progress.coins.toLocaleString()}` ``
  - `div.squad-stage-grid[role="group"][aria-label="스테이지"]` 안에 1~10 버튼(`.squad-stage-option`, `aria-pressed={selected}`, 잠긴 스테이지 `disabled`)
    - `strong` 스테이지 n
    - `span` 구간 라벨(1~9: `sections[0].label`, 10: "최종 · 3구간")
    - 상태 `span`: 클리어면 `` `✓ 최고 ${best.remainingUnits}명` ``, 열렸고 미클리어면 "도전 가능", 잠겼으면 "잠김"
  - `footer`: `← 모드 선택으로`(onBack), `편성하기 →`(`.progression-primary`, onNext)
- CSS:
  - `.squad-stage-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; }`
  - `@media (max-width: 640px) { .squad-stage-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }`
  - 옵션 카드는 기존 `.stage-option` 톤(둥근 모서리, 흰 바탕)을 새 클래스로 만든다. 기존 클래스는 재사용하지 않는다.

### I02. 영웅 편성 화면

- Related Files:
  - `src/app/screens/SquadFormation.tsx` :: `SquadFormationProps`, `SquadFormation`; new
  - `src/app/screens/SquadFormation.css`; new
  - `src/game/squad/squadEconomy.ts` :: `getLevelUpCost`; `src/game/squad/squadSkills.ts` :: `getSquadSkill`; `src/game/squad/squadPassives.ts` :: `getSquadPassive`; `src/game/characters/characterCatalog.ts` :: `CHARACTERS`; read-only

#### Details
- ```typescript
  export type SquadFormationProps = {
    progress: SquadProgress; stageNumber: number;
    onLevelUp(characterId: CharacterId): SquadLevelUpResult;
    onStart(formation: readonly [CharacterId, CharacterId, CharacterId]): void;
    onBack(): void;
  };
  ```
- 상태: `slots: CharacterId[]`(초기값 `progress.lastFormation`), `message: string | null`.
- 마크업 `main.progression-screen > section.progression-panel.squad-formation-panel`:
  - 머리: `` `스테이지 ${stageNumber}` `` eyebrow, h1 "출전할 영웅 3명을 골라 주세요", 코인 표시
  - 슬롯 줄 `ol.squad-formation-slots`: 3칸. 채워진 칸은 얼굴 이미지와 이름, 빈 칸은 "빈 자리".
  - 카드 목록 `div.squad-hero-list[role="group"][aria-label="영웅"]`(CHARACTERS 순서 5장). 카드는 `article.squad-hero-card`이고 선택되면 `.is-selected`.
    - `button.squad-hero-card__pick`(`aria-pressed`, `` aria-label={`${displayName} ${selected ? '편성 해제' : '편성'}`} ``): 얼굴 `/assets/character/selector-art/roster/${id}-face.webp`, `displayName`, `Lv{level}`, 선택 시 슬롯 번호 배지
    - 스킬 `getSquadSkill(id).name`·`description`, 패시브 `getSquadPassive(id).name`·`effectLabel`
    - 조각 `` `조각 ${shards} / ${cost.shards}` ``(만렙이면 "MAX")
    - `button.squad-hero-card__level` "레벨업 · 코인 {cost.coins}". 비용이 null이거나 코인·조각이 부족하면 disabled.
  - `p[aria-live="polite"]` 메시지: 레벨업 성공 시 `` `${displayName} Lv${level} 달성!` ``, 실패 시 사유 문구
  - `footer`: `← 스테이지 선택으로`(onBack), `출발하기 ▶`(`.progression-primary`, 3명일 때만 enabled, `onStart(slots)`)
- 동작:
  - 선택 버튼을 누르면 이미 있으면 제거하고, 없고 3명 미만이면 뒤에 추가한다. 3명이 찬 상태에서 새 영웅을 누르면 메시지 "이미 3명이 편성되었어요. 먼저 한 명을 빼 주세요."를 보여 준다.
  - 레벨업 버튼은 `onLevelUp(id)` 결과로 메시지를 설정한다. 진행 데이터는 부모가 갱신해 props로 내려준다.
- CSS: 카드 목록은 데스크톱 5열(`repeat(5, minmax(0,1fr))`), 640px 이하 1열(가로형 카드). 패널은 `max-height: calc(100dvh - 16px); overflow: auto`.

### I03. 결과 화면 개편

- Related Files:
  - `src/app/screens/SquadResultScreen.tsx` :: `SquadResultScreenProps`; modify

#### Details
- ```typescript
  export type SquadResultScreenProps = {
    result: SquadResult; settlement: SquadSettlement;
    onNextStage: (() => void) | null; onRetry(): void; onChangeFormation(): void; onStageSelect(): void;
  };
  ```
- 배지: 승리면 `firstClear ? 'FIRST CLEAR' : isNewBest ? 'NEW BEST' : 'STAGE CLEAR'`, 패배면 `'SQUAD DOWN'`.
- 미리보기: `CharacterPreview character={getCharacter(result.heroes[0])} animation={victory ? 'victory' : 'gameOver'}`. 그 아래에 영웅 3명 얼굴 줄(`ul.squad-result-heroes`)을 둔다.
- h1: 승리면 `` `스테이지 ${n} 돌파!` ``, 패배면 "부대가 전멸했어요". `result-distance`: 승리면 `{remainingUnits}명 생존`, 패배면 `스테이지 {n} 실패`.
- 보상 목록 `ul.squad-result-rewards`:
  - `` `별빛 코인 +${rewards.coins}` ``
  - 조각을 받은 영웅마다 `` `${shortName} 조각 +${count}` ``
  - `newlyUnlockedStage`가 있으면 `` `스테이지 ${m} 해금!` ``
- 통계: 플레이 시간, 쓰러뜨린 그림자, 쓰러뜨린 보스 `` `${bossesDefeated} / ${n === 10 ? 3 : 1}` ``, 스테이지 최고 기록(`best ? '{units}명 · {m:ss}' : '아직 없음'`).
- 버튼: `다음 스테이지 ▶`(onNextStage가 있을 때만, `.selector-confirm`), `다시 도전`, `편성 변경`, `스테이지 선택`.

### I04. App 흐름과 정리

- Related Files:
  - `src/App.tsx`; modify
  - `src/app/screens/CharacterSelect.tsx`, `src/app/screens/CharacterSelect.test.tsx`; modify(원본으로 복원)
  - `src/services/SquadRecordStore.ts`, `src/services/SquadRecordStore.test.ts`; delete
  - `src/services/SquadProgressStore.ts` :: `browserSquadProgressStore`; read-only

#### Details
- 삭제할 것:
  - `SQUAD_BRIDGE_ORDER`, `bridgeSquadSetup`, `squadSelected` 상태
  - CharacterSelect의 `variant`·`profile`·`onShop` 조건 분기. 블록을 아래 원본 그대로 되돌린다.
    ```tsx
    <CharacterSelect selectedCharacterId={selectedCharacterId}
      profile={profile}
      onShop={() => openShop('character-select')}
      onConfirm={(characterId) => {
        setSelectedCharacterId(characterId);
        if (selectedMode === 'story') setScreen('stage-select');
        else startRun(characterId);
      }}
      onBack={() => setScreen('menu')} />
    ```
  - `SquadRecordStore` import·사용
  - mode-select의 squad 분기는 `setSquadStage(...)`, `setScreen('squad-stage')`로 바꾼다.
- `AppScreen`의 squad 값: `'squad-stage' | 'squad-formation' | 'squad-run' | 'squad-result'`
- 상태:
  - `squadProgress`(`useState(() => browserSquadProgressStore.load())`)
  - `squadStage`(기본 1)
  - `squadSetup: SquadRunSetup | null`
  - `squadRunId`
  - `squadFinishedRunId` ref
  - `squadFinished: { result; settlement } | null`
- `startSquadRun(formation, stageNumber)`
  - 오디오 unlock
  - `const progress = browserSquadProgressStore.load()`
  - `setSquadSetup({ heroes: formation.map((id) => ({ characterId: id, level: progress.heroes[id].level })) as SquadRunSetup['heroes'], stageNumber })`
  - `setSquadFinished(null)`, `setSquadRunId(+1)`, `setScreen('squad-run')`
- 화면별 연결:
  - squad-stage: `progress={squadProgress}`, `selectedStage={squadStage}`, `onSelect={setSquadStage}`, `onNext → 'squad-formation'`, `onBack → 'mode-select'`
  - squad-formation:
    - `onLevelUp`: `const r = browserSquadProgressStore.levelUp(id); setSquadProgress(r.progress); return r;`
    - `onStart`: `setSquadProgress(browserSquadProgressStore.saveFormation(f)); startSquadRun(f, squadStage);`
    - `onBack → 'squad-stage'`
  - squad-run: 기존 Suspense 구조. 키 `` `squad:${squadRunId}` ``, `setup={squadSetup}`.
    - `onFinish`: 중복 가드 → victory/game-over 효과음 → `const settlement = browserSquadProgressStore.settle(result)` → `setSquadProgress(settlement.progress)` → `setSquadFinished({ result, settlement })` → `'squad-result'`
  - squad-result:
    - `onNextStage`: 승리이고 n < 10이면 `() => { setSquadStage(n + 1); startSquadRun(result.heroes, n + 1); }`, 아니면 null
    - `onRetry`: `startSquadRun(result.heroes, n)`
    - `onChangeFormation`: `setSquadStage(n); setScreen('squad-formation')`
    - `onStageSelect → 'squad-stage'`
- 기존 효과(방향키 포커스·타이틀 음악)의 `squad-run` 조건은 유지한다.

### I05. 테스트

- Related Files:
  - `src/app/screens/SquadStageSelect.test.tsx`, `src/app/screens/SquadFormation.test.tsx`; new
  - `src/app/screens/SquadResultScreen.test.tsx`, `src/App.test.tsx`; modify

#### Details
- StageSelect: 버튼 10개, `unlockedStage 3`이면 4~10은 disabled, 클리어 스테이지에 "✓ 최고 N명", 클릭 → onSelect, 편성하기·뒤로 콜백.
- Formation:
  1. 초기 슬롯이 `lastFormation`이다.
  2. 하나를 빼면 출발이 disabled, 다른 영웅을 추가하면 enabled.
  3. 3명 상태에서 4번째를 누르면 안내 메시지가 나온다.
  4. 출발 → `onStart(순서 배열)`
  5. 코인 0이면 레벨업 disabled, 충분하면 클릭 → onLevelUp 호출과 메시지
  6. Lv10이면 MAX와 disabled
- Result: 승리 첫 클리어(배지·보상·해금 문구·다음 스테이지 버튼), 스테이지 10 승리(다음 스테이지 버튼 없음), 패배(배지·실패 문구·보상 코인만), 버튼 콜백.
- App:
  - `SquadRunScreen` mock이 `data-stage={setup.stageNumber}`·`data-heroes={ids.join(',')}`를 노출한다. 완료 버튼은 `{ heroes: ids, stageNumber, outcome: 'victory', remainingUnits: 30, elapsedMs: 60000, sectionReached: 1, bossesDefeated: 1, enemiesDefeated: 40, finishedAtIso: 고정값 }`으로 onFinish를 부른다.
  - 흐름:
    1. `.home-start` → `.mode-option--squad` → 스테이지 화면 → `편성하기`
    2. 편성 화면(기본 3명) → `출발하기`
    3. mock의 `data-stage 1`, `data-heroes player-default,hanayo-hiyori,tokino-mary` 확인
    4. 완료 → "스테이지 1 돌파!", "별빛 코인 +100", "스테이지 2 해금!"
    5. localStorage `running-action:squad-progress:v1`에 `"coins":100`, `"unlockedStage":2`
    6. `다음 스테이지` → mock `data-stage 2`
  - 기존 Clone March 흐름 테스트와 `SQUAD_RECORDS_KEY`를 대체한다. `beforeEach`/`afterEach`에서 squad-progress 키를 지운다.
- 원본 복원 확인: `git diff project02 -- src/app/screens/CharacterSelect.tsx src/app/screens/CharacterSelect.test.tsx` 출력이 비어 있어야 한다.

## Acceptance Criteria
- [ ] 스테이지 선택 → 편성 → 전투 → 결과 → 다음 스테이지 흐름이 동작하고, 진행이 저장된다.
- [ ] 편성 화면에서 3명 선택과 레벨업이 된다.
- [ ] 임시 브리지·`SquadRecordStore`가 사라지고, `CharacterSelect` 두 파일이 `project02`와 같다.
- [ ] 전체 테스트·typecheck·lint·build가 통과한다.

## Validation
- `npx vitest run src/app src/App.test.tsx` — 전부 통과
- `git diff project02 -- src/app/screens/CharacterSelect.tsx src/app/screens/CharacterSelect.test.tsx` — 출력 없음
- `npm test && npm run typecheck && npm run lint && npm run build` — 성공

## Commit Message
```text
feat(squad): add stage select, hero formation and reward results

Plan: 2026-11-28-clone-march-hero-squad
Phase: P02-hero-squad-client
Task: T03-stage-formation-result-flow

- Add stage select and a formation screen with three slots and hero level-ups
- Settle runs into the squad progress store and show rewards, unlocks and the next stage
- Remove the temporary setup bridge, the per-character record store and the CharacterSelect squad variant
```

## Progress
- [x] 구현 완료 (2026-11-28)
- [x] 검증 통과
  - `npx vitest run src/app src/App.test.tsx`: 25 files, 126 tests 통과
  - `npm test`: 77 files, 515 tests 통과. typecheck, lint, build 성공.
  - 메인 청크는 619 → 635 kB로 늘었다. 스테이지·편성 화면과 규칙 모듈이 들어갔고, Phaser는 여전히 별도 청크다.
  - `git diff project02 -- src/app/screens/CharacterSelect.tsx src/app/screens/CharacterSelect.test.tsx`: 출력 없음
- 청사진과 다르게 한 점:
  - 진행 저장소의 편성 타입 이름을 `SquadFormation` → `SquadHeroFormation`으로 바꿨다. 새 화면 컴포넌트 `SquadFormation`과 App에서 이름이 겹치기 때문이다.
  - 모드 선택에서 분신 대행진을 고르면, 저장소를 다시 읽고 가장 높은 해금 스테이지를 기본 선택으로 둔다(이어하기 느낌).
  - 결과 화면 전용 CSS `SquadResultScreen.css`를 추가했다(영웅 얼굴 줄, 보상 배지).
  - 보스 수 표시는 `n === 10 ? 3 : 1` 대신 `getSquadStage(n).course.bosses.length`를 쓴다.
  - `ModeSelect`의 분신 대행진 카드 문구를 "3분 · 보스 3체"에서 "영웅 3명 · 스테이지 10개"로 바꿨다. 1~9 스테이지는 약 1분, 보스 1체라 옛 문구가 틀리게 된다.
  - App 흐름 테스트는 청사진 흐름에 이어 "스테이지 2 결과 → 스테이지 선택 → 모드 선택 → 끝없는 달리기 문구"까지 확인해 러너 회귀를 함께 본다.
- commit: see this task's commit in Git history
