# Task: T04 Validation and Handoff

## Status: pending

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
- [ ] I01의 7개 명령이 모두 성공한다.
- [ ] I02 점검표 16항목이 모두 통과로 기록되었거나, 남은 문제가 사유와 함께 기록되었다.
- [ ] README에 분신 대행진 섹션이 있다.
- [ ] README의 러너 패시브 설명 4곳이 `characterAbilities.ts`·해금 규칙과 일치하고, 그 외 README 문장은 바뀌지 않았다.
- [ ] `git log`의 이 계획 커밋이 모두 `namgung`에만 있다.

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
- [ ] 구현 완료
- [ ] 검증 통과
- commit: pending
