# Task: T04 Validation and Handoff

## Status: done

## Goal
분신 대행진 전체를 자동 검증과 실제 브라우저 플레이로 확인한다. 발견한 결함은 이 계획 범위 안에서만 고친다. 팀원이 `namgung` branch를 볼 때 이 모드를 이해할 수 있게 README에 짧은 안내를 추가한다.

## Decision Summary
- 확인 기준은 결정 파일 D01~D16이다. 수치 조정은 `SQUAD_CONFIG`와 `SQUAD_COURSE` 값만 허용하고, 조정 내역을 기록한다.
- 배포하지 않는다. `project02`에 push하지 않는다(자동 배포 트리거). 원격 push는 사용자가 요청할 때만 한다.

## Implementation

### I01. 자동 검증

- Related Files:
  - `package.json` :: 기존 및 새 스크립트; read-only

#### Details
- 아래를 순서대로 실행하고 결과(통과 수, 실패 메시지)를 Progress에 기록한다.
  1. `npm test`
  2. `npm run typecheck`
  3. `npm run lint`
  4. `npm run build`: 메인 청크(`dist/assets/index-*.js`) 크기가 작업 전(약 610KB)보다 크게 늘지 않았는지 본다. Phaser가 메인 청크로 들어갔다면 import 경로를 고친다.
  5. `npm run assets:validate`(기존 러너 에셋)
  6. `npm run assets:squad:check`, `npm run assets:squad-refs:check`
  7. `npm run test:scripts`(P01-T01에서 추가, `scripts/*.test.mjs` 전체)

### I02. 브라우저 실제 플레이 점검

- Related Files:
  - `.claude/launch.json` — 없으면 `{ "version": "0.0.1", "configurations": [{ "name": "vite-dev", "runtimeExecutable": "npm", "runtimeArgs": ["run", "dev"], "port": 5173 }] }`로 만든다. 이 파일은 `.git/info/exclude`에 추가해서 커밋하지 않는다; new(로컬 전용)

#### Details
- 내장 브라우저에서 `http://localhost:5173/`을 연다. 모바일 프리셋(375×812)과 데스크톱 두 크기로 아래를 확인하고, 항목별 결과(통과/문제+스크린샷 설명)를 Progress에 표로 기록한다.
  | # | 확인 항목 | 기대 |
  | --- | --- | --- |
  | 1 | 모드 선택 | 카드 3개, 모바일 1열·데스크톱 3열, 스크롤 없이 보임 |
  | 2 | 캐릭터 선택(squad) | 제목·패시브·출발하기, 5명 모두 선택 가능 |
  | 3 | 카운트다운 | 3·2·1 후 시작, 부대는 뒷모습 정지 프레임 |
  | 4 | 원근 | 도로가 멀수록 좁아지고, 점선이 흘러가며, 부대가 화면 아래쪽 약 80%에 위치 |
  | 5 | 이동 | 드래그·←/→/A/D로 좌우 이동, 도로 밖으로 나가지 않음 |
  | 6 | 사격 | 대상이 있으면 공격 모션과 캐릭터별 탄환, 없으면 달리기 모션 |
  | 7 | 게이트 | 맞힐 때마다 숫자 상승(Hiyori +2), 통과 시 부대 수 변화와 효과음 |
  | 8 | 적 | 그림자 분신이 다가와 닿으면 부대 감소와 연기 |
  | 9 | 상자 | 부수면 HUD 강화 레벨 상승 |
  | 10 | 보스 | 약 1:00, 2:00, 3:00에 등장, HUD 보스 HP 막대, 정산 규칙 |
  | 11 | 구간 | 1분마다 도로 색과 음악 변경 |
  | 12 | 결과 | 승리 VICTORY / 패배 CRY 모션, 기록 표시, 다시 출발 |
  | 13 | 일시정지 | 버튼·P·Esc, 사운드 설정, 나가기 확인 |
  | 14 | 회전 | 모바일 프리셋 가로(812×375)에서 회전 안내, 데스크톱 가로 창에서는 정상 플레이 |
  | 15 | 성능 | 3구간 대규모 웨이브에서 눈에 띄는 끊김 없음(`requestAnimationFrame` 기준 대략 50fps 이상을 콘솔로 측정) |
  | 16 | 러너 회귀 | 끝없는 달리기·스토리 스테이지가 기존처럼 시작되고 가로 화면 규칙 유지 |
