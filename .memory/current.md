# Current Context

## Active Plan
[분신 대행진 (Clone March) 모드](./plans/2026-11-27-clone-march-mode.md)

## Active Phase
[P02 Squad Simulation](./phases/2026-11-27-clone-march-mode/P02-squad-simulation/phase.md)

## Active Task
[T01 Squad Model and Course](./phases/2026-11-27-clone-march-mode/P02-squad-simulation/T01-squad-model-and-course.md)

## Status
- P01 완료(3/3): 생성 키트, 뒷모습 시트 5장 승인(Toa 2A), 게임 프레임 85개(`public/assets/character/squad/<id>/back-{run,attack}-01..08.webp`, `back-idle-01.webp`) 추출과 `assets:squad:check`.
- 프레임 규격: 384×384, 발 기준선 y=360(pivot 192,360), 정지 프레임은 달리기 높이 중앙값에 맞춤.
- Branch: `namgung`. `project02`에는 커밋·push하지 않는다(push 시 자동 배포).
- 이 포인터는 `namgung` 전용이다. `project02`의 이전 포인터는 팀원의 [Runner Feedback Recovery P03-T04](./phases/2026-11-12-runner-feedback-recovery/P03-runtime-and-release-check/T04-feedback-regression-and-release.md)(미완료)이며, `project02`와 합칠 때 이 파일은 충돌할 수 있다.

## Next Step (IMPORTANT)
P02-T01 청사진을 읽고 `src/game/squad/`에 `squadTypes.ts`, `squadConfig.ts`, `squadPassives.ts`, `squadFormation.ts`, `squadCourse.ts`와 테스트 3개를 구현한다. 검증은 `npx vitest run src/game/squad`, `npm run typecheck`, `npm run lint`, `npm test`.
