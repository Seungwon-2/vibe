# Task: T02 Sheet Approval Gate

## Status: done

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
| Aokumo Rin | `aokumo-rin-back-motion.png` | 1536×1024 PNG, 모서리 253 | 2차(2행만 수정). 2행 빗자루를 앞으로 들어 솔이 오른쪽 어깨 위로 보임. 행별 분리 8/8/1, 1행 최소 간격 6px | approved | 2026-11-27 |
| Shizuki Toa | `shizuki-toa-back-motion.png` | 1536×1024 PNG, 모서리 254 | 2차(2A안, 2행만 수정). 총을 앞으로 겨눠 오른쪽 어깨에 개머리판만 보임. 분리 8/8/1, 최소 간격 31px | approved (2A) | 2026-11-27 |
| Cogane Rang | `cogane-rang-back-motion.png` | 1536×1024 PNG, 모서리 254 | 1차. 2행 쇠몽둥이 머리가 오른쪽 어깨 위. 꼬리·방울·귀 일치. 발밑에 아주 옅은 그림자. 분리 8/8/1, 최소 간격 30px | approved | 2026-11-27 |
| Hanayo Hiyori | `hanayo-hiyori-back-motion.png` | 1536×1024 PNG, 모서리 254 | 1차. 2행 새장을 머리 위로 들어 올림. 허리의 격자 장식은 원본 BACK 그림에도 있음. 분리 8/8/1, 최소 간격 17px | approved | 2026-11-27 |
| Tokino Mary | `tokino-mary-back-motion.png` | 1536×1024 PNG, 모서리 254 | 1차. 2행 곰인형 귀가 어깨 위로 보임. 리본 꼬리·줄무늬 양말 일치. 분리 8/8/1, 최소 간격 20px | approved | 2026-11-27 |

## Acceptance Criteria
- [x] 5개 `*-back-motion.png`가 모두 1536×1024 PNG이다.
- [x] Approval Log의 5행이 모두 사용자 결정 `approved`이고 날짜가 있다.
- [x] 기존 원본 참조 파일은 변경되지 않았다.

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
- [x] 구현 완료
- [x] 검증 통과
- commit: see this task's commit in Git history
- 2026-11-27 실행 기록:
  - **생성 방법 변경(사용자 승인)**: 사용자가 직접 생성하는 대신, 사용자 요청에 따라 Claude가 Claude in Chrome으로 사용자의 ChatGPT(로그인된 Chrome)를 조작해 생성했다. 캐릭터마다 새 채팅에서 참조 이미지 3장을 업로드하고 프롬프트를 입력한 뒤, 결과를 다운로드했다. 사용자 다운로드 폴더에 사본 8개가 남아 있다(`*-back-motion*.png`).
  - **프롬프트 개선**: Rin 1차 결과는 2행 빗자루가 옆으로 뻗어 이웃 포즈와 겹쳤다(행 분리 4개). 그래서 나머지 4명은 처음부터 다음 두 문구를 넣었다. (1) 공격 소품을 "앞(화면 안쪽)으로, 옆으로 뻗지 않게" 든다. (2) "각 프레임은 1/8 폭 안, 이웃과 24px 이상 흰 여백". `docs/squad-back-sheet-guide.md` 4절 프롬프트를 실제 사용한 개선판으로 갱신하고, 7절에 2행만 다시 그리는 수정 요청 예시를 추가했다.
  - **수정 요청**: Rin은 2행만 다시 그리게 했다(1·3행 유지 확인). Toa는 ChatGPT가 두 안을 줬고, 사용자가 2행을 앞으로 겨누는 2A로 수정한 안을 선택했다. Toa의 다른 변형 A는 2행이 7개로 분리되고 정지 포즈가 행 경계에 닿아 제외했다.
  - **분리 사전 측정**: 흰색 판정 `min(R,G,B) < 235`, 열 점유 기준으로 측정했다. 5장 모두 8/8/1로 분리된다. **Rin 1행 최소 간격은 6px**이라, T03 기본값 `DEFAULT_MERGE_GAP_PX = 10`이면 포즈 두 개가 합쳐진다. T03에서 Rin에 `mergeGapPx: 4` override가 필요하다(T03 청사진 I03에 메모 추가).
  - **T03 주의**: Rang 발밑의 옅은 회색 그림자는 배경 제거 후 proof에서 확인한다. 남으면 `clearFloorShadow`를 쓴다. Rin·Hiyori·Rang의 흰/은색 머리 가장자리도 proof에서 확인한다.
