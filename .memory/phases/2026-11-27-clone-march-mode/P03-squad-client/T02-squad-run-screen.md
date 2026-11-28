# Task: T02 Squad Run Screen

## Status: done

## Goal
`SquadRunScreen` React 화면을 만든다. 세로 9:16 무대에 `SquadGame`을 올리고 아래 요소를 처리한다.
- HUD: 구간, 경과 시간, 부대 수, 강화 레벨, 보스 HP
- 카운트다운
- 일시정지(버튼·P·Esc)와 터치 기기 가로 회전 안내
- 사운드 설정, 종료 확인
- 구간별 음악과 효과음

App(P03-T03)은 이 화면에 `characterId`와 콜백만 넘기면 된다.

## Decision Summary
- D02: 세로 고정. **터치 기기(`pointer: coarse`)가 가로일 때만** 일시정지하고 "세로로 돌려 주세요"를 띄운다. PC(마우스) 가로 창에서는 가운데 세로 영역으로 정상 플레이한다.
- D16-3/4: 구간 음악 `dawn-city` → `moonlit-forest` → `cloud-skyway`, 효과음은 기존 것만 쓴다. D16-10: 이어하기 없음, 나가면 기록 없이 종료.
- 러너 전용 `PauseOverlay`(가로 회전 문구, 설명서 버튼 포함)는 재사용하지 않는다. 대신 같은 전역 CSS 클래스(`runner-overlay`, `runner-overlay--pause`, `runner-pause-card`, `runner-result-actions`, `runner-countdown`)로 새 오버레이를 만든다. 이 클래스들은 `src/styles/global.css`에 있어 추가 import가 필요 없다.

## Implementation

### I01. 화면 컴포넌트

- Related Files:
  - `src/app/screens/SquadRunScreen.tsx` :: `SquadRunScreenProps`, `SquadRunScreen`, `isTouchLandscape`; new
  - `src/game/squad/squadFormat.ts` :: `formatSquadTime` — 결과 화면(T03)도 쓰는 시간 표시 함수. Phaser 청크에 묶이지 않게 화면 파일이 아닌 별도 모듈에 둔다; new
  - `src/app/screens/SquadRunScreen.css` :: 화면 전용 스타일; new
  - `src/game/squad/SquadGame.tsx`, `SquadInput.ts`, `squadSimulation.ts`(`createSquadState`, `getSquadHudSnapshot`), `squadCourse.ts`(`getSquadSection`) — read-only
  - `src/app/components/CountdownOverlay.tsx` :: `CountdownOverlay({ value })`; read-only(재사용)
  - `src/app/components/AudioSettingsDialog.tsx` :: `AudioSettingsDialog({ preferences, onChange, onUnlockAudio, onClose })`; read-only(재사용)
  - `src/audio/RunnerAudioManager.ts` :: `browserRunnerAudio.playEffect(id)`; `src/audio/RunnerMusicManager.ts` :: `browserRunnerMusic.play(id)`, `.pause()`; read-only

#### Details
- **Signatures & Types**:
  ```typescript
  export type SquadRunScreenProps = {
    characterId: CharacterId;
    onFinish(result: SquadResult): void;
    onExit(): void;
    audioPreferences: AudioPreferences;
    onAudioPreferencesChange(preferences: AudioPreferences): void;
    onUnlockAudio(): void;
  };
  export function isTouchLandscape(): boolean;   // matchMedia('(pointer: coarse)') && matchMedia('(orientation: landscape)'); matchMedia 없으면 false
  export function SquadRunScreen(props: SquadRunScreenProps): React.JSX.Element;
  // src/game/squad/squadFormat.ts
  export function formatSquadTime(ms: number): string;   // 179800 → '2:59', 5000 → '0:05' (내림)
  ```
- **State**:
  - `hud: SquadHudSnapshot` 초기값 `getSquadHudSnapshot(createSquadState(characterId))`
  - `countdown: number | null` 초기값 3
  - `userPaused: boolean` false
  - `rotateBlocked: boolean` 초기값 `isTouchLandscape()`
  - `settingsOpen`, `exitConfirmation`: false
  - `inputBridge`: `useState(() => new SquadInputBridge())`
  - `lastHitSoundAt`: ref 0