- 3분 전체 플레이를 최소 1회(Rin) 끝까지 한다. 나머지 4명은 시작 후 1구간 보스까지 확인한다.
- 점검을 마치면 브라우저 크기를 데스크톱 프리셋으로 되돌리고 dev 서버를 끈다.

### I03. 결함 수정 범위

#### Details
- D01~D16과 다른 동작은 해당 Task의 파일 안에서 고치고, 고친 내용과 이유를 Progress에 적는다.
- 밸런스(너무 쉽거나 어려움)는 `SQUAD_CONFIG`/`SQUAD_COURSE` 값만 조정하고, `npx vitest run src/game/squad`의 밸런스 봇 테스트를 다시 통과시킨다.
- 새 기능 아이디어(예: 새 효과음, 서버 랭킹, 추가 스테이지)는 구현하지 말고 Progress의 "후속 제안"에만 적는다.

### I04. README 안내

- Related Files:
  - `README.md` :: `## 분신 대행진 모드 (namgung)` 섹션을 `## 조작` 위에 추가; modify

#### Details
- 5~10줄 분량으로 아래 내용을 적는다.
  - 진입 경로: 모드 선택의 세 번째 카드
  - 세로 화면 기준, 3분 3구간과 보스 3체
  - 조작: 드래그 / ← → / A D, P 일시정지
  - 게이트 규칙(+/−/×, 쏘면 숫자 상승)과 강화 상자
  - 기록 저장 키 `running-action:squad-records:v1`과 초기화 명령 `localStorage.removeItem('running-action:squad-records:v1');`
  - 에셋 재생성: `npm run assets:squad` / `npm run assets:squad:check`, 시트 가이드 `docs/squad-back-sheet-guide.md`
- 기존 README 문장은 I05에서 지정한 패시브 관련 줄 외에는 고치지 않는다.

### I05. README 러너 패시브 설명을 코드와 일치시키기

- Related Files:
  - `README.md` :: `## 런 규칙`의 34·36행, 패시브 표(42~48행), 50행 선택 가능 문장; modify
  - `src/game/characters/characterAbilities.ts` :: `CHARACTER_PASSIVES`, `CHARACTER_PASSIVE_BY_ID`; read-only(출처)
  - `src/services/LocalPlayerProfileStore.ts` :: `STARTER_CHARACTER_IDS`(`player-default`, `hanayo-hiyori`, `tokino-mary`); read-only(출처)
  - `src/app/screens/CharacterSelect.tsx` :: `UNLOCK_STAGES`(Toa `수정 광산`, Rang `구름 위 하늘길`); read-only(출처)

