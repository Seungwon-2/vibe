# Task: T04 Validation and Handoff

## Status: done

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
- [x] 구현 완료 (2026-11-28)
- [x] 검증 통과
- **I01 자동 검증** (수정 반영 후 최종)
  - `npm test`: 77 files, 516 tests 통과
  - `npm run typecheck`, `npm run lint`, `npm run build` 성공. 메인 청크 약 635 kB이고 Phaser는 별도 청크다.
  - `assets:validate`, `assets:squad:check`, `assets:squad-refs:check` exit 0. `test:scripts` 13 pass.
  - CharacterSelect 두 파일의 `git diff project02` 출력 0줄
- **I02 브라우저 점검**: 내장 브라우저, PC 1280×720, 모바일 375×812, 무대 크기 540×960

  | # | 항목 | 결과 |
  | --- | --- | --- |
  | 1 | 스테이지 선택 | 통과. 1만 열림, 코인 0, PC 5열 / 모바일 2열 |
  | 2 | 편성 | 통과. 기본 린·히요리·메리, 빼면 "빈 자리"와 출발 비활성, 다시 넣으면 활성 |
  | 3 | 전투 앞줄 | 수정 후 통과. 처음엔 영웅이 병사 속에 묻혀 구분되지 않았다(아래 수정 1) |
  | 4 | 탄환 | 통과. 린 흰 구름, 히요리 분홍 불꽃, 메리 청록 음표, 토아 보라 |
  | 5 | 스킬 카드 | 통과. 시작 시 절반 충전(9·10·11초), 쿨다운 링·남은 초, `1` 키·카드 탭으로 발동, 구름 폭풍 링 표시. 관통·충격파는 피해(60 ×4, 30 ×6과 8m 밀어내기)로 확인했다. 300~400ms 섬광은 스크린샷 지연으로 못 잡았지만 링과 같은 그리기 코드다. |
  | 6 | 결계·응원 | 수정 후 통과. 결계 분홍 타원은 정상, 응원 음표는 처음에 병사에 가려 안 보였다(수정 2) |
  | 7 | 피해 숫자 | 수정 후 통과. 보스 탄 피해 흰 숫자(790), 스킬 피해 노란 숫자(46). 보스 숫자가 HP 표시와 겹쳤다(수정 3) |
  | 8 | 스테이지 1 클리어 | 통과. FIRST CLEAR, 132명 생존, 코인 +100, 조각 +5 ×3, 스테이지 2 해금 |
  | 9 | 다음 스테이지 | 통과. 스테이지 2가 바로 시작, 새벽 도심 |
  | 10 | 레벨업 | 통과. 린 Lv2, 코인 130→30, 조각 5→3, 다음 비용 200/4, 저장 확인 |
  | 11 | 테마 | 통과. 스테이지 4 숲길(초록 도로), 7 하늘길(하늘색). 점검용 별도 씬 인스턴스로 확인 |
  | 12 | 스테이지 10 | 통과. HUD "스테이지 10 · 1구간 새벽 도심" → 첫 중간 보스 뒤 "2구간 달빛 숲길". 보스 3체는 단위 테스트 |
  | 13 | 패배 | 통과. 조작 없이 스테이지 2에서 SQUAD DOWN, 코인 +30만, 해금·조각 없음 |
  | 14 | 일시정지·회전 | 수정 후 통과. P → "일시 정지", 카드 3장 비활성. 모바일→데스크톱 전환 뒤 회전 안내가 남는 결함이 있었다(수정 4) |
  | 15 | 성능 | 부분 확인. 이번 패널은 게임이 없는 메뉴에서도 30Hz로 고정되어 60fps를 잴 수 없었다. 병사 148명에서 프레임 간격이 33.3ms로 일정했고 long task(>50ms)는 0건이었다. |
  | 16 | 러너 회귀 | 통과. 끝없는 달리기 캐릭터 선택이 "누구와 달려볼까요?", "달리기 시작" |

- **I03 수정 내역** (범위 안 결함)
  1. 영웅 앞줄
     - `HERO_OFFSETS` dz를 1.1/1.4 → 2.0/2.3으로 옮겼다. 병사 해바라기 배치가 +1.25m까지 오기 때문이다.
     - `HERO_SCALE`을 1.3 → 1.6으로 키웠다. 앞줄이 카메라에서 멀어 원근으로 1.3배가 거의 상쇄됐다.
     - 이름표 2.2m, 부대 숫자 2.8m로 올렸다.
     - 발밑에 영웅 색 링(`heroRingArt`, depth 1)을 넣었다.
     - 밸런스 테스트는 그대로 통과했다.
  2. 메리 응원 음표를 병사 위 레이어(`noteArt`, depth 9900)와 머리 위 2.4m로 옮겼다. `effectArt`(9550)가 부대 스프라이트(~9880)보다 아래에 있었다.
  3. 보스 피해 숫자 시작 높이를 4.4 → 5.4m로 올렸다. HP 표시가 4.6m에 있다.
  4. `SquadRunScreen`이 `(pointer: coarse)` 변화도 듣는다. 크기 변화 없이 포인터 종류만 바뀌는 경우(2-in-1 태블릿 모드 해제 등)에 회전 안내가 남지 않는다. 테스트를 1개 추가했다.
  5. 편성·스테이지 선택 패널
     - `global.css`가 컴포넌트 CSS보다 늦게 로드되어 `.progression-panel { align-content: center }`가 이겼다. 넘칠 때 제목이 스크롤 영역 위로 잘렸다.
     - 두 클래스 선택자로 `align-content: safe center`를 적용했다.
     - 편성 화면 요소를 줄여 720p에 맞췄고, 두 화면 하단 버튼을 `position: sticky`로 고정했다.
- **후속 제안**(미구현)
  - 스킬 보스 피해가 보스 HP에 비해 작다(구름 폭풍 Lv1 보스 200 vs 스테이지 1 보스 6400). 체감이 약하면 `bossMultiplier` 상향을 검토한다.
  - 60fps 실측은 실제 기기나 120Hz가 유지되는 브라우저에서 다시 한다.
  - 이미 플레이한 브라우저에는 옛 키 `running-action:squad-records:v1`가 남는다(README에 안내함).
- 점검 후 `running-action:squad-progress:v1`과 옛 키를 지우고, viewport를 데스크톱으로 되돌리고 dev 서버를 껐다.
- commit: see this task's commit in Git history
