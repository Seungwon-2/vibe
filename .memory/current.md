# Current Context

## Active Plan
[분신 대행진 (Clone March) 모드](./plans/2026-11-27-clone-march-mode.md)

## Active Phase
[P01 Back-View Art](./phases/2026-11-27-clone-march-mode/P01-back-view-art/phase.md)

## Active Task
[T02 Sheet Approval Gate](./phases/2026-11-27-clone-march-mode/P01-back-view-art/T02-sheet-approval-gate.md)

## Status
- P01-T01 완료: 시트 레이아웃 계약(`scripts/squad-back-sheet-layout.mjs`), 참조 패널 5장, 생성 가이드(`docs/squad-back-sheet-guide.md`), `npm run test:scripts` 추가.
- T02는 **사용자 작업이 먼저 필요한 관문**이다. 사용자가 가이드대로 ChatGPT에서 5장을 생성해 `assets/character/reference/squad/<slug>-back-motion.png`로 저장해야 시작할 수 있다.
- Branch: `namgung`. `project02`에는 커밋·push하지 않는다(push 시 자동 배포).
- 이 포인터는 `namgung` 전용이다. `project02`의 이전 포인터는 팀원의 [Runner Feedback Recovery P03-T04](./phases/2026-11-12-runner-feedback-recovery/P03-runtime-and-release-check/T04-feedback-regression-and-release.md)(미완료)이며, `project02`와 합칠 때 이 파일은 충돌할 수 있다.

## Next Step (IMPORTANT)
T02 청사진을 읽고 `assets/character/reference/squad/`에 `*-back-motion.png` 5장이 있는지부터 확인한다. 없으면 없는 캐릭터와 `docs/squad-back-sheet-guide.md`를 안내하고 멈춘다. 모두 있으면 규격 검사 → 시각 검토 → 사용자 승인 기록 순서로 진행한다.