- 파생 값: `paused = userPaused || rotateBlocked || settingsOpen || exitConfirmation`.
- **Execution Flow / Logic**:
  1. 방향: `resize`, `orientationchange`, `matchMedia('(orientation: landscape)')` change 때 `setRotateBlocked(isTouchLandscape())`. 정리 시 리스너 제거와 `inputBridge.clear()`.
  2. 음악: `useEffect([hud.section, paused, hud.phase])`. `paused || hud.phase === 'victory' || hud.phase === 'defeat'`이면 `browserRunnerMusic.pause()`, 아니면 `browserRunnerMusic.play(getSquadSection(hud.section).biomeId)`.
  3. 단축키(window keydown, `event.repeat`·편집 가능 요소 무시. `RunScreen`의 `isEditableTarget`과 같은 로직을 이 파일에 둔다):
     - `Escape`: 종료 확인 열림 → 닫기. 설정 열림 → 닫기. `userPaused` → 해제(rotateBlocked가 아닐 때). 진행 중(`hud.phase === 'running'`) → 일시정지.
     - `P`/`KeyP`: 오버레이가 없을 때 진행 중이면 일시정지, 일시정지 중이고 rotateBlocked가 아니면 재개.
  4. 이벤트 → 효과음(`handleEvent`):
     - `gate-passed` → `'gate'`
     - `units-lost`이고 `count > 0` → 마지막 재생 후 120ms가 지났을 때만 `'hit'`
     - `crate-broken` → `'time-pickup'`
     - `boss-defeated`이고 `kind === 'mid'` → `'double-jump'`
     - 최종 승리·패배 효과음은 App이 `onFinish`에서 재생한다(러너와 같은 방식).
  5. `onCountdown(v)` → `setCountdown(v > 0 ? v : null)`.
  6. `onFinished(result)` → `props.onFinish(result)`.
- **Markup**(클래스 이름 고정):
  ```tsx
  <main className="squad-screen" aria-label={`${character.displayName} 분신 대행진`}>
    <div className="squad-stage" role="region" aria-label="분신 대행진 게임 화면">
      <SquadGame ... paused={paused} />
      <div className="squad-hud">
        <div className="squad-hud__top">
          <button type="button" className="squad-hud__pause" aria-label="일시정지" onClick={pause}>Ⅱ</button>
          <span className="squad-hud__section">{hud.section}구간 · {getSquadSection(hud.section).label}</span>
          <span className="squad-hud__time" aria-label="경과 시간">{formatSquadTime(hud.elapsedMs)}</span>
        </div>
        <div className="squad-hud__units" aria-live="polite">부대 <strong>{hud.units}</strong></div>
        <ul className="squad-hud__upgrades" aria-label="강화 단계">
          <li>연사 Lv{hud.upgrades.fireRate}</li><li>공격 Lv{hud.upgrades.damage}</li><li>발사 Lv{hud.upgrades.multishot}</li>
        </ul>
        {hud.boss && <div className="squad-hud__boss" role="status">
          <span>{hud.boss.kind === 'final' ? '최종 보스' : '중간 보스'}</span>
          <span className="squad-hud__boss-bar"><span style={{ width: `${Math.max(0, hud.boss.hp / hud.boss.maxHp) * 100}%` }} /></span>
          <strong>{hud.boss.hp}</strong>
        </div>}
      </div>
      {countdown !== null && <CountdownOverlay value={countdown} />}
      {/* pause / rotate overlay, AudioSettingsDialog, exit confirm — 아래 */}
    </div>
  </main>
  ```
  - 일시정지 오버레이(`userPaused || rotateBlocked`이고 다른 대화상자가 없을 때): `<div className="runner-overlay runner-overlay--pause" role="dialog" aria-modal="true" aria-labelledby="squad-pause-title"><div className="runner-pause-card">`
    - rotateBlocked면 제목 `화면을 세로로 돌려 주세요`, 문구 `세로 화면으로 바꾸면 계속할 수 있어요.`
    - 아니면 제목 `일시 정지`, 문구 `잠시 쉬었다가 계속할 수 있어요.`
    - 버튼(`runner-result-actions`): `계속하기`(rotateBlocked면 disabled, 열릴 때 포커스), `사운드 설정`(rotateBlocked면 disabled, `onUnlockAudio()` 후 `setSettingsOpen(true)`), `나가기`(`setExitConfirmation(true)`)
  - `settingsOpen`이면 `<AudioSettingsDialog preferences onChange={onAudioPreferencesChange} onUnlockAudio onClose={() => setSettingsOpen(false)} />`
  - 종료 확인: `<div className="runner-overlay runner-overlay--confirm" role="alertdialog" aria-modal="true" aria-labelledby="squad-exit-title"><div className="runner-pause-card">`
    - 제목 `이번 판을 종료할까요?`
    - 문구 `분신 대행진은 이어하기가 없어서, 지금 나가면 기록이 남지 않아요.`
    - 버튼 `종료하고 메뉴로`(onExit, 열릴 때 포커스), `계속 플레이하기`(닫기)

### I02. 스타일

- Related Files:
  - `src/app/screens/SquadRunScreen.css`; new

