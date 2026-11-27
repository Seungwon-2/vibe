# Current Context

## Active Plan
[분신 대행진 (Clone March) 모드](./plans/2026-11-27-clone-march-mode.md)

## Active Phase
[P02 Squad Simulation](./phases/2026-11-27-clone-march-mode/P02-squad-simulation/phase.md)

## Active Task
[T03 Squad Record Store](./phases/2026-11-27-clone-march-mode/P02-squad-simulation/T03-squad-record-store.md)

## Status
- P01 완료(3/3): 뒷모습 시트 5장 승인, 게임 프레임 85개(`public/assets/character/squad/<id>/`).
- P02-T01 완료: `src/game/squad/`의 타입(`squadTypes.ts`), 상수(`squadConfig.ts`), 패시브(`squadPassives.ts`), 대형(`squadFormation.ts`), 코스(`squadCourse.ts`)와 테스트 16개.
- P02-T02 완료: `squadSimulation.ts`(결정적 고정 스텝 엔진)와 테스트 24개. 3구간 코스 값을 튜닝했다(탐욕 봇 클리어 시 약 600~650명, 최악 봇은 1분에 패배).
- Branch: `namgung`. `project02`에는 커밋·push하지 않는다(push 시 자동 배포).
- 이 포인터는 `namgung` 전용이다. `project02`의 이전 포인터는 팀원의 [Runner Feedback Recovery P03-T04](./phases/2026-11-12-runner-feedback-recovery/P03-runtime-and-release-check/T04-feedback-regression-and-release.md)(미완료)이며, `project02`와 합칠 때 이 파일은 충돌할 수 있다.

## Next Step (IMPORTANT)
P02-T03 청사진을 읽고 `src/services/SquadRecordStore.ts`와 `SquadRecordStore.test.ts`(9개 케이스)를 구현한다. 기존 `PersonalBestStore.ts` 패턴을 따르고 기존 저장소는 수정하지 않는다.
