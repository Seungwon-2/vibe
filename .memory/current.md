# Current Context

## Active Plan
[분신 대행진 (Clone March) 모드](./plans/2026-11-27-clone-march-mode.md)

## Active Phase
[P02 Squad Simulation](./phases/2026-11-27-clone-march-mode/P02-squad-simulation/phase.md)

## Active Task
[T02 Squad Simulation Engine](./phases/2026-11-27-clone-march-mode/P02-squad-simulation/T02-squad-simulation-engine.md)

## Status
- P01 완료(3/3): 뒷모습 시트 5장 승인, 게임 프레임 85개(`public/assets/character/squad/<id>/`).
- P02-T01 완료: `src/game/squad/`의 타입(`squadTypes.ts`), 상수(`squadConfig.ts`), 패시브(`squadPassives.ts`), 대형(`squadFormation.ts`), 코스(`squadCourse.ts`)와 테스트 16개.
- Branch: `namgung`. `project02`에는 커밋·push하지 않는다(push 시 자동 배포).
- 이 포인터는 `namgung` 전용이다. `project02`의 이전 포인터는 팀원의 [Runner Feedback Recovery P03-T04](./phases/2026-11-12-runner-feedback-recovery/P03-runtime-and-release-check/T04-feedback-regression-and-release.md)(미완료)이며, `project02`와 합칠 때 이 파일은 충돌할 수 있다.

## Next Step (IMPORTANT)
P02-T02 청사진을 읽고 `src/game/squad/squadSimulation.ts`(`createSquadState`, `advanceSquad` 등)와 `squadSimulation.test.ts`(규칙 15개 + 밸런스 봇)를 구현한다. 밸런스 봇 테스트가 실패하면 규칙이 아니라 `SQUAD_CONFIG`/`SQUAD_COURSE` 값만 조정하고, 변경값을 T02 Progress와 T01 데이터 표에 기록한다.
