# Task: T03 App Integration and Result

## Status: done

## Goal
플레이어가 실제 앱에서 분신 대행진을 시작하고 끝낼 수 있게 화면 흐름을 연결한다.
- 흐름: 메인 메뉴 → 모드 선택(세 번째 카드) → 캐릭터 선택(squad 변형) → `SquadRunScreen` → 결과 화면 → 다시 출발 / 캐릭터 선택 / 모드 선택
- 클리어 기록은 `browserSquadRecordStore`에 저장한다.
- 기존 러너 흐름과 테스트는 그대로 동작해야 한다.

## Decision Summary
- D01: 모드 선택에 세 번째 카드를 추가한다. `RunnerMode` 타입은 바꾸지 않고, 화면 쪽에서만 `ModeSelectChoice = RunnerMode | 'squad'`로 확장한다.
- D06: 분신 대행진에서는 5명이 모두 선택 가능하다. 러너 스토리 해금(`profile.unlockedCharacterIds`, Toa·Rang)을 적용하지 않도록 squad 변형에는 `profile`을 넘기지 않는다. `CharacterSelect`는 `!profile`이면 `available`만 본다.
- D16-11: 결과 화면은 기존 `result-*` CSS와 `CharacterPreview`의 앞모습 `victory` / `gameOver` 애니메이션을 재사용한다.

## Implementation

### I01. 모드 선택 세 번째 카드

- Related Files:
  - `src/app/screens/ModeSelect.tsx` :: `ModeSelectChoice`(new export), `ModeSelectProps.onSelect`, 세 번째 버튼; modify
  - `src/styles/global.css` :: `.mode-option--squad .mode-option__art`, `.mode-options--three`; modify(`.mode-option--story .mode-option__art` 규칙 바로 아래와 `.mode-options` 규칙 바로 아래에 추가)

#### Details
- ```typescript
  export type ModeSelectChoice = RunnerMode | 'squad';
  export type ModeSelectProps = { onSelect(mode: ModeSelectChoice): void; onBack(): void };
  ```
- 소개 문구를 `기록에 도전하거나, 네 가지 테마의 코스를 완주하거나, 분신 부대를 이끌어 보세요.`로 바꾼다.
- `<div className="mode-options mode-options--three">`로 바꾸고, 기존 두 버튼 뒤에 아래 버튼을 추가한다.
  ```tsx
  <button className="mode-option mode-option--squad" type="button" onClick={() => onSelect('squad')}>
    <span className="mode-option__art" aria-hidden="true"><span className="mode-option__icon">⁂</span><span className="mode-option__art-label">CLONE MARCH</span></span>
    <span className="mode-option__eyebrow">분신 부대 지휘</span>
    <strong>분신 대행진</strong>
    <span className="mode-option__description">게이트로 분신을 늘리고, 몰려오는 그림자를 물리치며 3분 코스를 돌파하세요.</span>
    <span className="mode-option__details"><span>⏱ 3분</span><span>👑 보스 3체</span><b aria-hidden="true">출발하기 →</b></span>
  </button>
  ```
  기존 App 테스트가 `/스토리 스테이지/`, `/끝없는 달리기/`로 버튼을 찾으므로, 새 카드에는 이 단어를 넣지 않는다.
- CSS:
  - `.mode-option--squad .mode-option__art { background: linear-gradient(120deg, #ffe4ec, #e8e4ff 56%, #dff3ff); }`
  - `.mode-options--three { grid-template-columns: repeat(3, minmax(0, 1fr)); }`
  - 760px 이하에서는 기존 `.progression-panel--mode .mode-options { grid-template-columns: minmax(0, 1fr); }`(선택자 우선순위가 더 높음)가 그대로 1열로 만든다. 새 규칙에 `!important`를 쓰지 않는다.

### I02. 캐릭터 선택 squad 변형

- Related Files:
  - `src/app/screens/CharacterSelect.tsx` :: `CharacterSelectProps.variant`(new, optional), 제목·패시브·시작 버튼 분기; modify
  - `src/game/squad/squadPassives.ts` :: `getSquadPassive`; read-only

