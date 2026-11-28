# Task: T03 사용자 확인을 받은 메리 달리기 반영

## Status: done

사용자가 [달리기 후보 v3](review/mary-run-toa-motion/mary-run-review.html)를 확인했다. 12장 반영과 검증 결과는 [반영 확인](review/mary-run-verification.md)에 기록했다.

## Goal

사용자가 확인한 메리 달리기를 기존 게임 경로에서 재생하고, 메리의 다른 동작과 물리 기준의 회귀를 검증한다.

## Decision Summary

- 사용자에게 전달한 최신 후보의 버전과 컷 목록을 확인받은 뒤 반영한다. 의상과 자세가 루프 도중 바뀌어 보이지 않도록 후보 v3는 달리기 12장을 한 세트로 적용한다.
- 기존 URL, 12장·20fps, 발 기준점, 캐릭터 ID와 물리 판정을 사용한다.

## Implementation

### I01. 후보 검증과 기존 에셋 교체

- **Related Files**
  - 이 작업 폴더의 `review/mary-run-toa-motion/mary-run-candidate/manifest.json`과 `review/mary-run-toa-motion/mary-run-candidate/run-NN.png` — 후보 v3 확인용.
  - `public/assets/character/game-motion/tokino-mary/detail/run-NN.png` — 확인을 받은 컷만 교체.
  - `src/game/characters/characterDetailMotion.ts`의 `getCharacterDetailAnimations`, `src/game/runner/runnerDetailMotion.ts`의 `RunnerDetailMotion.update`, `src/game/runner/runnerAnimationConfig.ts`의 `getRunnerAnimationPlayback` — 기존 실행 경로 확인용.
  - `review/mary-run-verification.md` — 반영과 검증 결과 신규 기록.

#### Details

- **Signatures & Types** — 기존 게임 API를 사용한다. URL은 `/assets/character/game-motion/tokino-mary/detail/run-NN.png`, 텍스처 키는 `tokino-mary:detail:run-NN`이다.
- **Data & Schema Fields** — 후보 목록의 `revision`, `frames[].number`, `originalSha256`, `candidateSha256`를 사용한다. 검증 보고서에 확인된 버전, 교체 번호, 자동 검증 결과와 직접 플레이 확인 여부를 기록한다.
- **Execution Flow**
  1. 사용자 확인을 받은 후보 버전과 컷 목록을 대조한다. 후보 v3의 모든 컷을 검증하고, 일부 컷에 대한 수정 요청이 있으면 보정된 12장 비교본에서 다시 연결을 확인한다.
  2. 복사 전에 대상 전체의 현재 해시가 원본 해시와 일치하는지, 후보의 해시와 384×384 투명 PNG 규격이 목록과 일치하는지 검사한다. 차이가 있으면 파일을 덮기 전에 원인을 확인한다.
  3. 해당 파일을 기존 이름으로 복사하고 전체 12장 해시를 대조한다. 적용 컷은 후보 해시와, 나머지는 원본 해시와 일치해야 한다.
  4. 메리를 선택하고 처음 달리기, 5·11번, 12→1 연결을 확인한다. 메리의 점프·슬라이드·피격·승리·실패를 점검한다.
  5. 작업 소유 파일만 선별해 커밋한다. 미커밋 상태인 인수인계 코드와 기반 상세 에셋에 의존해 단독 커밋에서 정상 재생되지 않는 경우 로컬 적용 상태와 커밋에 필요한 선행 작업을 보고한다.

## Acceptance Criteria

- [x] 사용자 확인을 받은 후보만 기존 경로에 연결했다.
- [x] 달리기 12장과 20fps가 유지되고, 반영 버전 및 파일을 확인할 수 있다.
- [x] 자동 검증과 브라우저 제약으로 직접 확인하지 못한 플레이 항목을 기록했다.

## Validation

- `npm.cmd test -- src/game/runner/runnerDetailMotion.test.ts src/game/runner/runnerAnimationConfig.test.ts src/game/runner/runnerPose.test.ts src/game/runner/RunnerScene.test.ts src/app/screens/CharacterSelect.test.tsx src/app/screens/RunResult.test.tsx`
- `npm.cmd test`, `npm.cmd run lint`, `npm.cmd run build`
- 로컬 개발 서버에서 메리를 선택해 12→1 연결, 착지 및 다른 동작의 에셋 표시를 확인한다.

## Commit Message

```text
art(mary): integrate approved run cycle frames

Plan: 2026-11-27-character-motion-proportions
Phase: P01-motion-review
Task: T03-integrate-approved-mary-run
```

## Progress

- [x] 로컬 반영 완료
- [x] 자동 검증 통과
- 별도 커밋은 상세 로더와 기반 에셋의 커밋 이후 가능하다.