#### Details
- 배경: README의 패시브 설명은 초기 버전 내용이라 현재 코드와 다르다(2026-11-27 계획 중 발견, 사용자 승인으로 범위에 추가). 아래 교체 전에 출처 파일의 값이 그대로인지 다시 확인하고, 다르면 **코드 값을 기준으로** 쓴다. 코드는 고치지 않는다.
- 교체 내용(행 번호는 2026-11-27 기준이고, 문장으로 찾는다):
  1. `- 시간 아이템은 3초를 추가합니다. Aokumo Rin은 패시브로 1초를 더 얻습니다.` → `- 시간 아이템은 3초를 추가합니다.`(`RUNNER_CONFIG.timePickupMs: 3_000` 확인)
  2. `- 장애물 충돌은 5초를 차감하고 기본 1.2초 동안 피격·보호 상태가 됩니다. Tokino Mary는 여기에 250ms가 더해져 총 1.45초 동안 보호됩니다.` → 첫 문장만 남긴다(`collisionPenaltyMs: 5_000`, `protectionMs: 1_200` 확인).
  3. 패시브 표를 아래로 교체한다(머리글 `| 캐릭터 | 패시브 | 효과 |`).
     | 캐릭터 | 패시브 | 효과 |
     | --- | --- | --- |
     | Aokumo Rin | 질주의 메이드 | 기본 달리기 속도 +5% |
     | Shizuki Toa | 고스트 슬라이드 | 슬라이드 시작 0.25초 충돌 1회 무효 · 대기 20초 |
     | Cogane Rang | 호랑이 탄력 | 2단 점프 높이 +12% |
     | Hanayo Hiyori | 벚꽃 수호 | 충돌·낭떠러지 방어 2회 |
     | Tokino Mary | 음표의 이끌림 | 코인·시간 아이템 150px 자석 흡인 |
  4. `현재 캐릭터 선택창에서는 Rin, Hiyori, Mary를 선택할 수 있습니다. Toa와 Rang은 대응 스프라이트 준비 전까지 비활성 상태로 표시됩니다.` → `러너 모드에서는 Rin, Hiyori, Mary를 처음부터 선택할 수 있습니다. Toa는 스토리 "수정 광산", Rang은 "구름 위 하늘길"을 완주하면 해금됩니다. 분신 대행진 모드에서는 다섯 명 모두 바로 선택할 수 있습니다.`
- 이 네 곳 외의 README 문장(예: 끝없는 달리기 충돌 패널티 단계)은 고치지 않는다. 다른 불일치를 발견하면 Progress의 "후속 제안"에만 적는다.

## Acceptance Criteria
- [x] I01의 7개 명령이 모두 성공한다.
- [x] I02 점검표 16항목이 모두 통과로 기록되었거나, 남은 문제가 사유와 함께 기록되었다.
- [x] README에 분신 대행진 섹션이 있다.
- [x] README의 러너 패시브 설명 4곳이 `characterAbilities.ts`·해금 규칙과 일치하고, 그 외 README 문장은 바뀌지 않았다.
- [x] `git log`의 이 계획 커밋이 모두 `namgung`에만 있다.

## Validation
- `npm test && npm run typecheck && npm run lint && npm run build`
- `npm run assets:validate && npm run assets:squad:check && npm run assets:squad-refs:check`
- `git branch --show-current` — `namgung`