#### Details
- `variant?: 'runner' | 'squad'`(기본 `'runner'`)를 추가한다.
- squad일 때:
  - `<h1>`: `누구의 분신 부대로 출발할까요?`
  - 패시브 블록: `getSquadPassive(selected.id)`의 `icon`·`name`·`effectLabel`
  - 시작 버튼: `출발하기 <span aria-hidden="true">▶</span>`
- runner일 때는 기존 출력과 완전히 같아야 한다(기존 `CharacterSelect.test.tsx`와 App 테스트가 그대로 통과).

### I03. 결과 화면

- Related Files:
  - `src/app/screens/SquadResultScreen.tsx` :: `SquadResultScreenProps`, `SquadResultScreen`; new
  - `src/app/screens/RunResult.tsx` :: `result-shell`/`result-panel`/`result-character`/`result-details`/`result-stats`/`result-actions` 마크업 참고; read-only
  - `src/app/components/CharacterPreview.tsx` :: `CharacterPreview({ character, selected, animation, playbackRate })`; read-only
  - `src/game/squad/squadFormat.ts` :: `formatSquadTime`(T02에서 생성); read-only(import)

#### Details
- ```typescript
  export type SquadResultScreenProps = {
    result: SquadResult;
    decision: SquadRecordDecision;
    onRetry(): void;
    onChooseCharacter(): void;
    onModeSelect(): void;
  };
  ```
- 결과 화면은 `SquadRunScreen.tsx`(Phaser를 끌어오는 lazy 청크)를 import하지 않는다. 시간 표시는 `src/game/squad/squadFormat.ts`의 `formatSquadTime`만 쓴다.
- 표시:
  - 배지: 승리이고 `decision.isNewBest`면 `NEW BEST`, 승리면 `STAGE CLEAR`, 패배면 `SQUAD DOWN`
  - `<CharacterPreview character={getCharacter(result.characterId)} selected={false} playbackRate={0.6} animation={victory ? 'victory' : 'gameOver'} />`
  - eyebrow `CLONE MARCH`
  - h1: 승리면 `분신 대행진 돌파!`, 패배면 `부대가 전멸했어요`
  - `result-distance`: 승리면 `{remainingUnits}<span>명 생존</span>`, 패배면 `{sectionReached}<span>구간에서 멈춤</span>`
  - 승리이고 새 기록이면 `<p className="record-feedback" role="status">이 캐릭터의 새 최고 기록이에요!</p>`
  - `result-stats`(dl):
    - `플레이 시간` → `formatSquadTime(elapsedMs)`
    - `쓰러뜨린 그림자` → `enemiesDefeated`
    - `쓰러뜨린 보스` → `${bossesDefeated} / 3`
    - `최고 기록` → `decision.best ? \`${best.remainingUnits}명 · ${formatSquadTime(best.clearTimeMs)}\` : '아직 없음'`
  - `result-actions`: `같은 캐릭터로 다시 출발`(`className="selector-confirm"`, onRetry), `캐릭터 선택`(onChooseCharacter), `모드 선택으로`(onModeSelect)

### I04. App 라우팅

- Related Files:
  - `src/App.tsx` :: `AppScreen`, 상태 추가, 효과 2곳, character-select/mode-select 분기, 새 `squad-run`/`squad-result` 분기; modify
  - `src/services/SquadRecordStore.ts` :: `browserSquadRecordStore`, `SquadRecordDecision`; read-only

#### Details
- import:
  - `const SquadRunScreen = lazy(async () => ({ default: (await import('./app/screens/SquadRunScreen')).SquadRunScreen }));`
  - `SquadResultScreen`(정적 import), `browserSquadRecordStore`
  - `SquadResult`, `SquadRecordDecision`, `ModeSelectChoice` 타입