#### Details
- `.squad-screen`: `position: fixed; inset: 0; display: grid; place-items: center; background: radial-gradient(circle at 50% 30%, #3a3f74, #141a33 70%); overflow: hidden;`
- `.squad-stage`: `position: relative; height: min(100dvh, calc(100vw * 16 / 9)); aspect-ratio: 9 / 16; container-type: inline-size; overflow: hidden; border-radius: clamp(0px, 2cqw, 18px); box-shadow: 0 20px 60px rgb(0 0 0 / 35%);`
- `.squad-game`, `.squad-game__canvas`: `position: absolute; inset: 0;`. `.squad-game__canvas canvas { display: block; touch-action: none; }`
- `.squad-hud`: `position: absolute; inset: 0; pointer-events: none; padding: 3cqw; display: grid; align-content: start; gap: 2cqw; color: #fff; text-shadow: 0 2px 6px rgb(20 26 51 / 70%);`
- `.squad-hud__top`: 3열 grid(`auto 1fr auto`), 가운데 정렬
- `.squad-hud__pause`: `pointer-events: auto; width: 10cqw; height: 10cqw; min-width: 40px; min-height: 40px; border-radius: 50%;` 반투명 흰 배경
- `.squad-hud__units strong`: `font-size: 9cqw;`
- `.squad-hud__upgrades`: 가로 flex, `list-style: none; margin: 0; padding: 0; gap: 2cqw; font-size: 3.4cqw;`
- `.squad-hud__boss-bar`: 높이 2cqw, 둥근 막대. 내부 span은 `#ff4d5e`
- 오버레이 클래스는 전역 CSS를 그대로 쓴다. `.squad-stage .runner-overlay`가 무대 안을 덮도록 `position: absolute; inset: 0;`만 보강한다(전역 정의가 이미 absolute면 생략).

### I03. 테스트

- Related Files:
  - `src/app/screens/SquadRunScreen.test.tsx`; new
  - `src/app/screens/RunScreen.test.tsx` :: `vi.mock('../../game/runner/RunnerGame', ...)`, 오디오 mock 패턴; read-only

#### Details
- mock:
  - `vi.mock('../../game/squad/SquadGame', ...)`: `paused`를 `data-paused`로 노출하는 div를 렌더한다. 버튼 4개로 `onCountdown(0)`, `onHud({...running snapshot with units 23, section 2, boss {kind:'final',hp:1200,maxHp:2500}})`, `onEvent({type:'gate-passed',...})`, `onFinished(result)`을 호출한다.
  - `RunnerAudioManager`·`RunnerMusicManager`는 `vi.hoisted` mock.
  - `window.matchMedia`는 테스트마다 `(query) => ({ matches: query.includes('coarse') ? coarse : query.includes('landscape') ? landscape : false, addEventListener: vi.fn(), removeEventListener: vi.fn() })`로 설정한다.
- 케이스:
  1. 초기 렌더에 카운트다운 `3`이 보이고, `onCountdown(0)` 후 사라진다.
  2. HUD mock 후 `부대 23`, `2구간 · 달빛 숲길`, `최종 보스`, `1200`이 보인다. 음악 `play('moonlit-forest')`가 호출된다.
  3. 일시정지 버튼 → 오버레이 `일시 정지`, `data-paused="true"`, 음악 `pause`. `계속하기` → 해제.
  4. `P` 키로 일시정지·재개. `Escape`로 일시정지.
  5. `coarse && landscape`이면 `화면을 세로로 돌려 주세요`, `계속하기` disabled, `data-paused="true"`.
  6. 마우스(`coarse=false`) && landscape → 회전 안내 없음, `data-paused="false"`.
  7. `gate-passed` 이벤트 → `playEffect('gate')`. 120ms 안의 연속 `units-lost`는 `hit` 1회만.
  8. `나가기` → 확인 대화상자 → `종료하고 메뉴로` → `onExit` 1회.
  9. `onFinished` → `onFinish`가 같은 result로 1회 호출된다.
  10. `formatSquadTime(179800) === '2:59'`, `(5000) === '0:05'`, `(0) === '0:00'`.

## Acceptance Criteria
- [x] 10개 테스트 케이스가 통과한다.
- [x] 터치 가로에서만 회전 안내가 뜨고, PC 가로 창에서는 플레이가 멈추지 않는다.
- [x] `RunScreen.tsx`와 `PauseOverlay.tsx`는 수정하지 않았다.

## Validation
- `npx vitest run src/app/screens/SquadRunScreen.test.tsx` — 전부 통과
- `npm run typecheck && npm run lint` — 오류 0
- `npm test` — 전체 통과

## Commit Message
```text
feat(squad): add portrait clone march run screen with HUD

Plan: 2026-11-27-clone-march-mode
Phase: P03-squad-client
Task: T02-squad-run-screen

- Add 9:16 stage hosting SquadGame with section, timer, units, upgrades and boss HUD
- Pause via button, P and Escape; block only touch-landscape with a rotate prompt
- Route section music and existing sound effects; confirm exit without saving
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: see this task's commit in Git history
- 2026-11-27 실행 기록:
  - `isTouchLandscape`는 export하지 않고 파일 내부 함수로 두었다. 컴포넌트 파일에서 함수를 export하면 `react-refresh/only-export-components` 경고가 나고, 기존 `RunScreen`의 `isPortrait`도 내부 함수다. 테스트는 `window.matchMedia` mock으로 동작을 검증한다.
  - 테스트 10개 통과(`SquadGame`은 props를 잡는 mock). 전체 70 files 436 tests 통과, typecheck·lint 0 오류. `RunScreen.tsx`·`PauseOverlay.tsx` diff 없음.
