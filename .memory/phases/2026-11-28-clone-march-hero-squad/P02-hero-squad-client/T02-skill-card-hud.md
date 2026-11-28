# Task: T02 Skill Card HUD

## Status: done

## Goal
`SquadRunScreen`에 하단 스킬 카드 3장을 추가한다(영웅 얼굴, 스킬 이름, 원형 쿨다운). 탭하거나 키보드 1·2·3을 누르면 스킬을 요청하고, 상단 HUD는 스테이지 번호를 보여 준다. 플레이어가 스킬을 직접 고르는 전투 방식(D03)을 화면에서 완성한다.

## Decision Summary
- D03(탭/1·2·3 발동), D10-10(하단 3장, 일시정지 중 비활성, 카드 탭이 드래그를 시작하지 않음).
- 카드는 캔버스 위의 DOM 버튼이다. `.squad-hud`는 `pointer-events: none`이고 카드 영역만 `auto`라서, 카드 탭은 Phaser 포인터 이벤트로 가지 않는다.

## Implementation

### I01. 화면 컴포넌트

- Related Files:
  - `src/app/screens/SquadRunScreen.tsx` :: 스킬 바, 키보드 1·2·3, 스테이지 HUD, `skill-cast` 효과음; modify
  - `src/app/screens/SquadRunScreen.css` :: `.squad-skills`, `.squad-skill*`; modify
  - `src/game/squad/squadSkills.ts` :: `getSquadSkill`; read-only
  - `src/game/squad/squadStages.ts` :: `getSquadStage`; read-only
  - `src/game/squad/squadAssets.ts` :: `SQUAD_HERO_SHORT_NAMES`; read-only

#### Details
- 상단 가운데 라벨: `` `스테이지 ${hud.stageNumber} · ${section.label}` ``. 스테이지 10은 `` `스테이지 10 · ${hud.section}구간 ${section.label}` ``.
- 스킬 바(`.squad-hud` 밖, `.squad-stage` 안의 형제 요소):
  ```tsx
  <div className="squad-skills" role="group" aria-label="영웅 스킬">
    {hud.skills.map((skill) => {
      const definition = getSquadSkill(skill.characterId);
      const ready = skill.readyInMs <= 0;
      const ratio = 1 - skill.readyInMs / skill.cooldownMs;
      return (
        <button key={skill.slot} type="button" className={`squad-skill${ready ? ' is-ready' : ''}`}
          disabled={!ready || paused || finished}
          aria-label={`${SQUAD_HERO_SHORT_NAMES[skill.characterId]} ${definition.name} ${ready ? '사용 가능' : `${Math.ceil(skill.readyInMs / 1000)}초 후`}`}
          style={{ '--skill-ready': String(ratio) } as React.CSSProperties}
          onClick={() => inputBridge.requestCast(skill.slot)}>
          <img src={`/assets/character/selector-art/roster/${skill.characterId}-face.webp`} alt="" draggable={false} />
          <span className="squad-skill__name">{definition.name}</span>
          {!ready && <span className="squad-skill__cooldown" aria-hidden="true">{Math.ceil(skill.readyInMs / 1000)}</span>}
          <kbd aria-hidden="true">{skill.slot + 1}</kbd>
        </button>
      );
    })}
  </div>
  ```
- 키보드: 기존 keydown 핸들러에 추가한다. `event.code === 'Digit1' | 'Digit2' | 'Digit3'`이고, 일시정지·종료·대화상자가 아니며, 해당 슬롯 `readyInMs <= 0`이면 `inputBridge.requestCast(slot)` 후 `preventDefault()`.
- 효과음: `skill-cast` 이벤트에 `browserRunnerAudio.playEffect('jump')`.
- 초기 HUD는 `createSquadState(setup)`의 스냅샷이다(`skills` 포함).
- CSS:
  - `.squad-skills`: `position: absolute; left: 3cqw; right: 3cqw; bottom: 3cqw; display: grid; grid-template-columns: repeat(3, 1fr); gap: 2.4cqw; pointer-events: auto;`
  - `.squad-skill`: `position: relative; aspect-ratio: 1; border-radius: 22%; border: 2px solid rgb(255 255 255 / 70%); overflow: hidden; background: conic-gradient(rgb(255 216 77 / 85%) calc(var(--skill-ready) * 360deg), rgb(27 35 64 / 70%) 0);`
  - `.squad-skill img`: `position: absolute; inset: 8%; width: 84%; height: 84%; border-radius: 18%; object-fit: cover;`
  - `.squad-skill.is-ready`: 금색 테두리와 `box-shadow: 0 0 0 3px rgb(255 216 77 / 60%)`
  - `.squad-skill:disabled img`: `filter: grayscale(0.6) brightness(0.8)`
  - `.squad-skill__name`: 하단 띠, `font-size: 2.8cqw`
  - `.squad-skill__cooldown`: 가운데 큰 숫자 `font-size: 7cqw`
  - `kbd`: 오른쪽 위 작은 표시 `font-size: 2.4cqw`
  - 모바일에서 카드가 화면 아래 손가락 영역에 오도록 `bottom: 3cqw`

