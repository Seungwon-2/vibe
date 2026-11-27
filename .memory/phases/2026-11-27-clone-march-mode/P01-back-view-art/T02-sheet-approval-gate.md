# Task: T02 Sheet Approval Gate

## Status: pending

## Goal
사용자가 ChatGPT로 생성해 저장한 뒷모습 시트 5장이 레이아웃 계약과 화풍 기준을 만족하는지 검사하고, 사용자에게 캐릭터별 승인을 받아 이 파일에 기록한다. D04와 D06에 따라 5장이 모두 승인되어야 T03과 P02 이후를 진행할 수 있다.

## Decision Summary
- 이 Task는 사람의 판단이 필요한 관문이다. 파일이 없거나 사용자가 승인하지 않으면 Status를 `pending`으로 두고 멈춘다. 절대 임의로 승인하거나 그림을 대신 만들지 않는다.
- 승인 기준은 `docs/squad-back-sheet-guide.md`의 체크리스트(T01)와 같다.

## Implementation

### I01. 파일 존재·규격 자동 검사

- Related Files:
  - `scripts/squad-back-sheet-layout.mjs` :: `SQUAD_SHEETS`, `BACK_SHEET_SIZE` — 경로와 규격; read-only
  - `assets/character/reference/squad/<slug>-back-motion.png` × 5 — 사용자 생성물; new(사용자가 추가)

#### Details
- **Execution Flow / Logic**:
  1. Precondition: `SQUAD_SHEETS`의 5개 `backSheetPath`가 모두 있는지 확인한다. 하나라도 없으면 없는 캐릭터 목록과 가이드 경로(`docs/squad-back-sheet-guide.md`)를 사용자에게 알리고 **즉시 멈춘다**(Status `pending` 유지, 커밋 없음).
  2. 규격 검사(일회성 node 명령, 저장소에 스크립트를 추가하지 않는다):
     ```sh
     node -e "import('./scripts/squad-back-sheet-layout.mjs').then(async ({SQUAD_SHEETS})=>{const sharp=(await import('sharp')).default;for(const s of SQUAD_SHEETS){const m=await sharp(s.backSheetPath).metadata();const c=await sharp(s.backSheetPath).extract({left:2,top:2,width:1,height:1}).raw().toBuffer();console.log(s.slug,m.width+'x'+m.height,m.format,'corner',[...c].slice(0,3).join(','));}})"
     ```
     - 1536×1024 PNG가 아니면 그 캐릭터는 불합격이다. ChatGPT가 다른 크기로 줬다면 사용자에게 다시 생성하거나 1536×1024로 내보내 달라고 요청한다. 임의로 늘리거나 자르지 않는다.
     - 모서리 RGB의 최솟값이 235 미만이면 "배경이 순백이 아님" 경고를 남긴다. T03의 배경 제거가 실패할 수 있으므로 사용자에게 재생성을 권한다.
  3. Return: 캐릭터별 결과를 표로 정리한다.

### I02. 시각 검토와 사용자 승인

- Related Files:
  - `.memory/phases/2026-11-27-clone-march-mode/P01-back-view-art/T02-sheet-approval-gate.md` :: `## Approval Log` — 승인 기록; modify

#### Details
- 각 시트를 이미지로 열어 아래 항목을 하나씩 확인하고, 관찰 결과를 캐릭터별로 요약한다.
  - 1행 8포즈 = 뒷모습 달리기, 다리가 번갈아 나오는 순서
  - 2행 8포즈 = 뒷모습, 소품을 앞으로 겨눔(Rin 빗자루, Toa 산탄총, Rang 쇠몽둥이, Hiyori 새장, Mary 곰인형)
  - 3행 = 서 있는 뒷모습 1장
  - 외형이 원본 모션 스터디의 BACK 그림과 같음
  - 글자·테두리·그림자·이펙트 없음, 포즈끼리 닿지 않음, 잘린 곳 없음, 크기·발 높이 비슷함
- 요약을 사용자에게 보여 주고 캐릭터별로 "승인 / 재생성"을 묻는다(질문은 한 번에 하나의 결정: "이 5장 중 승인할 캐릭터는?"처럼 묶어서 물어도 된다).
- 사용자의 답을 아래 `## Approval Log` 표에 날짜와 함께 기록한다. 재생성 대상이 있으면 그 캐릭터를 `rejected`로 남기고 재생성 요령(가이드 7절)을 안내한 뒤 멈춘다.
- 5명이 모두 `approved`가 되면 Status를 `done`으로 바꾸고 시트 5장을 커밋한다.

## Approval Log
| 캐릭터 | 파일 | 규격 | 시각 검토 요약 | 사용자 결정 | 날짜 |
| --- | --- | --- | --- | --- | --- |
| Aokumo Rin | `aokumo-rin-back-motion.png` | - | - | pending | - |
| Shizuki Toa | `shizuki-toa-back-motion.png` | - | - | pending | - |
| Cogane Rang | `cogane-rang-back-motion.png` | - | - | pending | - |
| Hanayo Hiyori | `hanayo-hiyori-back-motion.png` | - | - | pending | - |
| Tokino Mary | `tokino-mary-back-motion.png` | - | - | pending | - |

## Acceptance Criteria
- [ ] 5개 `*-back-motion.png`가 모두 1536×1024 PNG이다.
- [ ] Approval Log의 5행이 모두 사용자 결정 `approved`이고 날짜가 있다.
- [ ] 기존 원본 참조 파일은 변경되지 않았다.

## Validation
- I01의 node 명령 — 5줄 모두 `1536x1024 png`
- `git status --short assets/character/reference` — `squad/*-back-motion.png` 5개만 새로 추가

## Commit Message
```text
chore(assets): add approved squad back-view motion sheets

Plan: 2026-11-27-clone-march-mode
Phase: P01-back-view-art
Task: T02-sheet-approval-gate

- Add five user-approved 1536x1024 back-view motion sheets
- Record the per-character approval log
```

## Progress
- [ ] 구현 완료
- [ ] 검증 통과
- commit: pending
