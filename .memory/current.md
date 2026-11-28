# Current Context

## Active Plan
[분신 대행진 영웅 부대 업그레이드](./plans/2026-11-28-clone-march-hero-squad.md)

## Active Phase
[P02 Hero Squad Client](./phases/2026-11-28-clone-march-hero-squad/P02-hero-squad-client/phase.md)

## Active Task
[T04 Validation and Handoff](./phases/2026-11-28-clone-march-hero-squad/P02-hero-squad-client/T04-validation-and-handoff.md)

## Status
- 결정 D01~D10은 [결정 파일](./decisions/2026-11-28-clone-march-hero-squad.md)에 있다. 계획은 P01 규칙 4개 Task, P02 화면 4개 Task다(2026-11-28).
- P01-T01 완료(2026-11-28)
  - 시뮬레이션은 영웅 3명 `SquadRunSetup` 기반이다. 영웅 탄은 게이트를 통과하고, 패시브 3개를 합성하며, 적 명단은 2명이다.
  - 앱은 임시 브리지(`bridgeSquadSetup`, 스테이지 10, Lv1)로 기존 흐름을 유지한다.
  - 씬은 아직 첫 영웅 텍스처 하나로 부대 전체를 그린다(P02-T01에서 교체).
- P01-T02 완료(2026-11-28): 스킬 5종(`squadSkills.ts`)이 `SquadInput.castSlots`로 발동한다. 결계·응원 버프, `skill-cast`/`damage` 이벤트, HUD `skills`가 있다. 화면 카드는 아직 없다(P02-T02).
- P01-T03 완료(2026-11-28)
  - 스테이지 10개(`squadStages.ts`)를 만들었다. 밸런스 때문에 영웅 탄 80, +20%/Lv, 보스 HP 6400×d, 스테이지 10 최종 보스 76000으로 조정했다(D10과 다름, 수치는 T03 Progress).
  - 임시 브리지(스테이지 10 Lv1)로는 이제 최종 보스를 이길 수 없다. P02-T03에서 해소된다.
- P01-T04 완료, P01 Phase 완료(2026-11-28): `squadEconomy.ts`(보상·레벨업 비용)와 `SquadProgressStore`(`running-action:squad-progress:v1`)가 있다. 아직 화면에 연결하지 않았다(P02-T03).
- P02-T01 완료(2026-11-28): 씬이 영웅 3명 앞줄(이름표), 세 영웅 분신이 섞인 병사, 영웅별 탄환, 스킬 효과 5종, 피해 숫자를 그린다. 입력 브리지에 `requestCast`가 있다. 눈으로 하는 확인은 P02-T04에서 한다.
- P02-T02 완료(2026-11-28): 하단 스킬 카드 3장(쿨다운 링·남은 초·탭/1·2·3), HUD 라벨 `스테이지 n · 테마`가 있다.
- P02-T03 완료(2026-11-28)
  - 흐름: 모드 선택 → 스테이지 선택 → 영웅 편성(레벨업) → 전투 → 결과(보상·다음 스테이지). 진행은 `SquadProgressStore`에 저장된다.
  - 임시 브리지·`SquadRecordStore`를 지웠고, CharacterSelect는 `project02` 원본으로 되돌렸다.
- 이전 계획 [분신 대행진 (Clone March) 모드](./plans/2026-11-27-clone-march-mode.md)는 완료되었고 GitHub `namgung`(8e394d4)에 push되어 있다. 후속 제안(Hiyori 패시브 강도, 난간 표현, 음악 실청)은 미구현이다.
- 이 PC는 부하가 높으면 기존 테스트 일부가 기본 5초 제한을 넘겨 실패할 수 있다. `npx vitest run --testTimeout=20000`으로 실제 실패인지 먼저 구분한다.
- Branch: `namgung`. `project02`에는 커밋·push하지 않는다(push 시 자동 배포). 원격 push는 사용자가 요청할 때만 한다.
- 이 포인터는 `namgung` 전용이다. `project02`의 이전 포인터는 팀원의 [Runner Feedback Recovery P03-T04](./phases/2026-11-12-runner-feedback-recovery/P03-runtime-and-release-check/T04-feedback-regression-and-release.md)(미완료)이며, `project02`와 합칠 때 이 파일은 충돌할 수 있다.

## Next Step (IMPORTANT)
P02-T04 청사진을 읽고 자동 검증 명령을 모두 실행한다. 이어서 브라우저 점검 16항목(패널이 보이는지 먼저 확인)과 README 분신 대행진 섹션 갱신을 한다.
