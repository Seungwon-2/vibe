# Current Context

## Active Plan
[분신 대행진 영웅 부대 업그레이드](./plans/2026-11-28-clone-march-hero-squad.md) — 완료

## Active Phase
없음(P01·P02 모두 완료)

## Active Task
없음

## Status
- 영웅 부대 업그레이드 8개 Task 완료(2026-11-28). 결정은 [D01~D10](./decisions/2026-11-28-clone-march-hero-squad.md)에 있다.
  - P01 규칙: 영웅 3명 + 병사, 스킬 5종, 스테이지 10개와 밸런스, 진행 저장소
  - P02 화면: 영웅 렌더러, 스킬 카드, 스테이지 선택·편성·결과 흐름, 검증·README
- 흐름: 모드 선택 → 스테이지 선택 → 영웅 편성(레벨업) → 전투(스킬 카드) → 결과(보상·다음 스테이지). 진행은 `running-action:squad-progress:v1`에 저장된다.
- 결정 D10과 다른 최종 밸런스(근거는 [P01-T03 Progress](./phases/2026-11-28-clone-march-hero-squad/P01-hero-squad-rules/T03-stages-and-balance.md)):
  - 영웅 탄 80, +20%/Lv
  - 보스 HP 6400×d, 스테이지 10 최종 보스 76000(2026-11-29 후속 조정으로 70000)
  - 필요 레벨: 1~6 Lv1, 7 Lv2, 8 Lv3, 9 Lv4~5, 10 Lv5
- 검증: 516 tests, typecheck·lint·build, 에셋 검사 3종, 스크립트 테스트 13개 통과. 브라우저 16항목 중 15개 통과, 성능은 패널 30Hz 고정으로 부분 확인([P02-T04 Progress](./phases/2026-11-28-clone-march-hero-squad/P02-hero-squad-client/T04-validation-and-handoff.md)).
- 후속 조정(2026-11-29, [결정](./decisions/2026-11-29-clone-march-balance-followups.md)): 히요리 패시브를 "2번 맞힐 때마다 +1"로 약화, 공격 스킬 보스 배율 상향(Lv1 2400/2400/1800), 스테이지 10 최종 보스 70000, 난간을 원근 사각형으로 변경.
- 남은 확인: 효과음·구간 음악 실청, 실기기 60fps 실측(사람이 직접 해야 함).
- 홈 화면 "남궁 - 보너스 게임" 버튼을 추가해 2026-11-28에 배포했다(project02 merge 4d154e0). 이후 팀원 커밋 ecb9a25(타이틀 그림·끝없는 달리기)가 project02에 배포되었고, namgung은 아직 반영 전이다.
- 원격: GitHub `namgung`은 6a07cac(홈 버튼)까지 push됨. 2026-11-29 후속 조정 커밋은 아직 push 전.
- 이 PC는 부하가 높으면 기존 테스트 일부가 기본 5초 제한을 넘겨 실패할 수 있다. `npx vitest run --testTimeout=20000`으로 실제 실패인지 먼저 구분한다.
- Branch: `namgung`. `project02`에는 커밋·push하지 않는다(push 시 자동 배포). 원격 push는 사용자가 요청할 때만 한다.
- 이 포인터는 `namgung` 전용이다. `project02`의 이전 포인터는 팀원의 [Runner Feedback Recovery P03-T04](./phases/2026-11-12-runner-feedback-recovery/P03-runtime-and-release-check/T04-feedback-regression-and-release.md)(미완료)이며, `project02`와 합칠 때 이 파일은 충돌할 수 있다.

## Next Step (IMPORTANT)
새 작업은 `/grill-me`로 결정을 정리한 뒤 `/memory-plan`으로 계획한다. push나 PR은 사용자 확인을 먼저 받는다.
