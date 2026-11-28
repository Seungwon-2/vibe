# Task: T04 Validation and Handoff

## Status: pending

## Goal
영웅 부대 업그레이드 전체를 자동 검증과 실제 브라우저 플레이로 확인한다. 범위 안의 결함은 해당 파일에서 고치고, README의 분신 대행진 안내를 새 구조에 맞게 갱신한다. 팀원이 `namgung`에서 바뀐 진행·전투 방식을 바로 이해할 수 있게 하는 것이 목표다.

## Decision Summary
- 기준은 결정 파일 D01~D10이다. 수치 조정은 `SQUAD_STAGE_TUNING`·`SQUAD_CONFIG`·스킬 표·`SQUAD_ECONOMY` 값만 허용하고, 밸런스·경제 테스트를 다시 통과시킨다.
- 브라우저 점검 전에 `tabs_context`로 패널이 보이는지 확인한다. 숨겨지면 화면 갱신이 초당 0~4회로 줄어 실제 속도를 측정할 수 없다(이전 계획 T04에서 확인).

## Implementation

### I01. 자동 검증

#### Details
- 아래를 순서대로 실행하고 결과를 Progress에 기록한다.
  - `npm test`: 부하로 5초 시간 초과가 나면 `npx vitest run --testTimeout=20000`으로 실제 실패와 구분한다.
  - `npm run typecheck`, `npm run lint`
  - `npm run build`: 메인 청크에 Phaser가 없는지 확인한다.
  - `npm run assets:validate`, `npm run assets:squad:check`, `npm run assets:squad-refs:check`, `npm run test:scripts`
  - `git diff project02 -- src/app/screens/CharacterSelect.tsx src/app/screens/CharacterSelect.test.tsx`: 출력 없음

### I02. 브라우저 점검

- Related Files:
  - `.claude/launch.json`(로컬 전용, `.git/info/exclude`에 이미 등록) — `vite-dev` 설정으로 `preview_start`

#### Details
- 모바일(375×812)과 PC(1280×800)에서 확인하고, 항목별 결과를 Progress 표에 적는다.
  | # | 항목 | 기대 |
  | --- | --- | --- |
  | 1 | 모드 선택 → 스테이지 선택 | 1만 열림, 코인 0, 2열(모바일)/5열(PC) |
  | 2 | 편성 | 기본 Rin·Hiyori·Mary, 빼고 넣기, 3명이 아니면 출발 비활성 |
  | 3 | 전투 앞줄 | 영웅 3명 이름표, 병사가 세 영웅 분신으로 섞임 |
  | 4 | 탄환 | 영웅·병사별 소품 탄환 색 |
  | 5 | 스킬 카드 | 시작 시 절반 충전, 쿨다운 링·남은 초, 탭과 1·2·3 발동, 효과 표시 |
  | 6 | 결계·응원 | 지속 효과 표시와 만료 |
  | 7 | 피해 숫자 | 보스·상자·스킬 피해가 노랑/흰색으로 떠오름 |
  | 8 | 스테이지 1 클리어 | 결과에 FIRST CLEAR, 코인 +100, 조각 +5 ×3, 스테이지 2 해금 |
  | 9 | 다음 스테이지 | 스테이지 2가 바로 시작, 테마 유지(도심) |
  | 10 | 레벨업 | 편성 화면에서 Lv2(코인 100, 조각 2 차감), 진행 저장 |
  | 11 | 테마 | 스테이지 4 숲길, 7 하늘길(localStorage로 해금 상태를 만들어 확인 가능) |
  | 12 | 스테이지 10 | 3구간, 보스 3체, HUD "스테이지 10 · n구간" |
  | 13 | 패배 | SQUAD DOWN, 코인 30%만, 해금 없음 |
  | 14 | 일시정지·회전 | 기존과 같음, 일시정지 중 스킬 카드 비활성 |
  | 15 | 성능 | 큰 웨이브에서 끊김 없음(패널이 보일 때 측정) |
  | 16 | 러너 회귀 | 끝없는 달리기·스토리의 캐릭터 선택이 원래 문구(누구와 달려볼까요?) |
- 테스트용 진행 상태는 브라우저 콘솔에서 `localStorage.setItem('running-action:squad-progress:v1', ...)`으로 만들 수 있다. 점검 후 키를 지운다.
- 점검을 마치면 viewport를 데스크톱으로 되돌리고 dev 서버를 끈다.

### I03. 결함 수정 범위

#### Details
- D01~D10과 다른 동작은 해당 Task 파일 안에서 고치고, Progress에 기록한다.
- 새 기능 아이디어(별점, 출석, 뽑기 등)는 구현하지 말고 "후속 제안"에만 적는다.

### I04. README 갱신

- Related Files:
  - `README.md` :: `## 분신 대행진 모드 (namgung)` 섹션; modify

#### Details
- 섹션 내용을 새 구조로 바꾼다(8~12줄):
  - 진입: 모드 선택 → 스테이지 선택(10개, 순차 해금) → 영웅 편성
  - 부대: 영웅 3명 + 세 영웅 분신 병사. 영웅은 쓰러지지 않고, 병사가 0명이면 실패한다.
  - 조작: 드래그·←/→·A/D, 스킬 카드 탭 또는 1·2·3, P 일시정지
  - 스킬 5종 이름과 한 줄 효과
  - 성장: 클리어 보상(별빛 코인·영웅 조각) → 편성 화면에서 레벨업(최대 Lv10)
  - 저장 키 `running-action:squad-progress:v1`과 초기화 명령. 옛 키 `running-action:squad-records:v1`은 더 이상 쓰지 않는다는 문장.
  - 에셋 스크립트 안내는 기존 문장을 유지한다.
- 섹션 밖 README 문장은 고치지 않는다.

## Acceptance Criteria
- [ ] I01 명령이 모두 성공한다.
- [ ] I02 점검표 16항목이 통과로 기록되었거나, 남은 문제가 사유와 함께 기록되었다.
- [ ] README 분신 대행진 섹션이 새 구조를 설명한다.
- [ ] 이 계획의 커밋이 모두 `namgung`에만 있다.

## Validation
- `npm test && npm run typecheck && npm run lint && npm run build`
- `npm run assets:validate && npm run assets:squad:check && npm run test:scripts`
- `git branch --show-current` — `namgung`

## Commit Message
```text
docs(squad): validate hero squad upgrade and refresh README

Plan: 2026-11-28-clone-march-hero-squad
Phase: P02-hero-squad-client
Task: T04-validation-and-handoff

- Record automated checks and the 16-item browser checklist
- Apply in-scope fixes and any recorded tuning changes
- Describe stages, formation, skills and hero growth in the README Clone March section
```

## Progress
- [ ] 구현 완료
- [ ] 검증 통과
- commit: pending