### I02. 테스트

- Related Files:
  - `src/app/screens/SquadRunScreen.test.tsx`; modify

#### Details
- SquadGame mock이 받은 `inputBridge`를 `gameMock.props.inputBridge`로 확인한다.
- 케이스:
  1. HUD에 `skills`가 있는 스냅샷을 넣으면 스킬 버튼 3개가 이름(구름 폭풍 등)과 함께 보인다.
  2. `readyInMs > 0`이면 disabled이고 남은 초를 표시한다.
  3. `readyInMs 0` 버튼을 클릭하면 `inputBridge.read().castSlots`에 그 슬롯이 있다.
  4. 키보드 `Digit2` → 슬롯 1 요청, 일시정지 중에는 무시한다.
  5. 상단 라벨이 `스테이지 4 · 달빛 숲길`이다(스테이지 4 스냅샷).
  6. `skill-cast` 이벤트 → `playEffect('jump')`.
- 기존 11개 케이스(일시정지·회전·종료·결과 전달 등)는 유지하고, 스냅샷 fixture에 `skills`·`stageNumber`를 추가한다.

## Acceptance Criteria
- [ ] 스킬 카드 3장이 쿨다운 링·남은 초와 함께 보이고, 준비되면 탭·1·2·3으로 발동 요청된다.
- [ ] 일시정지·종료 중에는 카드가 비활성이다.
- [ ] 상단 HUD가 스테이지 번호를 보여 준다.
- [ ] 테스트·typecheck·lint가 통과한다.

## Validation
- `npx vitest run src/app/screens/SquadRunScreen.test.tsx` — 전부 통과
- `npm test && npm run typecheck && npm run lint` — 성공

## Commit Message
```text
feat(squad): add tap and keyboard skill cards to the run screen

Plan: 2026-11-28-clone-march-hero-squad
Phase: P02-hero-squad-client
Task: T02-skill-card-hud

- Show three hero skill cards with cooldown rings, seconds left and 1/2/3 hints
- Request casts through the input bridge from taps and number keys
- Label the HUD with the stage number and play a cast sound
```

## Progress
- [x] 구현 완료 (2026-11-28)
- [x] 검증 통과
  - `SquadRunScreen.test.tsx`: 16 tests 통과(스킬·라벨 5개 추가, 기존 라벨 기대값 갱신)
  - `npm test`: 76 files, 517 tests 통과. typecheck, lint 성공.
- 청사진과 다르게 한 점:
  - 카드 폭은 화면 전체를 3등분하지 않고 `repeat(3, 21cqw)` 가운데 정렬로 줄였다. 3등분하면 카드 한 장이 약 160px 높이가 되어 부대 뒷줄(화면 y 약 780~810)을 가린다. 글자도 이름 2.6cqw, 남은 초 6cqw로 줄였다.
  - 카드·키 발동 조건은 `!paused && hud.phase === 'running' && readyInMs <= 0`(`canCast`)이다. `phase` 조건이 카운트다운과 종료를 함께 막는다.
  - 키보드 효과는 `canCast`가 매 렌더 바뀌므로 의존성 배열 없이 매 렌더 다시 등록한다.
  - `SquadScene.publishHud`에 "스킬 준비 상태가 바뀌면 즉시 HUD 전송" 조건을 넣었다. 카드가 최대 250ms 늦게 켜지는 일을 막는다.
- commit: see this task's commit in Git history
