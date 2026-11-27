# Current Context

## Active Plan
[분신 대행진 (Clone March) 모드](./plans/2026-11-27-clone-march-mode.md)

## Active Phase
[P03 Squad Client](./phases/2026-11-27-clone-march-mode/P03-squad-client/phase.md)

## Active Task
[T04 Validation and Handoff](./phases/2026-11-27-clone-march-mode/P03-squad-client/T04-validation-and-handoff.md)

## Status
- P01 완료(3/3): 뒷모습 시트 5장 승인, 게임 프레임 85개(`public/assets/character/squad/<id>/`).
- P02 완료(3/3): `src/game/squad/` 규칙·코스·시뮬레이션(테스트 40개), `src/services/SquadRecordStore.ts`(테스트 10개). 전체 416 tests 통과.
- P03-T01 완료: 투영·에셋·입력·`SquadScene`·`SquadGame`(테스트 10개).
- P03-T02 완료: `SquadRunScreen`(세로 무대·HUD·일시정지·회전 안내·음악, 테스트 10개).
- P03-T03 완료: 모드 선택 3번째 카드, 캐릭터 선택 squad 변형, `SquadResultScreen`, App 라우팅·기록 저장(전체 443 tests).
- Branch: `namgung`. `project02`에는 커밋·push하지 않는다(push 시 자동 배포).
- 이 포인터는 `namgung` 전용이다. `project02`의 이전 포인터는 팀원의 [Runner Feedback Recovery P03-T04](./phases/2026-11-12-runner-feedback-recovery/P03-runtime-and-release-check/T04-feedback-regression-and-release.md)(미완료)이며, `project02`와 합칠 때 이 파일은 충돌할 수 있다.

## Next Step (IMPORTANT)
P03-T04 청사진을 읽고 자동 검증 7개, 브라우저 실제 플레이 16항목 점검, README 분신 대행진 섹션과 러너 패시브 설명 동기화를 진행한다.