- `type AppScreen`에 `'squad-run' | 'squad-result'`을 추가한다.
- 상태:
  ```typescript
  const [squadSelected, setSquadSelected] = useState(false);
  const [squadRunId, setSquadRunId] = useState(0);
  const squadFinishedRunId = useRef<number | null>(null);
  const [squadFinished, setSquadFinished] = useState<{ result: SquadResult; decision: SquadRecordDecision } | null>(null);
  ```
- 기존 효과 수정(이 두 줄만):
  - 방향키 포커스 이동: `if (screen === 'run' && ...)` → `if ((screen === 'run' || screen === 'squad-run') && ...)`
  - 타이틀 음악: `if (screen !== 'run') browserRunnerMusic.play('title');` → `if (screen !== 'run' && screen !== 'squad-run') browserRunnerMusic.play('title');`
- `startSquadRun(characterId: CharacterId)`: `browserRunnerAudio.unlock(); browserRunnerMusic.unlock(); setSelectedCharacterId(characterId); setSquadFinished(null); setSquadRunId((id) => id + 1); setScreen('squad-run');`
- mode-select 분기: `onSelect={(mode: ModeSelectChoice) => { if (mode === 'squad') setSquadSelected(true); else { setSquadSelected(false); setSelectedMode(mode); } setScreen('character-select'); }}`
- character-select 분기: `variant={squadSelected ? 'squad' : 'runner'}`, `profile={squadSelected ? undefined : profile}`, `onShop={squadSelected ? undefined : () => openShop('character-select')}`. `onConfirm`에서 `squadSelected`면 `startSquadRun(characterId)`, 아니면 기존 로직이다.
- squad-run 분기(`screen === 'run'` 분기 바로 아래):
  ```tsx
  if (screen === 'squad-run') {
    const currentSquadRunId = squadRunId;
    return (
      <Suspense fallback={<main className="run-screen run-screen--loading" role="status">게임을 준비하고 있어요…</main>}>
        <SquadRunScreen key={`squad:${currentSquadRunId}:${selectedCharacterId}`} characterId={selectedCharacterId}
          audioPreferences={audioPreferences} onAudioPreferencesChange={setAudioPreferences}
          onUnlockAudio={() => browserRunnerAudio.unlock()}
          onExit={() => setScreen('menu')}
          onFinish={(result) => {
            if (squadFinishedRunId.current === currentSquadRunId) return;
            squadFinishedRunId.current = currentSquadRunId;
            browserRunnerAudio.playEffect(result.outcome === 'victory' ? 'victory' : 'game-over');
            const decision = browserSquadRecordStore.record(result);
            setSquadFinished({ result, decision });
            setScreen('squad-result');
          }} />
      </Suspense>
    );
  }
  ```
- squad-result 분기: `squadFinished`가 있으면 아래처럼 렌더한다.
  ```tsx
  <SquadResultScreen result={squadFinished.result} decision={squadFinished.decision}
    onRetry={() => startSquadRun(squadFinished.result.characterId)}
    onChooseCharacter={() => setScreen('character-select')}
    onModeSelect={() => setScreen('mode-select')} />
  ```
  `squadFinished`가 없으면 메뉴로 떨어진다(기존 마지막 `return menuWithRecovery`).
- `onModeSelect` 후 러너 카드를 고르면 `setSquadSelected(false)`가 되어 러너 흐름이 된다. 결과 화면의 `캐릭터 선택`은 `squadSelected`가 true인 채로 squad 변형을 연다.

### I05. 테스트

- Related Files:
  - `src/app/screens/ModeSelect.test.tsx`; new
  - `src/app/screens/CharacterSelect.test.tsx` :: squad 변형 케이스 추가; modify
  - `src/app/screens/SquadResultScreen.test.tsx`; new
  - `src/App.test.tsx` :: squad 흐름 케이스와 `SquadRunScreen` mock 추가; modify

#### Details
- ModeSelect:
  - 버튼 3개
  - `분신 대행진` 클릭 → `onSelect('squad')`
  - 기존 두 버튼 → `'endless'`, `'story'`