## Commit Message
```text
docs(squad): validate clone march mode and add README guide

Plan: 2026-11-27-clone-march-mode
Phase: P03-squad-client
Task: T04-validation-and-handoff

- Record automated checks and the 16-item browser play checklist
- Apply in-scope fixes and any recorded balance value changes
- Document the Clone March mode, controls, records and asset scripts in README
- Sync README runner passive descriptions and unlock notes with characterAbilities.ts
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: see this task's commit in Git history
- 2026-11-28 실행 기록:
  - I01 자동 검증 7개: `npm test` 445 passed, typecheck·lint 0 오류, build 성공(메인 `index-*.js` 618.41KB, Phaser 미포함), `assets:validate`·`assets:squad:check`·`assets:squad-refs:check` exit 0, `test:scripts` 13 passed.
  - I02 브라우저 점검(내장 브라우저, 모바일 375×812·PC 1280×800 에뮬레이션):
    | # | 항목 | 결과 |
    | --- | --- | --- |
    | 1 | 모드 선택 | PC 폭에서 3열, 스크롤 없음. **모바일 375px에서는 카드 제목이 한 글자씩 세로로 깨짐.** 새 카드와 클래스를 빼도 같아서 기존 결함으로 판단, 범위 밖이라 미수정(후속 제안) |
    | 2 | 캐릭터 선택(squad) | 통과. 5명 선택 가능, 구름 지원군 패시브, 출발하기 |
    | 3 | 카운트다운 | 통과. 3초 후 시작, 정지 프레임 |
    | 4 | 원근 | 수정 후 통과(아래 수정 2) |
    | 5 | 이동 | 키보드 ←/→ 통과. 드래그는 사용자가 직접 클릭해 플레이하는 중 동작을 확인했고, 정밀 측정은 하지 않음 |
    | 6 | 사격 | 통과. Rin 구름탄 표시 |
    | 7 | 게이트 | 통과. 쏘면 숫자 상승(+5→+12, −8→+2, −12→−5), 통과 시 부대 수 변화 |
    | 8 | 적 | 통과. 그림자 웨이브 표시와 처치(320 처치) |
    | 9 | 상자 | 통과. HUD 공격 Lv·연사 Lv·발사 Lv 상승 |
    | 10 | 보스 | 통과. 0:51 중간 보스 HUD 250, 2:51 최종 보스 8000, 3/3 처치 |
    | 11 | 구간 | 통과. 1:0x 달빛 숲길, 2:03 구름 위 하늘길로 라벨·도로색 전환. 음악은 귀로 확인하지 못함(코드·단위 테스트로만 확인) |
    | 12 | 결과 | 통과. 2:58 클리어 651명, NEW BEST, `running-action:squad-records:v1` 저장, 다시 출발 동작 |
    | 13 | 일시정지 | 통과. 버튼·오버레이·시간 정지·계속하기, 탭 숨김 자동 일시정지(아래 수정 1) |
    | 14 | 회전 | PC 1280×800 가로에서 회전 안내 없이 가운데 450×800 무대(통과). 터치 가로는 에뮬레이터가 768px 이상에서 터치를 끄므로 브라우저로 재현 불가, 단위 테스트로만 확인 |
    | 15 | 성능 | 부분 확인. 1구간 106~121fps. 3구간 대규모 웨이브(583명)에서도 게임 시간이 실제 시간과 같게 흘렀고 끊김이 보이지 않음. 이후 측정은 앱 창이 백그라운드가 되어 브라우저가 1~4fps로 제한해서 정밀 측정 불가 |
    | 16 | 러너 회귀 | 통과. 끝없는 달리기 캐릭터 선택 문구, RunScreen 캔버스, 첫 실행 안내 정상 |
  - I03 범위 내 수정:
    1. **탭 숨김 일시정지**: `SquadGame`이 씬만 멈추고 React 상태는 몰라서, 돌아오면 오버레이 없이 멈춰 있었다. 리스너를 `SquadRunScreen`으로 옮겨 일시정지 버튼과 같은 상태(userPaused)를 쓰게 하고 테스트 1개를 추가했다.
    2. **카메라와 대형**: 부대가 도로 끝에서 화면 밖으로 잘리고, 뒷줄이 화면 아래로 잘렸다. `SQUAD_CAMERA`를 backM 10→12, focalPx 589→600(부대 y 780→700, 1m=50px)으로 바꿨다. 카메라가 부대 x의 70%를 따라가게(`projectSquadPoint`의 cameraX 인자) 하고, `formationSpacingM`을 0.35→0.28(80명 반경 3.56→2.94m)로 줄였다. 밸런스 프로브 결과는 변함없다(탐욕 632, 최악 59.8초 패배). 투영·입력·대형 테스트 기대값을 갱신했다.
  - 후속 처리(2026-11-28, 사용자 승인): 모바일 모드 선택 카드 레이아웃을 고쳤다(커밋 `fix(ui): stop mode cards collapsing on narrow screens`). 640px 이하 규칙 `.mode-option span:last-child { grid-column: 2; }`가 예전 아이콘+텍스트 2열 카드용으로 남아 있었다. 그 때문에 현재 1열 카드에 암묵적 2열이 생겨 제목이 0px 열로 밀렸다. 이 한 줄을 삭제했고, 375px에서 제목 1줄(291px), 1280px에서 3열을 측정으로 확인했다.
  - 후속 제안(미구현): Hiyori 패시브 강도(탐욕 봇 920명으로 다른 캐릭터보다 약 45% 높음), 난간이 가까운 곳에서 두꺼운 띠로 보이는 표현 개선, 효과음·구간 음악 실청 확인.
  - I04·I05: README에 분신 대행진 섹션을 추가했다. 러너 패시브·해금 설명 4곳을 코드(`characterAbilities.ts`, `STARTER_CHARACTER_IDS`, `UNLOCK_STAGES`)와 일치시켰다.