- CharacterSelect:
  - `variant="squad"` + profile 없음 → 제목 `누구의 분신 부대로 출발할까요?`
  - 5명 버튼이 모두 enabled
  - 기본 선택(Rin) 패시브 `구름 지원군` 표시
  - `출발하기` 클릭 → `onConfirm('player-default')`
  - `variant` 생략 시 기존 제목 `누구와 달려볼까요?`
- SquadResultScreen:
  - 승리 + 새 기록 → `NEW BEST`, `분신 대행진 돌파!`, `42명 생존`, `이 캐릭터의 새 최고 기록이에요!`
  - 패배 → `SQUAD DOWN`, `부대가 전멸했어요`, `2구간에서 멈춤`, 최고 기록 `아직 없음`
  - 버튼 3개 콜백
- App:
  - `vi.mock('./app/screens/SquadRunScreen', ...)`로 `characterId`를 `data-character`에 노출하는 div와, 승리 결과(`remainingUnits 30`, `elapsedMs 179800`, `finishedAtIso '2026-11-27T00:00:00.000Z'`)로 `onFinish`를 부르는 버튼을 렌더한다.
  - 흐름: `.home-start` 클릭 → `.mode-option--squad` 클릭 → `누구의 분신 부대로 출발할까요?` → `출발하기` → (lazy이므로 `findByTestId`) → 완료 버튼 → `분신 대행진 돌파!` → `localStorage.getItem('running-action:squad-records:v1')`에 `"remainingUnits":30` 포함 → `모드 선택으로` → 모드 선택 화면 → `.mode-option--endless` → 러너 제목 `누구와 달려볼까요?`(squad 플래그 해제 확인)
  - 테스트 전후로 `localStorage.removeItem('running-action:squad-records:v1')`

## Acceptance Criteria
- [x] 모드 선택에 카드 3개가 보이고, 분신 대행진 흐름이 결과 화면과 기록 저장까지 이어진다.
- [x] squad 흐름에서 5명이 모두 선택 가능하고, 러너 흐름의 해금 규칙은 그대로다.
- [x] 기존 App·CharacterSelect·RunScreen 테스트를 포함한 전체 테스트가 통과한다.
- [x] `npm run build`의 메인 청크에 Phaser가 새로 들어가지 않는다(`SquadRunScreen`은 lazy, 결과 화면은 `squadFormat.ts`만 import).

## Validation
- `npx vitest run src/app src/App.test.tsx` — 전부 통과
- `npm test` — 전체 통과
- `npm run typecheck && npm run lint && npm run build` — 성공

## Commit Message
```text
feat(squad): wire clone march mode into app flow with results

Plan: 2026-11-27-clone-march-mode
Phase: P03-squad-client
Task: T03-app-integration-and-result

- Add the Clone March card to mode select and a squad variant of character select
- Route squad runs through a lazy SquadRunScreen and a new result screen
- Save clear records to running-action:squad-records:v1
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: see this task's commit in Git history
- 2026-11-27 실행 기록:
  - 새 테스트: ModeSelect 1, CharacterSelect squad 변형 2(squad·기본), SquadResultScreen 3, App Clone March 흐름 1. 전체 72 files 443 tests 통과, typecheck·lint 0 오류.
  - 빌드: Phaser가 RunScreen·SquadRunScreen이 공유하는 지연 청크(번들러가 `CountdownOverlay-*.js`로 이름 붙임, 약 1.17MB)로 분리됐다. 그래서 `RunScreen-*.js`는 1,326KB에서 129KB로 줄었다. 메인 `index-*.js`는 610KB에서 618KB(+8KB, 결과 화면·기록 저장소·모드 카드)이고 Phaser는 들어가지 않았다. `SquadRunScreen-*.js`는 31.5KB다.
  - CharacterSelect squad 변형에서는 `profile`을 넘기지 않아 러너 스토리 해금(Toa·Rang)이 적용되지 않는다(D06). 코인 상점 버튼도 숨긴다.
